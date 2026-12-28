// Comptes du site : reglages/comptes.json (ni dans git, ni dans les sauvegardes).
// Mot de passe -> HMAC-SHA256 avec le poivre (POIVRE, dans .env, donc hors du fichier) -> scrypt avec un sel propre à chaque compte.
// Le fichier volé seul ne permet pas d'essayer des mots de passe : il faut aussi le poivre.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { promisify } from 'node:util'
const scrypt = promisify(crypto.scrypt), REGLAGE = { N: 2 ** 17, r: 8, p: 1 }, MEMOIRE = 256 * 1024 * 1024
export const ROLES = ['lecteur', 'editeur', 'admin'], LONGUEUR = 12
// Compte partagé : un mot de passe fixe, choisi par un administrateur, qui donne la lecture à toute la famille
export const FAMILLE = 'famille'
const exiger = (c, m) => { if (!c) throw new Error(m) }

export function ouvrirComptes(fichier, poivre) {
  exiger(typeof poivre === 'string' && poivre.length >= 32, 'POIVRE absent ou trop court dans .env : lancer « just compte » pour le créer')
  const lire = () => fs.existsSync(fichier) ? JSON.parse(fs.readFileSync(fichier, 'utf8')) : []
  const ecrire = L => { const t = fichier + '.tmp'; fs.writeFileSync(t, JSON.stringify(L, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(t, fichier) }
  const deriver = (mdp, sel, { N, r, p }) => scrypt(crypto.createHmac('sha256', poivre).update(mdp.normalize('NFC')).digest(), sel, 32, { N, r, p, maxmem: MEMOIRE })
  const hacher = async mdp => { const sel = crypto.randomBytes(16); return { algo: 'scrypt', ...REGLAGE, sel: sel.toString('base64'), hash: (await deriver(mdp, sel, REGLAGE)).toString('base64') } }
  const verifier = async (mdp, h) => crypto.timingSafeEqual(await deriver(mdp, Buffer.from(h.sel, 'base64'), h), Buffer.from(h.hash, 'base64'))
  const leurre = { ...REGLAGE, sel: crypto.randomBytes(16).toString('base64'), hash: crypto.randomBytes(32).toString('base64') }
  const provisoire = () => crypto.randomBytes(12).toString('base64url')
  const personnel = id => exiger(id !== FAMILLE, 'Le compte de la famille est partagé : seul un administrateur change son mot de passe')
  const trouver = (L, id) => { const c = L.find(c => c.id === id); exiger(c, 'Compte introuvable'); return c }
  const resteAdmin = L => exiger(L.some(c => c.role === 'admin' && c.actif), 'Il faut garder au moins un administrateur actif')
  const valider = mdp => { exiger(typeof mdp === 'string' && [...mdp].length >= LONGUEUR, `Le mot de passe doit compter au moins ${LONGUEUR} caractères`); exiger(mdp.length <= 200, 'Mot de passe trop long') }
  const public_ = ({ mdp, epoque, ...c }) => c
  return {
    liste: () => lire().map(public_),
    // l'époque change quand le compte change : les sessions ouvertes avant ne valent plus rien
    actif: (id, epoque) => { const c = lire().find(c => c.id === id); return c?.actif && c.epoque === epoque ? public_(c) : null },
    async connecter(id, mdp) { // même durée que le compte existe ou non
      const c = lire().find(c => c.id === id), bon = await verifier(String(mdp ?? '').slice(0, 200), c?.mdp || leurre); return bon && c?.actif ? { ...public_(c), epoque: c.epoque } : null
    },
    async motDePasseFamille(mdp, { controler = true } = {}) {
      if (controler) valider(mdp); const h = await hacher(mdp), L = lire(); let c = L.find(c => c.id === FAMILLE)
      if (!c) L.push(c = { id: FAMILLE, nom: 'Famille', role: 'lecteur', cree: new Date().toISOString() }); Object.assign(c, { actif: true, aChanger: false, epoque: crypto.randomUUID(), mdp: h }); ecrire(L)
    },
    async creer({ id, nom, role }) {
      personnel(id)
      exiger(/^[a-z0-9][a-z0-9._-]{1,39}$/.test(id || ''), 'Identifiant : 2 à 40 lettres minuscules sans accent, chiffres, points ou tirets'); exiger(typeof nom === 'string' && nom.trim() && nom.length <= 100, 'Le nom est obligatoire'); exiger(ROLES.includes(role), 'Rôle inconnu')
      const p = provisoire(), mdp = await hacher(p), L = lire(); exiger(!L.some(c => c.id === id), 'Cet identifiant existe déjà')
      L.push({ id, nom: nom.trim(), role, actif: true, aChanger: true, cree: new Date().toISOString(), epoque: crypto.randomUUID(), mdp }); ecrire(L); return p
    },
    async reinitialiser(id) { personnel(id); const p = provisoire(), mdp = await hacher(p), L = lire(); Object.assign(trouver(L, id), { mdp, aChanger: true, epoque: crypto.randomUUID() }); ecrire(L); return p },
    // depuis le terminal seulement (scripts/compte.mjs --mdp) : le propriétaire choisit, sans longueur imposée
    async imposerMdp(id, choix) { personnel(id); exiger(typeof choix === 'string' && choix && choix.length <= 200, 'Mot de passe vide ou trop long'); const mdp = await hacher(choix), L = lire(); Object.assign(trouver(L, id), { mdp, aChanger: false, epoque: crypto.randomUUID() }); ecrire(L) },
    async changerMdp(id, ancien, nouveau) {
      personnel(id); valider(nouveau); exiger(await verifier(String(ancien ?? '').slice(0, 200), trouver(lire(), id).mdp), 'Mot de passe actuel incorrect'); exiger(ancien !== nouveau, 'Choisissez un mot de passe différent')
      const mdp = await hacher(nouveau), L = lire(), c = trouver(L, id); Object.assign(c, { mdp, aChanger: false, epoque: crypto.randomUUID() }); ecrire(L); return c.epoque
    },
    modifier(id, { role, actif }) { const L = lire(), c = trouver(L, id); if (role !== undefined) { personnel(id); exiger(ROLES.includes(role), 'Rôle inconnu'); c.role = role } if (actif !== undefined) c.actif = actif === true; c.epoque = crypto.randomUUID(); resteAdmin(L); ecrire(L) },
    supprimer(id) { personnel(id); const L = lire(); trouver(L, id); const R = L.filter(c => c.id !== id); resteAdmin(R); ecrire(R) }
  }
}
