import { encart as aPreciserSur, pagePrecisions, contestees } from './precisions.js'
import { h, norm, dateLongue, annees, annee, age, nomComplet, vivant } from './outils.js'
import { dessiner, voisin } from './arbre.js'
import { gemme, pierre, pierreDuSeuil, animer, GEMMES } from './pierre.js'
import { logoSexe } from './sexe.js'
import { pageChiffres } from './chiffres.js'
import { pageDemographie } from './demographie.js'
import { pageLien, fratrie } from './lien.js'
import { preparer, dessinerTout, boiteDe, voisinTout } from './tout.js'
import { enregistrer, styleSvg, svgArbre, svgTout, excel } from './telecharger.js'
import { classeur, exportComplet, infosVersion } from './export.js'
import { documentUnique } from './gedcomx.js'
import { gedcom } from './gedcom.js'
import { pageJournal } from './journal.js'
import { frise, menuPeriodes, legendeFamilles, dansPeriode, cleFamille } from './filtres.js'
import { pageGeo, aUnLieu } from './geo.js'
import { proposer, nombre, rappel, pageAttente } from './attente.js'
import { pageUtilisateurs } from './utilisateurs.js'
import { formulairePersonne, formulaireUnion, formulaireAlbum, formulairePhoto } from './edition.js'
import { appliquer, validerTout, slug } from './operations.js'
import { evenementsDe, rolesDe, DEPUIS } from './evenements.js'

const app = document.getElementById('app'), { sel, iterations } = document.body.dataset, COMPTES = sel === 'serveur' // un serveur répond, avec des comptes ; sinon, site publié : données chiffrées
const MOI = COMPTES ? await (await fetch('/api/moi')).json() : null, EDITE = COMPTES && MOI.role !== 'lecteur' // sur le site publié, les modifications partent dans un fichier à envoyer
const CLE = 'genealogie:' + location.pathname
let D, cle; const attente = [] // modifications en attente d'envoi (site en ligne)

// ---------- accès aux données
const b64 = { lire: t => Uint8Array.from(atob(t), c => c.charCodeAt(0)), ecrire: b => btoa(String.fromCharCode(...new Uint8Array(b))) }
const dechiffrer = async b => crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, cle, b.slice(12))
const importer = brut => crypto.subtle.importKey('raw', brut, 'AES-GCM', true, ['decrypt'])
async function telecharger(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error('Le site ne répond pas. Vérifiez la connexion, puis réessayez.'); return r.arrayBuffer() }
async function ouvrirDonnees() {
  const clair = await dechiffrer(await telecharger('donnees.bin'))
  D = JSON.parse(await new Response(new Blob([clair]).stream().pipeThrough(new DecompressionStream('gzip'))).text())
}
async function deriver(mdp) {
  const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(mdp.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  return importer(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64.lire(sel), iterations: +iterations }, m, 256))
}
const medias = new Map()
async function octetsPhoto(f) {
  const ajoutee = medias.has(f) && await medias.get(f); if (ajoutee && ajoutee.startsWith('data:')) return b64.lire(ajoutee.split(',')[1]) // pas encore envoyée
  return new Uint8Array(COMPTES ? await telecharger('/media/' + f) : await dechiffrer(await telecharger(D.medias[f].url)))
}
function media(f) {
  if (COMPTES && !medias.has(f)) return Promise.resolve('/media/' + f)
  if (!medias.has(f)) medias.set(f, (async () => { const m = D.medias[f]; return URL.createObjectURL(new Blob([await dechiffrer(await telecharger(m.url))], { type: m.mime })) })())
  return medias.get(f)
}
const oeil = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { oeil.unobserve(e.target); media(e.target.dataset.f).then(u => e.target.src = u, () => e.target.remove()) } }), { rootMargin: '300px' })
const image = (f, alt) => { const i = h('img', { alt }); i.dataset.f = f; oeil.observe(i); return i }

function connexion(message) {
  const mdp = h('input', { type: 'password', id: 'mdp', autocomplete: 'current-password', required: true }), rester = h('input', { type: 'checkbox', checked: true }), bouton = h('button.principal', { type: 'submit' }, 'Entrer'), err = h('p.erreur', { role: 'alert' }, message || ''), P = pierreDuSeuil(), voir = h('button.discret.voir', { type: 'button' }, 'Afficher'), A = animer(P, [mdp], voir)
  app.replaceChildren(h('main.connexion', {}, P.svg, h('div.entree', {}, h('h1', {}, 'Entrez,', h('br', {}), 'vous êtes de la famille'), h('p', {}, 'Le mot de passe est celui que la famille se partage. Vous ne l’avez pas ? Demandez-le à un proche.'),
    h('form', { onsubmit: async e => {
      e.preventDefault(); bouton.disabled = true; bouton.textContent = 'Ouverture…'; err.textContent = ''
      try { cle = await deriver(mdp.value); await ouvrirDonnees(); (rester.checked ? localStorage : sessionStorage).setItem(CLE, b64.ecrire(await crypto.subtle.exportKey('raw', cle))); await A.fini(); demarrer() }
      catch (x) { A.eteindre(); err.textContent = x.name === 'OperationError' ? 'Mot de passe incorrect.' : x.message; bouton.disabled = false; bouton.textContent = 'Entrer'; mdp.select() }
    } }, h('div.ligne-champ', {}, h('label', { htmlFor: 'mdp' }, 'Mot de passe de la famille'), voir), mdp, h('label.case', {}, rester, ' Rester connecté sur cet appareil'), bouton, err))))
  mdp.focus()
}
function quitter() { if (attente.length && !confirm('Des modifications n’ont pas été téléchargées. Quitter quand même ?')) return; attente.length = 0; if (COMPTES) return fetch('/api/deconnexion', { method: 'POST' }).then(() => location.replace('/')); localStorage.removeItem(CLE); sessionStorage.removeItem(CLE); location.hash = ''; location.reload() }

// ---------- modifications
let enAttente = [] // suggestions de la famille (site avec comptes)
// repère de version lu avant les données : si elles changent entre les deux, le prochain contrôle les relira
let repere = null; const lireRepere = async () => { const r = await fetch('/api/version'); if (r.status === 401) { location.reload(); throw new Error('Session expirée') } return (await r.json()).repere }
const lireDonnees = async () => { repere = await lireRepere(); D = await (await fetch('/api/donnees')).json() }
// un onglet resté ouvert reprend ce qui a changé ailleurs, à chaque changement de page et quand on y revient
async function suivre() { if (!COMPTES || document.hidden || document.querySelector('dialog[open]')) return; if (await lireRepere() !== repere) { if (!document.querySelector('dialog[open]')) await rafraichir() } else if (EDITE) await sonner() }
// une suggestion ne change pas les données : la cloche se met à jour seule, sans redessiner la page en cours
async function sonner() { const n = nombre(enAttente); await lireAttente(); if (nombre(enAttente) === n) return; if (location.hash === '#/attente') return afficher(); document.querySelector('.cloche')?.replaceWith(cloche()); const l = document.querySelector('.sous-menu a[href="#/attente"]'); if (l) l.textContent = `En attente${compteur()}` }
const lireAttente = async () => { enAttente = await (await fetch('/api/suggestions')).json() }
const rafraichir = async () => { await lireDonnees(); await lireAttente(); index = index2 = familles = null; carteFaite = false; afficher(); attendreGps().catch(() => {}) }
// un lieu nouveau est situé quelques secondes après l'enregistrement : la fiche et la carte se mettent alors à jour
let attenteGps = 0
async function attendreGps() {
  const moi = ++attenteGps; let vu = false
  for (let i = 0; i < 60 && moi === attenteGps; i++) {
    const { enCours } = await (await fetch('/api/gps')).json(); if (!enCours) break; vu = true; await new Promise(r => setTimeout(r, 1500))
  }
  if (!vu || moi !== attenteGps) return
  await lireDonnees(); index = index2 = familles = null; carteFaite = false; if (/^#\/(p|carte)\b/.test(location.hash) && !document.querySelector('dialog[open]')) afficher()
}
async function modifier(ops) {
  if (EDITE) {
    const r = await fetch('/api/operations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operations: ops }) })
    if (!r.ok) throw new Error((await r.json()).erreur)
    await lireDonnees(); await lireAttente(); attendreGps().catch(() => {})
  } else if (COMPTES) {
    await proposer(MOI, ops); await lireAttente()
  } else {
    const c = structuredClone(D); for (const o of ops) { const r = appliquer(c, o); if (r.photo) medias.set(r.photo.fichier, Promise.resolve('data:image/jpeg;base64,' + r.photo.base64)) }
    validerTout(c); D = c; attente.push(...ops)
  }
  index = index2 = familles = null; carteFaite = false; afficher()
}
let signature = localStorage.getItem(CLE + ':nom') || (MOI && MOI.id !== 'famille' ? MOI.nom : '')
function exporter() {
  if (!signature.trim()) { const c = document.getElementById('signature'); c.focus(); c.reportValidity(); return }
  localStorage.setItem(CLE + ':nom', signature)
  const u = URL.createObjectURL(new Blob([JSON.stringify({ site: D.site.id, auteur: signature.trim(), base: D.version?.numero, date: new Date().toISOString(), operations: attente }, null, 2)], { type: 'application/json' }))
  h('a', { href: u, download: `modifications-${D.site.id}-${new Date().toISOString().slice(0, 10)}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 1e4)
}
const aPreciser = { get ctx() { return ctx }, moi: MOI, edite: EDITE, rafraichir: () => rafraichir(), familleDe: i => familleDe(i), lienP: (...a) => lienP(...a) }
const demanderLieu = async (route, corps) => { const r = await fetch('/api/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }); if (!r.ok) throw new Error((await r.json()).erreur); return r.json() }
// position de chaque libellé déjà situé dans les fiches
let connus = null
const lieuxConnus = () => { if (connus?.D === D) return connus.M; const M = new Map(), voir = (t, g) => { if (t && g) M.set(t, g) }; for (const p of Object.values(D.personnes)) { for (const x of [p.naissance, p.bapteme, p.deces, p.sepulture, ...(p.residences || [])]) voir(x?.lieu, x?.gps); for (const x of p.contact?.adresses || []) voir(x.valeur, x.gps) } for (const u of D.graphe.unions) for (const x of [u.mariage, u.divorce]) voir(x?.lieu, x?.gps); connus = { D, M }; return M }
const ctx = { get D() { return D }, propose: COMPTES && !EDITE, lieuxConnus, ...(COMPTES && { chercherLieu: (texte, rue) => demanderLieu('lieux', { texte, rue }), situerLieu: texte => demanderLieu('situer', { texte }) }), image: (...a) => image(...a), portrait: (...a) => portrait(...a), modifier, afficher: () => afficher(), aller: r => { if (location.hash === r) afficher(); else location.hash = r } }

// ---------- petites briques
const logo = p => logoSexe(p, D.personnes)
const lienP = (i, plus) => { const p = D.personnes[i]; return h('a', { href: '#/p/' + i }, logo(p), nomComplet(p), plus && annees(p) ? h('span.dates', {}, ' ' + annees(p)) : null) }
const portrait = (p, cl = '') => p.photos?.length ? h('span.portrait' + cl, {}, image(p.photos[0].fichier, '')) : h('span.portrait.vide' + cl, {}, gemme(familleDe(p.id)?.gemme))
// « le 3 mai 1850 », « vers 1650 », « avant 14/12/1745 »
// Famille d'une personne : la sienne, sinon celle de l'ancêtre le plus proche qui en porte une (site.json, « familles »)
function familleDe(id) {
  const F = D.site.familles || {}; familles ??= { parents: new Map(D.graphe.unions.flatMap(u => u.enfants.map(e => [e, u.conjoints]))), cle: new Map(Object.keys(F).map(n => [norm(n), n])) }
  const vus = new Set(); for (let rang = [id]; rang.length; rang = rang.flatMap(i => familles.parents.get(i) || [])) for (const i of rang) { if (vus.has(i)) return null; vus.add(i); const n = familles.cle.get(norm(D.personnes[i]?.nom)); if (n) return { nom: n, gemme: F[n] } }
  return null
}
const quand = x => { const d = dateLongue(x?.date), p = x?.precision; if (!d) return p ? ' ' + p : ''; return p ? ` ${p} ${d}` : (x.date.length === 10 ? ' le ' : ' en ') + d }
const lieu = x => x?.lieu ? ' à ' + x.lieu : ''
const accord = (p, m, f) => p.sexe === 'F' ? f : p.sexe === 'M' ? m : `${m}(e)`
let index = null, familles = null, carteTout = null, carteFaite = false
const indexer = () => index ??= Object.values(D.personnes).map(p => ({ p, nom: norm(nomComplet(p) + ' ' + (p.prenoms || []).join(' ')), t: norm([nomComplet(p), ...(p.prenoms || []), ...(p.professions || []), p.naissance?.lieu, p.deces?.lieu, annee(p.naissance), ...Object.values(p.contact || {}).flat().map(c => c.valeur)].join(' ')), tel: (p.contact?.telephones || []).map(t => t.valeur.replace(/\D/g, '')).join(' ') })).sort((a, b) => /^[?X]*$/.test(a.p.nom) - /^[?X]*$/.test(b.p.nom) || a.p.nom.localeCompare(b.p.nom, 'fr') || a.p.prenom.localeCompare(b.p.prenom, 'fr'))
function chercher(q) {
  const m = norm(q).split(' ').filter(Boolean), chiffres = q.replace(/\D/g, '')
  const r = indexer().filter(x => m.every(k => x.t.includes(k)) || (chiffres.length > 5 && x.tel.includes(chiffres)))
  return m.length ? r.sort((a, b) => m.every(k => b.nom.includes(k)) - m.every(k => a.nom.includes(k))) : r
}

const lienArbre = a => h('li', {}, h('a', { href: `#/arbre/${a.racine}/${a.type === 'ascendance' ? 'ascendance' : 'cercle'}` }, a.titre))

// ---------- pages
// « [Prénom Nom](identifiant) » dans un texte de site.json devient un lien vers la fiche
const avecLiens = t => t.split(/(\[[^\]]+\]\([a-z0-9-]+\))/).map(x => { const m = x.match(/^\[(.+)\]\((.+)\)$/); return m ? D.personnes[m[2]] ? h('a', { href: '#/p/' + m[2] }, m[1]) : m[1] : x })
function accueil() {
  const res = h('ul.resultats', {}), q = h('input', { type: 'search', placeholder: 'Un prénom, un nom, une ville…', 'aria-label': 'Rechercher une personne', oninput: () => res.replaceChildren(...(q.value.trim() ? chercher(q.value).slice(0, 8).map(x => h('li', {}, portrait(x.p), lienP(x.p.id, true))) : [])) })
  const der = evenementsDe(D).reverse().slice(0, 5)
  const racine = D.personnes[D.site.pierre] ? D.site.pierre : D.graphe.arbres[0]?.racine, leg = h('figcaption', {})
  const P = racine && pierre(D, racine, (i, b) => { const p = D.personnes[i]; leg.replaceChildren(...p ? [h('strong', {}, logo(p), nomComplet(p)), annees(p) + (b && b !== i ? `, branche ${/^[aeiouyhéèê]/i.test(D.personnes[b].prenom) ? 'd’' : 'de '}${D.personnes[b].prenom}` : '')] : repos()) }, i => location.hash = '#/p/' + i)
  const memes = D.site.responsable ? Object.values(D.personnes).filter(p => norm(nomComplet(p)) === norm(D.site.responsable)) : [], gerant = memes.length === 1 && memes[0] // en cas d'homonymes, pas de lien
  const repos = () => [h('strong', {}, [racine, P.conjoint].filter(Boolean).map(i => nomComplet(D.personnes[i])).join(' et ')), `${P.descendants} descendants, une facette par personne. `, h('a', { href: `#/arbre/${racine}/cercle` }, 'Ouvrir l’arbre')]
  if (P) leg.replaceChildren(...repos())
  return h('main.accueil', {}, h('div.ouverture', {}, h('div', {}, h('h1', {}, D.site.titre.replace(' – ', '\u00a0– ')), h('p.chapeau', {}, D.site.accueil), h('div.recherche', {}, q, res), D.site.esthetique && h('p.esthetique', {}, avecLiens(D.site.esthetique))), P && h('figure', {}, P.svg, leg)),
    h('div.deux', {},
      h('section', {}, h('h2', {}, 'Les arbres'), versTout(), h('ul.liste', {}, D.graphe.arbres.filter((a, i, L) => L.findIndex(b => b.groupe === a.groupe) > i - 2).map(lienArbre)), h('p', {}, h('a', { href: '#/arbres' }, 'Tous les arbres'))),
      h('section', {}, h('h2', {}, 'Derniers évènements'), h('ul.liste', {}, der.map(e => h('li', {}, h('span.quand', {}, dateLongue(e.date)), ' ', e.personnes[0] ? h('a', { href: '#/p/' + e.personnes[0] }, e.titre) : e.titre))), h('p', {}, h('a', { href: '#/evenements' }, 'Tous les évènements')))),
    h('footer.responsable', {}, h('p', {}, h('a', { href: '#/precisions' }, 'Aidez-nous à préciser l’arbre'), ' : des dates et des liens de parenté restent à confirmer.'), D.site.responsable && h('p', {}, `Site géré par ${D.site.responsable}`, gerant && [' (', h('a', { href: '#/lien/' + gerant.id }, 'quel est votre lien ?'), ')'], `. Une erreur, une date qui manque, une photo à partager ? Vous pouvez modifier les fiches directement sur le site : ouvrez une fiche, puis « ${COMPTES && !EDITE ? 'Proposer une modification' : 'Modifier la fiche'} ». `, D.site.contact && ['Pour toute autre question : ', h('a', { href: 'mailto:' + D.site.contact }, D.site.contact)])))
}
// ---------- téléchargements
// bouton qui prépare un fichier : occupé pendant la préparation, et le dit si elle échoue
const boutonFichier = (texte, titre, faire) => { const b = h('button', { title: titre, onclick: async () => { b.disabled = true; b.textContent = 'Préparation…'; let t = texte; try { await faire(x => b.textContent = x) } catch (e) { console.warn(e); t = 'Échec, réessayer' } b.disabled = false; b.textContent = t } }, texte); return b }
const enExcel = async (nom, ids) => enregistrer(await excel(classeur(D, ids, attente.length)), slug(nom) + '.xlsx')
const texteDe = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.text() }
const cssSvg = async () => styleSvg(...await Promise.all(['style.css', 'polices.css'].map(texteDe))), version = () => infosVersion(D, attente.length).texte
function texteSvg(r, titre, css) {
  if (r.boite) {
    const c = r.svg.cloneNode(true), X = new XMLSerializer(); for (const e of c.querySelectorAll('.pli:not(.ferme)')) e.remove(); for (const e of c.querySelectorAll('.noeud')) { e.classList.remove('choisi'); for (const a of ['tabindex', 'role', 'aria-label']) e.removeAttribute(a) }
    return svgArbre({ ...r, titre, css, version: version(), contenu: [...c.children].map(e => X.serializeToString(e).replaceAll(' xmlns="http://www.w3.org/2000/svg"', '')).join('') }).svg
  }
  return svgTout(r, boiteDe(r), css, version()).svg
}
async function enSvg(r, titre) {
  enregistrer(new Blob([texteSvg(r.boite ? r : carteTout, titre, await cssSvg())], { type: 'image/svg+xml' }), slug(titre) + '.svg')
}
// tout, en un zip : Excel, JSON et photos
const noterExport = async format => { if (!COMPTES) return; const r = await fetch('/api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format }) }); if (!r.ok) throw new Error('Session expirée') }
const toutExporter = async avancer => { await noterExport('zip'); const { nom, blob } = await exportComplet(D, octetsPhoto, attente.length, (n, total) => avancer(`Photos : ${n} sur ${total}`)); enregistrer(blob, nom) }
const etatRep = { q: '', tous: false, nom: '' }
function repertoire() {
  const liste = h('div.cartes', {}), n = h('p.compte', { role: 'status' })
  const noms = [...new Set(Object.values(D.personnes).map(p => p.nom))].sort((a, b) => a.localeCompare(b, 'fr'))
  let montres = []
  const maj = () => {
    let r = chercher(etatRep.q); if (!etatRep.tous) r = r.filter(x => vivant(x.p) && (x.p.photos?.length || ['adresses', 'telephones', 'courriels', 'liens'].some(k => x.p.contact?.[k]?.length))); if (etatRep.nom) r = r.filter(x => x.p.nom === etatRep.nom)
    montres = r.map(x => x.p.id); n.textContent = `${r.length} personne${r.length > 1 ? 's' : ''}`; const poser = de => { const suite = r.length > de + 120 ? h('button', { onclick: () => { suite.remove(); poser(de + 120) } }, 'Afficher les suivantes') : ''; liste.append(...r.slice(de, de + 120).map(x => carte(x.p)), suite) }; liste.replaceChildren(); poser(0)
  }
  const q = h('input', { type: 'search', value: etatRep.q, placeholder: 'Nom, ville, métier, téléphone…', 'aria-label': 'Rechercher dans le répertoire', oninput: () => { etatRep.q = q.value; maj() } })
  const f = h('select', { 'aria-label': 'Nom de famille', onchange: () => { etatRep.nom = f.value; maj() } }, h('option', { value: '' }, 'Toutes les familles'), noms.map(x => h('option', { value: x, selected: x === etatRep.nom }, x)))
  const t = h('input', { type: 'checkbox', checked: etatRep.tous, onchange: () => { etatRep.tous = t.checked; maj() } }); maj()
  return h('main', {}, h('div.titre', {}, h('h1', {}, 'Répertoire'), h('div.actions-titre', {}, h('button', { onclick: () => formulairePersonne(ctx) }, 'Ajouter une fiche'), boutonFichier('Télécharger la liste (Excel)', 'Les personnes affichées ci-dessous, avec leurs coordonnées. Le fichier n’est pas protégé par mot de passe.', () => enExcel(`repertoire-${etatRep.nom || etatRep.q || D.site.id}`, montres)))), h('div.filtres', {}, q, f, h('label.case', {}, t, ' Afficher aussi les personnes décédées ou sans coordonnées ni photo')), n, liste)
}
const tel = t => h('a', { href: 'tel:' + t.valeur.replace(/[^\d+]/g, '') }, t.valeur)
function carte(p) {
  const c = p.contact || {}, v = vivant(p)
  return h('article.carte', {}, portrait(p, p.photos?.length ? '.moyen' : ''), h('div', {}, h('h2', {}, p.photos?.length ? gemme(familleDe(p.id)?.gemme) : null, lienP(p.id)), h('p.dates', {}, annees(p)), p.professions?.[0] && h('p', {}, p.professions[0]),
    v && c.adresses?.[0] && h('p', {}, c.adresses[0].valeur), v && c.telephones?.slice(0, 2).map(t => h('p', {}, tel(t))), v && c.courriels?.[0] && h('p', {}, h('a', { href: 'mailto:' + c.courriels[0].valeur }, c.courriels[0].valeur))))
}
function fiche(id, encart) {
  const p = D.personnes[id]; if (!p) return introuvable()
  const unions = D.graphe.unions.filter(u => u.conjoints.includes(id)), parentsU = D.graphe.unions.filter(u => u.enfants.includes(id)), c = p.contact || {}
  const { entiers, demis } = fratrie(D, id), a = age(p.naissance?.date, p.deces?.date)
  const ligne = (t, ...v) => h('div.ligne', {}, h('dt', {}, t), h('dd', {}, v)), src = x => x.source ? h('span.note', {}, ` (${x.source})`) : null
  const noms = { mobile: 'Mobile', domicile: 'Domicile', vacances: 'Vacances', travail: 'Travail', autre: 'Autre', site: 'Site internet', linkedin: 'LinkedIn', instagram: 'Instagram', facebook: 'Facebook' }
  const contacts = [...(c.adresses || []).map(x => ligne(x.type === 'vacances' ? 'Adresse de vacances' : 'Adresse', x.valeur, src(x))), ...(c.telephones || []).map(x => ligne((x.type !== 'autre' && noms[x.type]) || 'Téléphone', tel(x), src(x))), ...(c.courriels || []).map(x => ligne('E-mail', h('a', { href: 'mailto:' + x.valeur }, x.valeur), src(x))), ...(c.liens || []).filter(x => /^https?:/i.test(x.valeur)).map(x => ligne(noms[x.type] || 'Lien', h('a', { href: x.valeur, target: '_blank', rel: 'noopener noreferrer' }, x.valeur.replace(/^https?:\/\/(www\.)?/, '')), src(x)))]
  const etat = u => { const q = u.mariage ? quand(u.mariage) + lieu(u.mariage) : ''; return { 'marié': 'Mariage' + q, 'pacsé': 'Pacs' + q, 'union': 'Union' + q, 'séparé': 'Séparés', 'veuvage': 'Mariage' + q, 'divorcé': `Mariage${q}, divorce${u.divorce?.date ? ' en ' + u.divorce.date.slice(0, 4) : ''}` }[u.statut] }
  const evts = D.evenements.filter(e => e.personnes?.includes(id)), mem = D.memoires.filter(m => m.personnes.includes(id))
  const gens = x => (x?.participants || []).map((y, k) => [k ? ', ' : '', `${y.role} : `, lienP(y.personne)]), present = (t, x) => x?.participants?.length && ligne(t, gens(x)), FETES = { naissance: 'de la naissance de ', bapteme: 'au baptême de ', deces: 'du décès de ', sepulture: 'à la sépulture de ', mariage: 'au mariage de ', divorce: 'au divorce de ' }, roles = rolesDe(D, id)
  const plus = [present('Déclaration de naissance', p.naissance), p.bapteme && ligne('Baptême', `${quand(p.bapteme).trim()}${lieu(p.bapteme)}${p.bapteme.paroisse ? ', ' + p.bapteme.paroisse : ''}`, p.bapteme.participants && h('div', {}, gens(p.bapteme))), present('Déclaration de décès', p.deces), p.sepulture && ligne('Sépulture', `${quand(p.sepulture).trim()}${lieu(p.sepulture).replace(/^ à /, ' ')}`), p.diplomes?.length && ligne('Diplômes', p.diplomes.join(', ')), p.decorations?.length && ligne('Décorations', p.decorations.join(', ')),
    p.residences?.length && ligne('Domiciles connus', h('ul.liste', {}, p.residences.map(x => h('li', {}, x.lieu, x.date ? h('span.note', {}, ` (${dateLongue(x.date)})`) : null)))), roles.length > 0 && ligne('Présent chez les autres', h('ul.liste', {}, roles.map(r => h('li', {}, `${r.role[0].toUpperCase()}${r.role.slice(1)} ${['parrain', 'marraine'].includes(r.role) ? 'de ' : FETES[r.type]}`, r.personnes.map((i, k) => [k ? ' et ' : '', lienP(i)]), r.x.date && h('span.note', {}, ` (${quand(r.x).trim()})`))))), p.archives?.length && ligne('Archives', p.archives.join(', '))].filter(Boolean)
  const fam = familleDe(id), surFiche = new Set((p.photos || []).map(f => f.fichier)), enAlbum = parPersonne().get(id) || [], ailleurs = enAlbum.filter((x, i) => !surFiche.has(x.f.fichier) && enAlbum.findIndex(y => y.f.fichier === x.f.fichier) === i)
  // une personne de la famille : son visage, son nom, ses dates
  const tuile = (i, plus) => { const x = D.personnes[i]; return h('a.tuile', { href: '#/p/' + i }, portrait(x), h('span', {}, h('strong', {}, nomComplet(x)), h('small', {}, logo(x), [annees(x), plus].filter(Boolean).join(', ')))) }
  const tuiles = (L, plus) => h('div.tuiles', {}, L.map(x => tuile(x, plus))), groupe = (titre, ...v) => h('div.groupe-famille', {}, h('h3', {}, titre), v)
  const voirDoute = e => { const v = e.target.closest('.fiche').querySelector('details.verifier.points'); if (!v) return; v.open = true; v.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }) }
  const doutes = contestees(D, id), doute = k => doutes.has(k) && [' ', h('button.incertain', { title: 'Les sources se contredisent : voir le détail', onclick: voirDoute }, 'date incertaine')]
  const ages = a !== null ? h('span.age', {}, `${a} ans`) : null, annexe = [
    contacts.length || vivant(p) ? h('section', {}, h('h2', {}, 'Coordonnées'), contacts.length ? h('dl', {}, contacts) : h('p.note', {}, 'Aucune coordonnée pour le moment.'), contacts.length && p.maj ? h('p.note', {}, `Fiche mise à jour en ${dateLongue(p.maj.slice(0, 7))}.`) : null) : null,
    plus.length ? h('section', {}, h('h2', {}, 'Parcours'), h('dl', {}, plus)) : null,
    p.notes?.length ? h('section', {}, h('h2', {}, 'Notes'), p.notes.map(n => h('p', {}, n))) : null,
    evts.length || mem.length ? h('section', {}, h('h2', {}, 'Évènements et souvenirs'), h('ul.liste', {}, mem.map(m => h('li', {}, h('a', { href: '#/souvenir/' + m.id }, m.titre))), evts.map(e => h('li', {}, h('span.note', {}, 'Annonce de l’ancien site : '), e.texte || e.titre)))) : null].filter(Boolean)
  return h(encart ? 'div.fiche' : 'main.fiche', {},
    h('header', {}, portrait(p, '.grand'), h('div', {}, fam && h('a.famille.' + fam.gemme, { href: '#/repertoire', onclick: () => Object.assign(etatRep, { nom: fam.nom, tous: true, q: '' }) }, gemme(fam.gemme), 'Famille ' + fam.nom), h('h1', {}, nomComplet(p), ' ', logo(p)), p.prenoms?.length > 1 && h('p.dates', {}, p.prenoms.join(', ')),
      h('div.vie', {}, p.naissance && h('p', {}, `${accord(p, 'Né', 'Née')}${quand(p.naissance)}${lieu(p.naissance)}`, vivant(p) ? ages : null, doute('naissance')),
        p.deces && h('p', {}, `${accord(p, 'Décédé', 'Décédée')}${quand(p.deces)}${lieu(p.deces)}`, ages, doute('décès')),
        p.professions?.length ? h('p', {}, p.professions.join(', ')) : null),
      h('div.actions', {}, h('button.principal', { onclick: () => formulairePersonne(ctx, p) }, COMPTES && !EDITE ? 'Proposer une modification' : 'Modifier la fiche'), h('nav.voir', { 'aria-label': 'Voir aussi' }, h('a', { href: `#/arbre/${id}/cercle` }, 'Descendance'), h('a', { href: `#/arbre/${id}/ascendance` }, 'Ascendance'), aUnLieu(D, id) && h('a', { href: `#/carte/${id}` }, 'Sur la carte'), h('a', { href: '#/lien/' + id, title: `Quel lien entre ${nomComplet(p)} et une autre personne ?` }, 'Lien avec…'), EDITE && h('a', { href: '#/journal/' + id }, 'Historique'))))),
    h('div.corps-fiche', {},
      COMPTES && rappel(D, enAttente, id),
      aPreciserSur(aPreciser, id),
      h('div.colonnes' + (annexe.length ? '' : '.seule'), {},
        h('section.sa-famille', {}, h('h2', {}, 'Famille'),
          parentsU.map(u => groupe('Parents', tuiles(u.conjoints))),
          unions.map(u => { const x = u.conjoints.find(i => i !== id); return h('div.groupe-famille.couple', {}, h('div.tete', {}, h('h3', {}, etat(u), doute(u.id)), h('button.discret', { onclick: () => formulaireUnion(ctx, id, u), 'aria-label': `Modifier cette union ou ajouter un enfant${x ? ', avec ' + nomComplet(D.personnes[x]) : ''}` }, 'Modifier')), x ? tuiles([x]) : h('p.note', {}, 'Conjoint non connu'), u.mariage?.participants && h('p.note', {}, gens(u.mariage)), u.notes?.map(n => h('p.note', {}, n)), u.enfants.length ? h('div.enfants', {}, h('h4', {}, u.enfants.length > 1 ? `${u.enfants.length} enfants` : 'Un enfant'), tuiles(u.enfants)) : null) }),
          h('button.ajout', { onclick: () => formulaireUnion(ctx, id) }, 'Ajouter un conjoint ou des enfants'),
          entiers.length ? groupe('Frères et sœurs', tuiles(entiers)) : null,
          demis.length ? groupe('Demi-frères et demi-sœurs', [...new Set(demis.map(x => x.par))].map(par => [h('p.note', {}, 'Enfants de ', lienP(par)), h('div.tuiles', {}, demis.filter(x => x.par === par).map(x => tuile(x.id, !x.sur && 'autre parent non connu')))])) : null),
        annexe.length ? h('div.annexe', {}, annexe) : null),
      p.photos?.length || ailleurs.length ? h('section', {}, h('h2', {}, 'Photos'), grille([...(p.photos || []).map(f => ({ f, alt: `Photo de ${nomComplet(p)}` })), ...ailleurs])) : null,
      p.documents?.length ? h('section', {}, h('h2', {}, 'Actes et documents'), grille(p.documents.map(f => ({ f, alt: `Document sur ${nomComplet(p)}` })))) : null))
}
// ---------- photos
let index2 = null
const parPersonne = () => { if (index2) return index2; index2 = new Map(); for (const a of D.photos || []) for (const f of a.photos) for (const i of f.personnes) (index2.get(i) || index2.set(i, []).get(i)).push({ f, a }); return index2 }
const legende = f => [f.legende, f.date && !f.legende?.includes(f.date.slice(0, 4)) ? dateLongue(f.date) : ''].filter(Boolean).join(', ')
// éléments : { f: photo, a: album éventuel, alt }
const grille = L => h('div.photos', {}, L.map((x, n) => h('figure', {}, h('button.photo', { onclick: () => agrandir(L, n), 'aria-label': `Agrandir : ${legende(x.f) || x.alt || 'photo'}` }, image(x.f.fichier, legende(x.f) || x.alt || '')), legende(x.f) && h('figcaption', {}, legende(x.f)))))
function agrandir(L, n) {
  const zone = h('div', {}), aller = k => { n = (n + k + L.length) % L.length; montrer() }
  const montrer = () => {
    const { f, a, alt } = L[n], im = h('img', { alt: legende(f) || alt || '' }); media(f.fichier).then(u => im.src = u, () => im.alt = 'Cette image ne se charge pas.')
    zone.replaceChildren(im, h('p', {}, legende(f)), f.personnes?.length ? h('p', {}, f.personnes.map((i, k) => [k ? ', ' : '', lienP(i)])) : '', a ? h('p.note', {}, 'Album : ', h('a', { href: '#/photos/' + a.id }, a.titre), ' ', h('button.discret', { onclick: () => { d.close(); formulairePhoto(ctx, a, f) } }, 'Modifier la légende et les personnes')) : '', L.length > 1 ? h('p.compte', {}, `${n + 1} sur ${L.length}`) : '')
  }
  const d = h('dialog.visionneuse', { 'aria-label': 'Photo', onclose: () => d.remove(), onclick: e => { if (e.target === d || e.target.closest('a')) d.close() }, onkeydown: e => { if (L.length > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) aller(e.key === 'ArrowRight' ? 1 : -1) } }, zone, h('div.actions', {}, L.length > 1 && h('button', { onclick: () => aller(-1) }, 'Précédente'), L.length > 1 && h('button', { onclick: () => aller(1) }, 'Suivante'), h('button', { onclick: () => d.close() }, 'Fermer')))
  montrer(); document.body.append(d); d.showModal()
}
const etatPhotos = { q: '' }
// récits et documents, puis tous les albums ; #/photos y mène directement
function souvenirs(auxPhotos) {
  const P = photos(); if (auxPhotos) setTimeout(() => P.scrollIntoView())
  return h('main', {}, h('h1', {}, 'Souvenirs'), h('p.sommaire', {}, h('a', { href: '#/photos', onclick: () => P.scrollIntoView() }, 'Aller aux photos')), h('section', {}, h('h2', {}, 'Récits et documents'), h('ul.souvenirs', {}, D.memoires.map(m => h('li', {}, h('a', { href: '#/souvenir/' + m.id }, m.titre), h('p', {}, m.resume))))), P)
}
function photos() {
  const zone = h('div', {}), n = h('p.compte', { role: 'status' }), A = D.photos || []
  const texte = new Map(A.map(a => [a, norm([a.titre, a.groupe, a.texte, ...a.photos.flatMap(f => [f.legende, f.date, ...f.personnes.map(i => nomComplet(D.personnes[i]))])].join(' '))]))
  const maj = () => {
    const m = norm(etatPhotos.q).split(' ').filter(Boolean), L = A.filter(a => m.every(k => texte.get(a).includes(k))), G = new Map(); for (const a of L) (G.get(a.groupe || 'Autres') || G.set(a.groupe || 'Autres', []).get(a.groupe || 'Autres')).push(a)
    n.textContent = `${L.length} album${L.length > 1 ? 's' : ''}, ${L.reduce((s, a) => s + a.photos.length, 0)} photos`
    zone.replaceChildren(...[...G].map(([g, L]) => h('section', {}, h('h3', {}, g), h('div.albums', {}, L.map(a => h('a.album', { href: '#/photos/' + a.id }, h('span.vignette', {}, a.photos[0] && image(a.photos[0].fichier, '')), h('span.nom-album', {}, a.titre), h('span.note', {}, `${a.photos.length} photo${a.photos.length > 1 ? 's' : ''}`)))))))
  }
  const q = h('input', { type: 'search', value: etatPhotos.q, placeholder: 'Une personne, un lieu, une année…', 'aria-label': 'Rechercher dans les photos', oninput: () => { etatPhotos.q = q.value; maj() } }); maj()
  return h('section.zone-photos', {}, h('div.titre', {}, h('h2', {}, 'Photos'), h('button', { onclick: () => formulaireAlbum(ctx) }, 'Créer un album')), h('div.recherche', {}, q), n, zone)
}
function album(id) {
  const a = (D.photos || []).find(x => x.id === id); if (!a) return introuvable()
  const gens = [...new Set(a.photos.flatMap(f => f.personnes))]
  return h('main', {}, h('p', {}, h('a', { href: '#/photos' }, 'Toutes les photos')), h('div.titre', {}, h('h1', {}, a.titre), h('button', { onclick: () => formulaireAlbum(ctx, a) }, 'Ajouter des photos')), a.texte && h('p.chapeau', {}, a.texte), grille(a.photos.map(f => ({ f, a, alt: a.titre }))), gens.length ? h('section', {}, h('h2', {}, 'Sur ces photos'), h('ul.gens', {}, gens.map(i => h('li', {}, lienP(i, true))))) : null)
}
// ---------- filtres de la carte complète : année de naissance (estimée d'après les proches si elle manque), vivants, décédés
const etatCarte = { de: '', a: '', vivants: true, morts: true, cacher: false, familles: new Set() }
function filtresCarte(N, appliquerFiltre, compte) {
  const C = etatCarte; let prevu = 0; const bientot = () => { prevu ||= requestAnimationFrame(() => { prevu = 0; maj() }) }, F = frise(N.map(n => n.an), C, bientot), P = menuPeriodes(C, () => { F.placer(); maj() }), L = legendeFamilles(D.site, C.familles, () => maj())
  const cases = [['vivants', 'Vivants'], ['morts', 'Décédés'], ['cacher', 'Masquer les autres']].map(([k, t]) => [k, h('input', { type: 'checkbox', checked: C[k], onchange: e => { C[k] = e.target.checked; maj() } }), t])
  const effacer = h('button.discret', { onclick: () => { Object.assign(C, { de: '', a: '', vivants: true, morts: true }); C.familles.clear(); F.placer(); L.placer(); for (const [k, c] of cases) c.checked = C[k]; maj() } }, 'Effacer les filtres')
  const maj = () => {
    const actif = C.de || C.a || !C.vivants || !C.morts || C.familles.size; P.placer(); effacer.style.visibility = actif ? '' : 'hidden'
    appliquerFiltre(actif ? n => dansPeriode(C, n.an) && (!C.familles.size || C.familles.has(cleFamille(n.famille))) && (C.vivants && C.morts || C.vivants && n.vie === 'vivant' || C.morts && n.vie === 'mort') : null, C.cacher)
    const reste = N.filter(n => !n.hors).length; compte.textContent = actif ? `${reste.toLocaleString('fr-FR')} sur ${N.length.toLocaleString('fr-FR')} personnes` : `${N.length.toLocaleString('fr-FR')} personnes`
  }
  const el = h('div.filtres-carte', { role: 'group', 'aria-label': 'Filtres' }, P.el, F.el, cases.map(([k, c, t]) => h('label', { title: k === 'cacher' ? 'Retire de la carte les personnes écartées par les filtres, au lieu de les pâlir' : null }, c, ' ' + t)), effacer)
  maj(); return { el, legende: L.el, montrerTous: () => { C.cacher = cases[2][1].checked = false; maj() } }
}
// branches masquées, arbre par arbre, gardées d'une visite à l'autre dans ce navigateur
const plisDe = cle => { try { return new Set(JSON.parse(localStorage.getItem('plis') || '{}')[cle]) } catch { return new Set() } }
const garderPlis = (cle, plis) => { try { const T = JSON.parse(localStorage.getItem('plis') || '{}'); if (plis.size) T[cle] = [...plis]; else delete T[cle]; localStorage.setItem('plis', JSON.stringify(T)) } catch { /* navigation privée : gardées jusqu'au rechargement */ } }
const optionsArbre = { conjoints: true, emplois: false }; try { Object.assign(optionsArbre, JSON.parse(localStorage.getItem('options-arbre'))) } catch { /* navigation privée */ }
const etatArbre = {} // garde la vue, la personne choisie et l'encart quand la page est redessinée
function arbre(id, vue = 'cercle') {
  const TOUT = vue === 'tout'; if (TOUT) id = D.personnes[D.site.pierre] ? D.site.pierre : Object.keys(D.personnes)[0]
  if (!D.personnes[id]) return introuvable()
  const cle = id + '/' + vue; if (etatArbre.cle !== cle) { for (const k in etatArbre) delete etatArbre[k]; etatArbre.cle = cle }
  const plis = etatArbre.plis ||= new Set([...plisDe(cle)].filter(i => D.personnes[i]))
  if (TOUT && (!carteFaite || carteTout.pour !== [...plis].join())) { carteTout = preparer(D, familleDe, plis); carteTout.pour = [...plis].join(); carteFaite = true }
  const redessiner = () => { garderPlis(cle, plis); afficher() }
  // masque ou affiche la branche de n, qui reste à la même place à l'écran
  const plier = n => {
    if (!n.caches && !n.pliable) return false
    if (!n.caches) plis.add(n.id); else if (!plis.delete(n.id)) carteTout.plieur.enfants(n.id).forEach(i => carteTout.plieur.coupables(plis, i).forEach(f => plis.delete(f)))
    E.ancre = { id: n.id, rang: N.filter(m => m.id === n.id).indexOf(n), x: n.x, y: n.y }; redessiner(); return true
  }
  // personne cachée dans une branche masquée : on ouvre ce qui la cache
  const devoiler = i => { const F = TOUT ? carteTout.plieur.coupables(plis, i) : r.masquees.get(i); F.forEach(f => plis.delete(f)); if (TOUT && carteTout.plieur.caches(plis).has(i)) plis.clear(); E.cible = i; redessiner() }
  const E = etatArbre, p = D.personnes[id], ouvrir = (n, i = n.id) => choisir(n, i, true), r = TOUT ? dessinerTout(carteTout, n => ouvrir(n), plier) : dessiner(D, id, vue, ouvrir, plis, plier, optionsArbre), N = r.noeuds, depart = TOUT ? N.find(n => n.id === id) : N[0]
  // chaque personne de l'arbre, conjoints compris, et les endroits où elle apparaît
  const ou = new Map(), noter = (i, n) => ou.has(i) ? ou.get(i).push(n) : ou.set(i, [n]); N.forEach(n => noter(n.id, n)); if (!TOUT) N.forEach(n => n.conjoints.forEach(i => noter(i, n)))
  const cachee = i => TOUT ? carteTout.masques.some(n => n.id === i) : r.masquees.has(i), tousIci = TOUT ? [...N, ...carteTout.masques] : N, masques = TOUT ? carteTout.masques.length : r.masques
  const encart = h('aside.encart', { 'aria-label': 'Fiche', hidden: true })
  const fermer = () => { encart.hidden = true; E.fiche = null }
  const montrer = i => {
    E.fiche = i; encart.hidden = false
    encart.replaceChildren(h('div.haut', {}, h('a', { href: '#/p/' + i }, 'Ouvrir en pleine page'), h('button.discret', { onclick: fermer }, 'Fermer')), ou.has(i) || cachee(i) ? '' : h('p.note', {}, 'Cette personne ne figure pas dans cet arbre.'), fiche(i, true)); encart.scrollTop = 0
  }
  const marquer = n => { N[E.sel]?.g.classList.remove('choisi'); N[E.sel]?.g.setAttribute('tabindex', -1); E.sel = N.indexOf(n); E.qui = n.id; n.g.classList.add('choisi'); n.g.setAttribute('tabindex', 0); n.g.parentNode.append(n.g) }
  const choisir = (n, i, ouvrir) => { if (n.cache) filtres.montrerTous(); marquer(n); if (ouvrir || E.fiche) montrer(i); n.g.focus({ preventScroll: true }); r.svg.centrer(n.x, n.y) }
  const sauter = i => { const L = ou.get(i); if (L) choisir(L[(L.indexOf(N[E.sel]) + 1) % L.length], i, true); else if (cachee(i)) devoiler(i); else montrer(i) }
  encart.addEventListener('click', e => { const a = e.target.closest('.fiche a[href^="#/p/"]'); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); sauter(decodeURIComponent(a.getAttribute('href').slice(4))) } })

  // recherche : une liste d'abord, le saut ensuite
  const liste = h('ul.propositions', { id: 'propositions', role: 'listbox', 'aria-label': 'Personnes trouvées', hidden: true }); let rang = -1, options = []
  const cacher = () => { liste.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant') }
  const viser = k => { options[rang]?.el.setAttribute('aria-selected', 'false'); rang = (k + options.length) % options.length; const o = options[rang].el; o.setAttribute('aria-selected', 'true'); q.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }) }
  const prendre = o => { cacher(); q.value = ''; if (o.ici) sauter(o.p.id); else location.hash = `#/arbre/${o.p.id}/cercle` }
  const proposer = () => {
    rang = -1; options = []; if (!q.value.trim()) return cacher()
    const tous = chercher(q.value).map(x => x.p), ici = tous.filter(x => ou.has(x.id) || cachee(x.id)), hors = tous.filter(x => !ou.has(x.id) && !cachee(x.id)), lignes = []
    const ajouter = (x, dedans) => {
      const dates = [x.naissance?.date && accord(x, 'né', 'née') + quand(x.naissance), x.deces?.date && accord(x, 'mort', 'morte') + quand(x.deces)].filter(Boolean).join(', '), conj = [...new Set(D.graphe.unions.filter(u => u.conjoints.includes(x.id)).flatMap(u => u.conjoints).filter(i => i !== x.id))].map(i => nomComplet(D.personnes[i]))
      const o = { p: x, ici: dedans }; o.el = h('li', { role: 'option', id: 'prop' + options.length, 'aria-selected': 'false', onpointerdown: e => e.preventDefault(), onclick: () => prendre(o) }, h('strong', {}, logo(x), nomComplet(x)), h('span', {}, dates || 'dates inconnues'), conj.length ? h('span', {}, 'avec ' + conj.join(', puis ')) : null); options.push(o); lignes.push(o.el)
    }
    const titre = t => lignes.push(h('li.groupe', { role: 'presentation' }, t))
    ici.slice(0, 30).forEach(x => ajouter(x, true)); if (ici.length > 30) titre(`et ${ici.length - 30} autres : précisez le nom`)
    if (hors.length) { titre(ici.length ? 'Hors de cet arbre' : 'Personne dans cet arbre, mais ailleurs'); hors.slice(0, 8).forEach(x => ajouter(x, false)); if (hors.length > 8) titre(`et ${hors.length - 8} autres : précisez le nom`) }
    if (!tous.length) titre('Aucune personne trouvée')
    liste.replaceChildren(...lignes); liste.hidden = false; liste.scrollTop = 0; q.setAttribute('aria-expanded', 'true'); if (options.length) viser(0)
  }
  const q = h('input', { type: 'search', placeholder: 'Aller à une personne…', title: 'Raccourci : /', role: 'combobox', 'aria-label': 'Aller à une personne', 'aria-controls': 'propositions', 'aria-expanded': 'false', 'aria-autocomplete': 'list', autocomplete: 'off', oninput: proposer, onfocus: proposer, onblur: cacher,
    onkeydown: e => {
      if (e.key === 'Escape') { e.preventDefault(); if (liste.hidden) q.blur(); else cacher() }
      else if (!liste.hidden && options.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); viser(rang + (e.key === 'ArrowDown' ? 1 : -1)) }
      else if (!liste.hidden && options[rang] && e.key === 'Enter') { e.preventDefault(); prendre(options[rang]) }
    } })

  const titre = TOUT ? 'Toute la famille' : (vue === 'ascendance' ? 'Ascendance de ' : 'Descendance de ') + nomComplet(p)
  const compte = h('p.compte', { role: 'status' }, `${r.total.toLocaleString('fr-FR')} personne${r.total > 1 ? 's' : ''}${TOUT ? '' : `, ${r.generations} génération${r.generations > 1 ? 's' : ''}`}`)
  const filtres = TOUT ? filtresCarte(tousIci, r.svg.filtrer, compte) : null
  const regler = (k, v) => {
    optionsArbre[k] = v; try { localStorage.setItem('options-arbre', JSON.stringify(optionsArbre)) } catch { /* navigation privée */ }
    const n = N[E.sel]; if (n) E.ancre = { id: n.id, rang: N.filter(m => m.id === n.id).indexOf(n), x: n.x, y: n.y }; else E.entier = true
    afficher(); requestAnimationFrame(() => document.getElementById('option-' + k)?.focus())
  }
  const casesArbre = TOUT ? null : h('div.filtres-carte', { role: 'group', 'aria-label': 'Afficher' }, [vue !== 'ascendance' && ['conjoints', 'Afficher les conjoints'], ['emplois', 'Afficher les emplois']].filter(Boolean).map(([k, t]) => h('label', {}, h('input', { type: 'checkbox', id: 'option-' + k, checked: optionsArbre[k], onchange: e => regler(k, e.target.checked) }), ' ' + t)))
  const page = h('main.page-arbre', {}, h('div.barre', {}, h('h1', {}, !TOUT && logo(p), titre), compte, h('div.aller', {}, q, liste),
    h('nav.vues', { 'aria-label': 'Présentation' }, !TOUT && [['cercle', 'Cercle'], ['lignes', 'Lignes'], ['ascendance', 'Ascendance']].map(([k, t]) => h('a', { href: `#/arbre/${id}/${k}`, 'aria-current': k === vue ? 'page' : null }, t)), h('button', { onclick: () => r.svg.zoom(1 / 1.4), 'aria-label': 'Zoomer' }, '+'), h('button', { onclick: () => r.svg.zoom(1.4), 'aria-label': 'Dézoomer' }, '−'), h('button', { onclick: () => r.svg.recadrer() }, 'Tout voir')), filtres?.el || casesArbre),
    filtres?.legende,
    h('div.scene', {}, r.svg, encart), h('div.pied-arbre', {}, h('ul.aide', { 'aria-label': 'Raccourcis clavier' }, [[['←', '↑', '↓', '→'], 'changer de personne'], [['Espace'], 'masquer ou afficher la branche'], [['Entrée'], 'ouvrir la fiche'], [['Maj', '←→'], 'déplacer la vue'], [['+', '−'], 'zoomer'], [['/'], 'chercher'], [['Échap'], 'fermer la fiche']].map(([T, t]) => h('li', {}, T.map(k => h('kbd', {}, k)), ' ' + t))), h('div.vues', { role: 'group', 'aria-label': 'Branches et téléchargement' }, masques ? h('button', { onclick: () => { plis.clear(); redessiner() } }, `Tout déplier (${masques.toLocaleString('fr-FR')} masquée${masques > 1 ? 's' : ''})`) : null, h('span.note', {}, 'Télécharger'), boutonFichier('SVG', 'L’arbre entier en image SVG, nette à toutes les tailles', () => enSvg(r, titre)), boutonFichier('Excel', 'Les personnes et les unions de cet arbre, en tableau', () => enExcel(titre, !TOUT ? r.ids : tousIci.some(n => n.hors) ? tousIci.filter(n => !n.hors).map(n => n.id) : null)))))
  const clavier = e => {
    if (!page.isConnected) return removeEventListener('keydown', clavier)
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || e.target.closest?.('input, select, textarea')) return
    const n = N[E.sel]?.cache ? null : N[E.sel], debut = depart?.cache ? N.find(x => !x.cache) : depart, fleche = /^Arrow/.test(e.key)
    if (fleche && e.shiftKey) { e.preventDefault(); r.svg.deplacer(...{ ArrowLeft: [-120, 0], ArrowRight: [120, 0], ArrowUp: [0, -120], ArrowDown: [0, 120] }[e.key]) }
    else if (fleche) { e.preventDefault(); const m = n ? TOUT ? voisinTout(N, n, e.key) : voisin(N, n, e.key, vue) : debut; if (m) choisir(m, m.id) }
    else if (e.key === '/') { e.preventDefault(); q.focus() }
    else if (e.key === '+' || e.key === '=') r.svg.zoom(1 / 1.4)
    else if (e.key === '-') r.svg.zoom(1.4)
    else if (e.key === 'Escape') fermer()
    else if ((e.key === 'Enter' || e.key === ' ') && (e.target === r.svg || e.target.closest?.('.noeud'))) { e.preventDefault(); const m = e.target === r.svg ? n || debut : N.find(x => x.g === e.target.closest('.noeud')); if (!m) return; if (e.key !== ' ' || !plier(m)) choisir(m, m.id, true) }
  }
  addEventListener('keydown', clavier)
  const A = E.ancre, ancre = A && (N.filter(n => n.id === A.id)[A.rang] || N.find(n => n.id === A.id)), cible = E.cible; E.ancre = E.cible = null; if (E.entier) E.cadre = E.entier = null
  if (E.cadre) r.svg.cadre(ancre ? r.svg.decaler(E.cadre, ancre.x - A.x, ancre.y - A.y) : E.cadre); const garde = N[E.sel]?.id === E.qui ? N[E.sel] : N.find(n => n.id === E.qui) || ancre; delete E.sel; if (garde) marquer(garde); if (A || cible) requestAnimationFrame(() => { if (!page.isConnected) return; if (cible) sauter(cible); else N[E.sel]?.g.focus({ preventScroll: true }) }); if (E.fiche && D.personnes[E.fiche]) montrer(E.fiche)
  quitterArbre = () => { E.cadre = r.svg.entier() ? null : r.svg.cadre() }
  return page
}
let quitterArbre
const versTout = () => h('a.vers-tout', { href: '#/tout' }, gemme(D.site.familles?.[Object.keys(D.site.familles)[0]]), h('strong', {}, 'Toute la famille'), h('span', {}, `Les ${Object.keys(D.personnes).length.toLocaleString('fr-FR')} personnes sur un seul arbre, des plus anciennes en haut aux plus jeunes en bas`))
function arbres() {
  const res = h('ul.resultats', {}), q = h('input', { type: 'search', placeholder: 'Partir d’une autre personne…', 'aria-label': 'Choisir une personne', oninput: () => res.replaceChildren(...(q.value.trim() ? chercher(q.value).slice(0, 8).map(x => h('li', {}, portrait(x.p), h('a', { href: `#/arbre/${x.p.id}/cercle` }, logo(x.p), nomComplet(x.p)), h('span.dates', {}, annees(x.p)))) : [])) })
  return h('main', {}, h('h1', {}, 'Arbres'), versTout(), h('div.deux', {}, [...new Set(D.graphe.arbres.map(a => a.groupe || ''))].map(g => h('section', {}, g && h('h2', {}, g), h('ul.liste', {}, D.graphe.arbres.filter(a => (a.groupe || '') === g).map(lienArbre))))), h('div.recherche', {}, q, res),
    h('p', {}, h('a', { href: '#/telecharger' }, 'Télécharger toutes les données')))
}
function telechargements() {
  const nom = ext => `${D.site.id}_v${D.version?.numero ?? 0}.${ext}`, fichier = (format, type, faire) => async () => { await noterExport(format); enregistrer(new Blob([faire()], { type }), nom(format)) }
  const bloc = (titre, texte, bouton) => h('section', {}, h('h2', {}, titre), h('p', {}, texte), h('p.actions', {}, bouton))
  return h('main', {}, h('h1', {}, 'Télécharger'), h('p', {}, `Données actuelles : ${version()}, du ${infosVersion(D).du}. `, h('strong', {}, 'Ces fichiers ne sont pas protégés par mot de passe'), ' et contiennent des données personnelles : gardez-les dans la famille.'),
    COMPTES && bloc('Sauvegarde complète', 'Tout, dans un zip : fiches, photos, actes scannés, souvenirs et journal des modifications. Gardez-en une copie chez vous : plus il y en a, moins les données risquent de se perdre. Le responsable sait la remettre en place. Les comptes et les réglages du site n’y sont pas.', h('a.bouton.principal', { href: '/sauvegarde.zip', download: '' }, 'Télécharger la sauvegarde')),
    bloc('Pour la famille', 'Un zip à ouvrir sans le site : un Excel de tout le monde avec les contacts, les photos, et les deux formats ci-dessous.', boutonFichier('Télécharger Excel et photos (zip)', 'Excel, données et photos', toutExporter)),
    bloc('Pour un logiciel de généalogie', 'Fichier GEDCOM, lu par Geneanet, Heredis, Gramps ou Ancestry. Sans adresses, téléphones ni courriels, mais avec les personnes vivantes : à vérifier avant toute mise en ligne.', boutonFichier('Télécharger en GEDCOM (.ged)', 'GEDCOM 5.5.1', fichier('ged', 'text/plain;charset=utf-8', () => gedcom(D)))),
    bloc('Pour un programme', 'Toutes les données dans un seul fichier JSON, au standard GEDCOM X, avec les coordonnées.', boutonFichier('Télécharger en GEDCOM X (.json)', 'application/x-gedcomx-v1+json', fichier('gedcomx.json', 'application/json', () => JSON.stringify(documentUnique(D), null, 1)))),
    h('p.note', {}, 'Chaque arbre se télécharge aussi en SVG ou en Excel depuis sa page.'))
}
let toutesEpoques = false
function evenements() {
  const tous = evenementsDe(D), E = tous.filter(e => toutesEpoques || e.date >= DEPUIS).reverse()
  const T = { mariage: 'Mariage', naissance: 'Naissance', bapteme: 'Baptême', deces: 'Décès' }, ans = [...new Set(E.map(e => e.date.slice(0, 4)))].sort().reverse()
  return h('main', {}, h('h1', {}, 'Évènements'),
    h('p.note', {}, 'Cette liste se remplit toute seule avec les dates des fiches. Pour ajouter ou corriger un évènement, modifiez la fiche de la personne. ', h('button.discret', { onclick: () => { toutesEpoques = !toutesEpoques; afficher() } }, toutesEpoques ? `Seulement depuis ${DEPUIS}` : `Voir aussi avant ${DEPUIS} (${(tous.length - E.length).toLocaleString('fr-FR')})`)),
    h('section', {}, ans.map(a => h('div.annee', {}, h('h2', {}, a), h('ul.liste', {}, E.filter(e => e.date.startsWith(a)).map(e => h('li.' + e.type, {}, h('span.quand', {}, dateLongue(e.date).replace(/ ?\d{4}$/, '') || T[e.type]), h('span', {}, h('strong', {}, e.titre), e.texte && e.texte !== e.titre ? h('span.note', {}, ' ' + e.texte) : null, e.personnes?.length ? h('span.liens', {}, e.personnes.map(i => [' ', lienP(i)])) : null))))))))
}
function souvenir(id) {
  const m = D.memoires.find(x => x.id === id); if (!m) return introuvable()
  return h('main.recit', {}, h('p', {}, h('a', { href: '#/souvenirs' }, 'Souvenirs')), h('h1', {}, m.titre), h('p.chapeau', {}, m.resume), h('p', {}, m.personnes.map(i => lienP(i))),
    m.fichiers.map(f => {
      const ext = f.fichier.split('.').pop()
      if (ext === 'mp3') { const a = h('audio', { controls: true, preload: 'none' }), b = h('button', { onclick: async () => { b.disabled = true; b.textContent = 'Chargement…'; a.src = await media(f.fichier); b.replaceWith(a); a.play().catch(() => {}) } }, 'Écouter'); return h('figure', {}, h('figcaption', {}, f.legende), b) }
      if (ext === 'pdf') { const b = h('button', { onclick: async () => { b.disabled = true; b.textContent = 'Préparation…'; h('a', { href: await media(f.fichier), download: f.fichier }).click(); b.disabled = false; b.textContent = 'Télécharger le PDF' } }, 'Télécharger le PDF'); return h('figure', {}, h('figcaption', {}, f.legende), b) }
      return h('figure', {}, image(f.fichier, f.legende || m.titre), f.legende && h('figcaption', {}, f.legende))
    }), m.texte.map(t => h('p', {}, t)))
}
const introuvable = () => h('main', {}, h('h1', {}, 'Page introuvable'), h('p', {}, 'Cette fiche a peut-être été renommée. ', h('a', { href: '#/repertoire' }, 'Chercher dans le répertoire')))

const VISUALISATION = [['carte', 'Carte'], ['epoques', 'Époques'], ['metiers', 'Métiers'], ['prenoms', 'Prénoms'], ['ages', 'Âges']]
// menu « Bonus » : selon le compte
const autres = () => [['telecharger', 'Télécharger'], COMPTES && ['attente', `En attente${compteur()}`], EDITE && ['journal', 'Journal'], MOI?.role === 'admin' && ['utilisateurs', 'Utilisateurs']].filter(Boolean)
const compteur = () => COMPTES && nombre(enAttente) ? ` (${nombre(enAttente)})` : ''
// cloche des éditeurs et des administrateurs : combien de modifications attendent leur validation
const cloche = () => {
  const n = nombre(enAttente), t = n ? `${n} modification${n > 1 ? 's' : ''} à valider` : 'Aucune modification à valider', NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), c = document.createElementNS(NS, 'path')
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); c.setAttribute('d', 'M12 3v2M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21.5h4'); s.append(c)
  return h('a.cloche', { href: '#/attente', title: t, 'aria-label': t }, s, n ? h('b', {}, n > 99 ? '99+' : n) : null)
}
function afficher() {
  quitterArbre?.(); quitterArbre = null
  const [, page = '', a, b] = location.hash.split('/').map(decodeURIComponent)
  const vue = page === 'repertoire' ? repertoire() : page === 'p' ? fiche(a) : page === 'arbres' ? arbres() : page === 'telecharger' ? telechargements() : page === 'arbre' ? arbre(a, ['cercle', 'lignes', 'ascendance'].includes(b) ? b : 'cercle') : page === 'epoques' || page === 'metiers' ? pageChiffres(D, { familleDe, lienP, gemme, couleurs: GEMMES }, page) : page === 'prenoms' || page === 'ages' ? pageDemographie(D, { familleDe, lienP }, page) : page === 'lien' ? pageLien(D, { lienP, portrait, aller: ctx.aller }, a, b) : page === 'tout' ? arbre(null, 'tout') : page === 'carte' ? pageGeo(D, { familleDe, lienP, gemme, couleurs: GEMMES, personne: a }) : page === 'attente' && COMPTES ? pageAttente(D, enAttente, EDITE, rafraichir) : page === 'utilisateurs' && MOI?.role === 'admin' ? pageUtilisateurs(MOI) : page === 'journal' && EDITE ? pageJournal(D, a) : page === 'precisions' ? pagePrecisions(aPreciser) : page === 'evenements' ? evenements() : page === 'souvenir' ? souvenir(a) : page === 'souvenirs' ? souvenirs() : page === 'photos' ? (a ? album(a) : souvenirs(true)) : accueil()
  const lien = (r, t, ...pages) => h('a', { href: r, 'aria-current': pages.includes(page) ? 'page' : null }, t), menu = (...x) => { const a = lien(...x); a.className = 'deroulant'; return a }
  const A = autres(), sous = [['Visualisation', VISUALISATION], ['Bonus', A]].find(([, L]) => L.length > 1 && L.some(x => x[0] === page))
  document.body.dataset.page = page || 'accueil'
  app.replaceChildren(h('nav.menu', { 'aria-label': 'Menu' }, h('a.marque', { href: '#/' }, D.site.titre), lien('#/arbres', 'Arbres', 'arbres', 'arbre', 'tout'), lien('#/repertoire', 'Répertoire', 'repertoire', 'p'), lien('#/lien', 'Parenté', 'lien'), lien('#/evenements', 'Évènements', 'evenements'), lien('#/souvenirs', 'Souvenirs', 'souvenirs', 'souvenir', 'photos'), menu('#/carte', 'Visualisation', ...VISUALISATION.map(x => x[0])), lien('#/precisions', 'À préciser', 'precisions'), A.length > 1 ? menu('#/telecharger', `Bonus${EDITE ? '' : compteur()}`, ...A.map(x => x[0])) : lien('#/telecharger', 'Télécharger', 'telecharger'), EDITE && cloche(), COMPTES ? [MOI.id === 'famille' ? null : h('a.mode', { href: '/motdepasse', title: 'Changer mon mot de passe' }, MOI.nom), h('button.discret', { onclick: quitter }, 'Se déconnecter')] : h('button.discret', { onclick: quitter }, 'Se déconnecter')),
    attente.length ? h('div.attente-envoi', { role: 'status' }, h('p', {}, `${attente.length} modification${attente.length > 1 ? 's' : ''} pas encore envoyée${attente.length > 1 ? 's' : ''}. Téléchargez le fichier, puis envoyez-le au responsable du site.`), h('input', { id: 'signature', value: signature, required: true, maxLength: 100, placeholder: 'Votre prénom et nom', 'aria-label': 'Votre prénom et nom', autocomplete: 'name', oninput: e => signature = e.target.value }), h('button.principal', { onclick: exporter }, 'Télécharger mes modifications')) : '', sous ? h('nav.sous-menu', { 'aria-label': sous[0] }, sous[1].map(([p, t]) => lien('#/' + p, t, p))) : '', vue)
}
function demarrer() { addEventListener('hashchange', () => { afficher(); scrollTo(0, 0); suivre().catch(() => {}) }); addEventListener('visibilitychange', () => suivre().catch(() => {})); addEventListener('beforeunload', e => { if (attente.length) e.preventDefault() }); afficher() }

if (COMPTES) { await lireDonnees(); await lireAttente(); demarrer() }
else if (!globalThis.crypto?.subtle) app.replaceChildren(h('main.connexion', {}, pierreDuSeuil().svg, h('div.entree', {}, h('h1', {}, document.title), h('p', {}, 'Ouvrez ce site avec une adresse en https:// pour y accéder.'))))
else {
  const k = sessionStorage.getItem(CLE) || localStorage.getItem(CLE)
  if (!k) connexion()
  else try { cle = await importer(b64.lire(k)); await ouvrirDonnees(); demarrer() } catch (e) { if (e.name === 'OperationError') { localStorage.removeItem(CLE); sessionStorage.removeItem(CLE); connexion('Le mot de passe a changé. Saisissez le nouveau.') } else connexion(e.message) }
}
