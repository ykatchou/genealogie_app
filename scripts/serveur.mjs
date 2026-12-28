#!/usr/bin/env node
// Le site (just serve) : rien n'est servi sans connexion, sauf la page de connexion. En ligne, à placer derrière un serveur https (Caddy, nginx).
// ORIGINE=https://famille.example  PORT=4321  PROXY=1 (l'adresse du visiteur vient alors du serveur https)  ECOUTE=0.0.0.0 (dans un conteneur seulement)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { RACINE, choisir, dossier, reglages, chargerEnv, charger, enregistrer, MIME, lieu } from './lib/site.mjs'
import { lire, verifierJournal, rattraper } from './lib/journal.mjs'
import { suivreLieux } from './lib/gps.mjs'
import { ouvrirSuggestions } from './lib/suggestions.mjs'
import { ouvrirComptes, ROLES, FAMILLE, LONGUEUR } from './lib/comptes.mjs'
import { ouvrirAdresses } from './lib/adresses.mjs'
import { sauvegarder, nomSauvegarde } from './lib/archive.mjs'
const s = choisir(process.argv[2]); chargerEnv(s)
const PORT = +(process.env.PORT || 4321), ORIGINE = new URL(process.env.ORIGINE || `http://localhost:${PORT}`).origin, SUR = ORIGINE.startsWith('https:')
if (!SUR && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(ORIGINE)) { console.error('ORIGINE doit être en https : les mots de passe passeraient en clair.'); process.exit(1) }
let C; try { C = ouvrirComptes(reglages(s, 'comptes.json'), process.env.POIVRE) } catch (e) { console.error(e.message); process.exit(1) }
const S = ouvrirSuggestions(reglages(s, 'suggestions')), JOURNAL = lieu(s).commun('journal'), COOKIE = SUR ? '__Host-session' : 'session', DUREE = 7 * 864e5
const sha = t => crypto.createHash('sha256').update(t).digest('hex'), refus = (code, m) => Object.assign(new Error(m), { code })
// qui s'est connecté, qui a exporté, qui a changé un compte
const noter = (qui, action, detail) => fs.appendFileSync(reglages(s, 'acces.jsonl'), JSON.stringify({ date: new Date().toISOString(), compte: qui, action, detail }) + '\n', { mode: 0o600 })

// ---------- sessions : en mémoire, seule l'empreinte du jeton est gardée
const sessions = new Map()
const jeton = q => (q.headers.cookie || '').split(/; */).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)
const cookie = (v, age) => `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${SUR ? '; Secure' : ''}`
const ouvrir = (r, id, epoque) => { const j = crypto.randomBytes(32).toString('base64url'); sessions.set(sha(j), { id, epoque, fin: Date.now() + DUREE }); r.setHeader('Set-Cookie', cookie(j, DUREE / 1000)) }
const compteDe = q => { const j = jeton(q); if (!j) return null; const k = sha(j), S = sessions.get(k), c = S && S.fin > Date.now() ? C.actif(S.id, S.epoque) : null; if (S && !c) sessions.delete(k); return c }
// ---------- essais ratés, en 15 minutes : 5 par compte et adresse, 30 par adresse, 100 par compte ; et peu de calculs à la fois
const rates = new Map(), FENETRE = 15 * 60e3; let calculs = 0
const essais = k => { const L = (rates.get(k) || []).filter(t => t > Date.now() - FENETRE); L.length ? rates.set(k, L) : rates.delete(k); return L.length }, rater = k => rates.set(k, [...(rates.get(k) || []), Date.now()])
setInterval(() => { for (const k of rates.keys()) essais(k); for (const [k, S] of sessions) if (S.fin < Date.now()) sessions.delete(k) }, FENETRE).unref()
// un abonné IPv6 dispose de tout un réseau /64 : il compte pour une seule adresse
const reseau = ip => { ip = String(ip).replace(/^::ffff:(?=\d+\.)/i, ''); if (!ip.includes(':')) return ip; const [a, b] = ip.toLowerCase().split('::').map(x => x ? x.split(':') : []); return [...a, ...(b ? Array(Math.max(0, 8 - a.length - b.length)).fill('0') : []), ...(b || [])].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/64' }
const adresse = q => reseau((process.env.PROXY === '1' && q.headers['x-forwarded-for']?.split(',').at(-1).trim()) || q.socket.remoteAddress)
async function avecMdp(q, id, faire) {
  const ip = adresse(q), k = `${ip} ${id}`, tous = `* ${id}`; if (essais(k) >= 5 || essais(ip) >= 30 || essais(tous) >= 100) throw refus(429, 'Trop d’essais. Réessayez dans 15 minutes.'); if (calculs >= 4) throw refus(503, 'Le serveur est occupé. Réessayez.')
  calculs++; rater(k); rater(ip); rater(tous) // compté avant le calcul : des essais simultanés ne passent pas entre les mailles
  try { const x = await faire(); if (x) { rates.delete(k); rates.get(ip)?.pop(); rates.get(tous)?.pop() } return x } finally { calculs-- }
}

const corps = (q, max) => new Promise((ok, non) => {
  if (!/^application\/json/.test(q.headers['content-type'] || '')) return non(refus(415, 'JSON attendu'))
  const t = []; let n = 0; q.on('data', c => { n += c.length; if (n > max) { non(refus(413, 'Envoi trop lourd')); q.destroy() } else t.push(c) }); q.on('error', non); q.on('end', () => { try { const j = JSON.parse(Buffer.concat(t)); j && typeof j === 'object' ? ok(j) : non(refus(400, 'JSON attendu')) } catch { non(refus(400, 'JSON invalide')) } })
})
const niveau = (c, role) => { if (ROLES.indexOf(c.role) < ROLES.indexOf(role)) throw refus(403, 'Votre compte ne permet pas cette action') }
// relire 3 500 fiches bloque le serveur un instant : la lecture sert pendant 3 secondes, sauf modification
let lues = null
const verifies = new Map(), A = ouvrirAdresses(), libelle = j => { const t = typeof j.texte === 'string' ? j.texte.trim() : ''; if (!t || t.length > 200) throw refus(400, 'Lieu invalide'); return t }
const lieux = suivreLieux(s, { verifies, fini: () => { lues = null }, chercher: L => A.placer(L) })
// le journal ne fait que grandir : sa taille dit si les données ont changé, même depuis une autre commande ; la table des lieux change à part
const LIEUX = lieu(s).commun('lieux'), repere = () => `${fs.statSync(JOURNAL).size}-${fs.existsSync(LIEUX) ? Math.round(fs.statSync(LIEUX).mtimeMs) : 0}`
const donnees = () => (lues && lues.r === repere() && Date.now() - lues.t < 3000 ? lues : lues = { r: repere(), d: charger(s), t: Date.now() }).d
const supprime = L => Array.isArray(L) && L.some(o => o?.type === 'personne-supprimer')
const POST = {
  async operations(c, j) { niveau(c, supprime(j.operations) ? 'admin' : 'editeur'); enregistrer(s, j.operations, {}, { auteur: c.nom, compte: c.id, origine: 'site' }); lieux.lancer(); return { ok: true } },
  // compte de la famille : le nom est celui que la personne a saisi, donc déclaré
  async suggestions(c, j) { if (supprime(j.operations)) throw refus(403, 'Seul un administrateur peut supprimer une fiche'); return { id: S.proposer(donnees(), { auteur: c.id === FAMILLE ? j.auteur : c.nom, compte: c.id, message: j.message, operations: j.operations }) } },
  async decision(c, j) {
    niveau(c, 'editeur'); if (j.action === 'accepter') S.accepter(j.id, charger(s), c.nom, x => enregistrer(s, x.operations, {}, { auteur: x.auteur, compte: x.compte, valide_par: c.nom, origine: 'suggestion' })), lieux.lancer()
    else if (j.action === 'refuser') S.refuser(j.id, charger(s), c.nom, j.motif ?? ''); else throw refus(400, 'Action inconnue'); return { ok: true }
  },
  // aide à la saisie : cherchée ici, dans les bases téléchargées. En POST, pour que les adresses n'aillent dans aucun journal de serveur
  lieux: (c, j) => A.proposer(libelle(j), j.rue === true),
  async situer(c, j) { const t = libelle(j), r = await A.verifier(t); if (r.gps && c.role !== 'lecteur') { verifies.set(t, r.gps); if (verifies.size > 500) verifies.delete(verifies.keys().next().value) } return { gps: r.gps, raison: r.raison } },
  async export(c, j) { noter(c.id, 'export', { format: String(j.format || 'zip').slice(0, 20), version: charger(s).version?.numero }); return { ok: true } },
  async utilisateurs(c, j) {
    niveau(c, 'admin'); let provisoire
    if (j.action === 'creer') provisoire = await C.creer(j); else if (j.action === 'reinitialiser') provisoire = await C.reinitialiser(j.id)
    else if (j.action === 'modifier') C.modifier(j.id, { role: j.role, actif: j.actif }); else if (j.action === 'supprimer') C.supprimer(j.id); else if (j.action === 'famille') await C.motDePasseFamille(j.mdp); else throw refus(400, 'Action inconnue')
    noter(c.id, 'compte ' + j.action, { id: j.id, role: j.role, actif: j.actif }); return { provisoire, comptes: C.liste() }
  }
}
const GET = {
  donnees, version: () => ({ repere: repere() }), gps: () => ({ enCours: lieux.enCours() }), moi: c => ({ id: c.id, nom: c.nom, role: c.role }),
  suggestions: () => S.liste(donnees()),
  journal: c => { niveau(c, 'editeur'); const L = lire(JOURNAL); verifierJournal(L); return L },
  utilisateurs: c => { niveau(c, 'admin'); return C.liste() }
}
// sauvegarde complète, pour tous : chaque copie gardée ailleurs protège les données, et son journal prouve ce qu'elles étaient. Envoyée au fil de la lecture.
// Les pièces brutes de l'ancien site restent aux éditeurs. Trois envois à la fois, un par compte personnel ; un envoi qui n'avance plus est coupé.
const envois = []
async function envoyerSauvegarde(c, q, r) {
  if (envois.length >= 3 || (c.id !== FAMILLE && envois.includes(c.id))) throw refus(503, 'Une sauvegarde est déjà en cours. Réessayez dans un instant.')
  const v = charger(s).version; r.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${nomSauvegarde(s, v)}"` }); if (q.method === 'HEAD') return r.end()
  envois.push(c.id); r.setTimeout(60e3, () => r.destroy()); noter(c.id, 'export', { format: 'sauvegarde', version: v?.numero })
  try { await sauvegarder(dossier(s), r, null, c.role === 'lecteur' ? ['migration'] : []); r.end() } finally { envois.splice(envois.indexOf(c.id), 1) }
}
const PUBLICS = ['connexion.js', 'pierre.js', 'style.css', 'polices.css'], page = (f, sel = '') => fs.readFileSync(path.join(RACINE, 'src', f), 'utf8').replaceAll('{{titre}}', 'Site de famille').replace('{{sel}}', sel).replace('{{iterations}}', '0')

const srv = http.createServer(async (q, r) => {
  for (const [k, v] of Object.entries({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'", 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'X-Robots-Tag': 'noindex, nofollow', ...(SUR && { 'Strict-Transport-Security': 'max-age=31536000' }) })) r.setHeader(k, v)
  const rep = (code, type, x) => { r.writeHead(code, { 'Content-Type': type }); r.end(x) }, json = (x, code = 200) => rep(code, 'application/json', JSON.stringify(x))
  try {
    if (q.headers.host !== new URL(ORIGINE).host) throw refus(403, 'Refusé')
    let u; try { u = decodeURIComponent(new URL(q.url, ORIGINE).pathname) } catch { throw refus(400, 'Adresse invalide') }
    const c = compteDe(q), api = u.match(/^\/api\/([a-z]+)$/)?.[1]
    if (q.method === 'POST') {
      if (q.headers.origin !== ORIGINE) throw refus(403, 'Refusé') // demande venue d'un autre site
      if (api === 'connexion') {
        const j = await corps(q, 1e4), id = String(j.id ?? '').trim().toLowerCase().slice(0, 40) || FAMILLE; if (SUR && String(j.mdp ?? '').length < LONGUEUR) throw refus(401, `En ligne, le mot de passe doit compter au moins ${LONGUEUR} caractères. Demandez au responsable du site de le changer.`)
        const x = await avecMdp(q, id, () => C.connecter(id, j.mdp))
        noter(id, x ? 'connexion' : 'connexion refusée', x ? undefined : { adresse: adresse(q) }); if (!x) throw refus(401, 'Identifiant ou mot de passe incorrect.'); ouvrir(r, x.id, x.epoque); return json({ aChanger: x.aChanger })
      }
      if (!c) throw refus(401, 'Connectez-vous')
      if (api === 'deconnexion') { sessions.delete(sha(jeton(q))); r.setHeader('Set-Cookie', cookie('', 0)); return json({ ok: true }) }
      if (api === 'motdepasse') { const j = await corps(q, 1e4), e = await avecMdp(q, c.id, () => C.changerMdp(c.id, j.ancien, j.nouveau)); noter(c.id, 'mot de passe changé'); ouvrir(r, c.id, e); return json({ ok: true }) }
      if (c.aChanger) throw refus(403, 'Changez d’abord votre mot de passe'); if (!Object.hasOwn(POST, api || '')) throw refus(404, 'Introuvable')
      const recu = await corps(q, ['operations', 'suggestions'].includes(api) ? 40e6 : 1e4); try { return json(await POST[api](c, recu)) } finally { if (!['suggestions', 'lieux', 'situer'].includes(api)) lues = null }
    }
    if (q.method !== 'GET' && q.method !== 'HEAD') throw refus(405, 'Refusé')
    if (PUBLICS.includes(u.slice(1))) return rep(200, MIME[u.split('.').pop()], fs.readFileSync(path.join(RACINE, 'src', u.slice(1))))
    if (u === '/motdepasse' && c && c.id !== FAMILLE) return rep(200, MIME.html, page('connexion.html', 'changer'))
    if (u === '/') return rep(200, MIME.html, !c ? page('connexion.html', 'connexion') : c.aChanger ? page('connexion.html', 'changer') : page('index.html', 'serveur'))
    if (!c || c.aChanger) throw refus(401, 'Connectez-vous')
    if (Object.hasOwn(GET, api || '')) return json(GET[api](c))
    if (u === '/sauvegarde.zip') return await envoyerSauvegarde(c, q, r)
    const at = u.match(/^\/attente\/([0-9a-f-]{36})\/([a-z0-9-]+\.(jpg|png|gif|webp))$/); if (at) return rep(200, MIME[at[3]], S.photo(at[1], at[2]))
    const m = u.match(/^\/media\/([a-z0-9-]+\.[a-z0-9]+)$/), f = m ? lieu(s).media(m[1]) : /^\/[a-z]+\.(js|css)$/.test(u) ? path.join(RACINE, 'src', u.slice(1)) : null
    if (!f || !fs.existsSync(f)) throw refus(404, 'Introuvable'); rep(200, MIME[f.split('.').pop()] || 'application/octet-stream', fs.readFileSync(f))
  } catch (e) {
    if (r.headersSent) return r.destroy()
    // panne interne (fichier, erreur de programme) : le détail reste dans le terminal, il peut contenir des chemins
    if (typeof e.code === 'string' || e instanceof TypeError || e instanceof RangeError || e instanceof SyntaxError) { console.error(e); return json({ erreur: 'Erreur du serveur' }, 500) }
    json({ erreur: e.message }, e.code >= 400 && e.code < 600 ? e.code : 400)
  }
})
if (+process.versions.node.split('.')[0] < 26) console.warn(`Node ${process.versions.node} : passer à Node 26, les anciennes versions ne reçoivent plus tous les correctifs.`)
rattraper(JOURNAL, charger(s)); lieux.lancer() // lieux ajoutés pendant que le site était arrêté
srv.listen(PORT, process.env.ECOUTE || '127.0.0.1', () => { console.log(`« ${s} » : ${ORIGINE}  (Ctrl+C pour arrêter)`); if (!C.liste().some(c => c.role === 'admin' && c.actif)) console.log('Aucun administrateur : lancer « just compte <identifiant> "<Prénom Nom>" ».') })
