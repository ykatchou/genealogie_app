// Deux pages, « Époques » et « Métiers » : combien de personnes connues à chaque période, et le nuage des métiers
import { h, annees, nomComplet, vivant, norm } from './outils.js'
import { cleFamille } from './filtres.js'

// Les fiches écrivent « Notaire à Nantes », « notaire royal », « pharmacienne »… : première règle qui convient
const REGLES = [
  [/^(adresse|divers|sieur|seigneur|licencie|maitre$|membre des|ex employe|ministere|ena$|sncf$|edf$|fmi|cea |c n r s|pechiney|st gobain|tresor public|administration$|conseil general|droit$|banque ste|laboratoire|direction juridique|assistance medicale)/, null],
  [/joaill|diamants/, 'joaillier'], [/orfevre/, 'orfèvre'], [/clerc de notaire/, 'clerc de notaire'], [/notaire|tabellion/, 'notaire'], [/informati/, 'informaticien'], [/ingenieur/, 'ingénieur'],
  [/medecin|cardiolog|radiolog|gastro/, 'médecin'], [/chirurgien|officier de sante/, 'chirurgien'], [/pharmac|apothic/, 'pharmacien'], [/infirmi/, 'infirmière'], [/sage femme/, 'sage-femme'], [/instit(ut)?(eur|rice)|maitre d ecole/, 'instituteur'], [/profess|enseignant/, 'professeur'],
  [/pilote/, 'pilote'], [/capitaine|colonel|lieutenant|commandant|general de|officier|militaire|escadron|bataillon|garde national/, 'militaire'], [/ambassad/, 'diplomate'], [/conseil d etat|secretaire d etat|conseille(r)? du ro|senateur/, 'serviteur de l’État'], [/^maire|adjoint au maire/, 'maire'], [/cure|chanoine|chamoine|pretre/, 'prêtre'], [/pasteur/, 'pasteur'],
  [/drap/, 'drapier'], [/epicier/, 'épicier'], [/boulang/, 'boulanger'], [/vice president assurance|directeur|directrice|pdg/, 'directeur'], [/avocat/, 'avocat'], [/avoue/, 'avoué'], [/magistrat|juge/, 'magistrat'], [/huissier/, 'huissier'], [/greffier/, 'greffier'], [/sergent/, 'sergent de justice'], [/docteur en droit|juriste/, 'juriste'],
  [/comptable|actuaire/, 'comptable'], [/banqu|bancaire|credit lyonnais/, 'banquier'], [/receveur|percepteur/, 'receveur'], [/douanes/, 'douanier'], [/inspecteur/, 'inspecteur'], [/controleur/, 'contrôleur'], [/representant|commercial|voyageur de commerce/, 'représentant de commerce'], [/courtier/, 'courtier'], [/agent|employe|redacteur|chef (de|du) bureau/, 'employé'], [/libraire|bibliothe/, 'bibliothécaire ou libraire'],
  [/proprietaire/, 'propriétaire'], [/rentier/, 'rentier'], [/bourgeois/, 'bourgeois'], [/cultivateur|fermier/, 'cultivateur'], [/tailleur|couturiere/, 'tailleur'], [/charpentier/, 'charpentier'], [/serrurier/, 'serrurier'], [/macon|batteur de pave/, 'maçon'], [/restaurateur|cabaretier/, 'restaurateur'], [/mercier/, 'mercier'], [/blatier|grennetier|grainetier|semoulier/, 'marchand de grains'], [/negociant/, 'négociant'], [/peintre/, 'peintre'], [/musique|altiste|orchestre/, 'musicien'], [/homme de lettres|ecrivain|poete/, 'écrivain'], [/^marchand/, 'marchand'], [/decorateur/, 'décorateur'], [/nourrice|assistante maternelle/, 'nourrice']
]
// règles propres à une famille : « metiers » dans reglages/site.json, par exemple { "tonnel": "tonnelier" }
let propres = []
export const reglerMetiers = (M = {}) => { propres = Object.entries(M).map(([k, m]) => [{ test: n => n.includes(k) }, m]) }
export function metier(t) {
  const n = norm(t); if (!n) return null
  for (const [r, m] of [...propres, ...REGLES]) if (r.test(n)) return m
  return t.toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+(à|aux?|en)\s.*$/, '').replace(/^maître\s+/, '').trim() || null
}
export function metiers(personnes) {
  const M = new Map(); for (const p of Object.values(personnes)) for (const m of new Set((p.professions || []).flatMap(x => x.split(/[,;/]/)).map(metier).filter(Boolean))) (M.get(m) || M.set(m, []).get(m)).push(p)
  return M
}

const an = x => +(x?.date?.slice(0, 4) || 0), PAS = 25, nb = n => n.toLocaleString('fr-FR'), pl = (n, s) => `${nb(n)} ${s}${n > 1 ? 's' : ''}`
export function naissances(L) { const N = new Map(); for (const p of L) { const a = an(p.naissance); if (a) { const d = Math.floor(a / PAS) * PAS; N.set(d, (N.get(d) || 0) + 1) } } return N }
// En vie l'année a : faute de date de décès, 60 ans de vie pour les anciens, toujours en vie pour les autres
export const enVie = (L, a) => L.reduce((s, p) => { const n = an(p.naissance); return s + (n && n <= a && a <= (an(p.deces) || (vivant(p) ? 9999 : n + 60)) ? 1 : 0) }, 0)
const rond = m => { const e = 10 ** Math.floor(Math.log10(m)), k = m / e; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * e }

// nombre minimal de personnes par métier, gardé quand on revient sur la page ; une famille seule montre tout
const seuils = { toutes: 3, famille: 0 }
let choix = null // famille montrée, la même sur les deux pages
export function pageChiffres(D, { familleDe, lienP, gemme, couleurs }, page) {
  reglerMetiers(D.site.metiers)
  const tous = Object.values(D.personnes), F = D.site.familles || {}, dates = tous.filter(p => an(p.naissance)), fam = new Map(tous.map(p => [p.id, cleFamille(familleDe(p.id))]))
  const G = [...new Set(Object.values(F))].map(g => ({ g, nom: Object.keys(F).filter(n => F[n] === g).join(', ') })).concat({ g: 'autres', nom: 'Autres familles' }), debut = Math.floor(Math.min(...dates.map(p => an(p.naissance))) / PAS) * PAS, dernier = Math.max(...dates.map(p => an(p.naissance))), fin = Math.floor(dernier / PAS) * PAS
  const T = naissances(tous), P = []; for (let d = debut; d <= fin; d += PAS) P.push(d)
  const barres = h('div.barres', { role: 'group', 'aria-label': 'Naissances connues par période de 25 ans' }), courbe = h('div.courbe', {}), lu1 = h('p.lecture', { role: 'status' }), lu2 = h('p.lecture', { role: 'status' }), table = h('div', {}), boutons = h('div.choix-famille', { role: 'group', 'aria-label': 'Montrer une famille' })
  const max = Math.max(...T.values()), pasY = rond(max / 5), haut = Math.ceil(max / pasY) * pasY, periode = d => `De ${d} à ${Math.min(d + PAS - 1, dernier)}`
  const choisir = g => { choix = g; dessiner(); dessinerNuage() }
  const dessiner = () => {
    const f = G.find(x => x.g === choix), sel = f && tous.filter(p => fam.get(p.id) === f.g), N = f && naissances(sel), c = f ? couleurs[f.g] || 'var(--mine)' : 'var(--encre)'
    boutons.replaceChildren(h('button', { 'aria-pressed': String(!f), onclick: () => choisir(null) }, 'Toutes les familles'), ...G.map(x => h('button', { 'aria-pressed': String(x.g === choix), onclick: () => choisir(x.g) }, gemme(x.g), x.nom)))
    const dire = d => `${periode(d)} : ${pl(T.get(d) || 0, 'naissance')}${f ? `, dont ${nb(N.get(d) || 0)} ${f.nom}` : ''}`, repos = f ? `${f.nom} : ${pl(sel.length, 'personne')}, en couleur ; toutes les familles en gris.` : `Le plus grand nombre : ${dire([...T].sort((a, b) => b[1] - a[1])[0][0]).replace(/^De/, 'de')}.`
    lu1.textContent = repos
    barres.replaceChildren(h('div.grille', { 'aria-hidden': 'true' }, Array.from({ length: haut / pasY + 1 }, (_, i) => h('span', { style: `bottom:${i * pasY / haut * 100}%` }, nb(i * pasY)))), ...P.map(d => {
      const t = T.get(d) || 0, v = f ? N.get(d) || 0 : t, voir = () => lu1.textContent = dire(d) + '.', b = h('div.barre-an', { tabIndex: 0, role: 'img', 'aria-label': dire(d), onpointerenter: voir, onfocus: voir, onpointerleave: () => lu1.textContent = repos, onblur: () => lu1.textContent = repos }, f && h('i.fond', { style: `height:${t / haut * 100}%` }), h('i', { style: `height:${v / haut * 100}%;background:${c}` }), h('span', { 'aria-hidden': 'true' }, d % 100 ? '' : String(d))); return b
    }))
    // courbe des personnes en vie, tous les cinq ans
    const L = f ? sel : tous, A = []; for (let a = debut; a < dernier; a += 5) A.push([a, enVie(L, a)]); A.push([dernier, enVie(L, dernier)])
    const m = Math.max(1, ...A.map(x => x[1])), py = rond(m / 4), my = Math.ceil(m / py) * py, X = a => (a - debut) / (dernier - debut) * 100, Y = v => 100 - v / my * 100, ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true')
    const trace = A.map(([a, v], i) => `${i ? 'L' : 'M'}${X(a).toFixed(2)} ${Y(v).toFixed(2)}`).join(''); for (const [d, o] of [[trace + 'V100H0Z', { fill: c, 'fill-opacity': .12 }], [trace, { fill: 'none', stroke: c, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }]]) { const e = document.createElementNS(ns, 'path'); e.setAttribute('d', d); for (const k in o) e.setAttribute(k, o[k]); if (o.fill !== 'none') e.style.fill = c; else e.style.stroke = c; svg.append(e) }
    const dire2 = ([a, v]) => `En ${a} : ${pl(v, 'personne')} de ${f ? 'cette famille' : 'l’arbre'} en vie.`, top = A.reduce((x, y) => y[1] > x[1] ? y : x), fil = h('i.fil', { hidden: true }), pt = h('i.point', { hidden: true, style: `background:${c}` }); let k = A.length - 1
    const montrer = i => { k = Math.max(0, Math.min(A.length - 1, i)); fil.hidden = pt.hidden = false; fil.style.left = pt.style.left = X(A[k][0]) + '%'; pt.style.top = Y(A[k][1]) + '%'; lu2.textContent = dire2(A[k]) }, cacher = () => { fil.hidden = pt.hidden = true; lu2.textContent = 'Le plus haut : ' + dire2(top).replace(/^E/, 'e') }
    const zone = h('div.trace', { tabIndex: 0, role: 'img', 'aria-label': `Personnes en vie de ${debut} à ${dernier}. Le plus haut : ${dire2(top)} Flèches gauche et droite pour lire chaque date.`, onpointermove: e => { const r = zone.getBoundingClientRect(), a = debut + (e.clientX - r.x) / r.width * (dernier - debut); montrer(A.reduce((b, x, i) => Math.abs(x[0] - a) < Math.abs(A[b][0] - a) ? i : b, 0)) }, onpointerleave: cacher, onfocus: () => montrer(k), onblur: cacher, onkeydown: e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); montrer(k + (e.key === 'ArrowLeft' ? -1 : 1)) } } }, svg, fil, pt)
    const axe = []; for (let a = Math.ceil(debut / 100) * 100; a <= dernier; a += 100) axe.push(h('span', { style: `left:${X(a)}%` }, String(a)))
    courbe.replaceChildren(h('div.grille', { 'aria-hidden': 'true' }, Array.from({ length: my / py + 1 }, (_, i) => h('span', { style: `bottom:${i * py / my * 100}%` }, nb(i * py)))), zone, h('div.axe', { 'aria-hidden': 'true' }, axe)); cacher()
    table.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ['Période', 'Naissances connues', f && f.nom, 'En vie à la fin'].filter(Boolean).map(x => h('th', { scope: 'col' }, x)))), h('tbody', {}, P.map(d => h('tr', {}, h('th', { scope: 'row' }, `${d} – ${Math.min(d + PAS - 1, dernier)}`), h('td', {}, nb(T.get(d) || 0)), f && h('td', {}, nb(N.get(d) || 0)), h('td', {}, nb(enVie(L, Math.min(d + PAS - 1, dernier)))))))))
  }
  dessiner()
  // nuage : la taille suit le nombre de personnes, l'ordre est alphabétique
  const gens = h('div.gens-metier', { 'aria-live': 'polite' }), nuage = h('div.nuage', {}), releves = h('p.note', {}), compte = h('span.note', { role: 'status' }), dit = h('span', {}), vide = h('p.note', {})
  let M = [], ouvert = null // métier dont on voit la liste
  const montrerGens = defiler => {
    const L = M.find(x => x[0] === ouvert)?.[1]; nuage.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(M[i][0] === ouvert))); if (!L) return gens.replaceChildren()
    gens.replaceChildren(h('h3', {}, `${ouvert[0].toUpperCase()}${ouvert.slice(1)} : ${pl(L.length, 'personne')}`), h('ul.liste', {}, [...L].sort((x, y) => (an(x.naissance) || 9999) - (an(y.naissance) || 9999)).map(p => h('li', {}, lienP(p.id, true), h('span.note', {}, ' ' + p.professions.join(', ')))))); if (defiler) gens.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const curseur = h('input', { type: 'range', min: '0', max: '30', step: '1', 'aria-label': 'Nombre minimal de personnes par métier', oninput: () => filtrer(+curseur.value) })
  const filtrer = min => {
    seuils[choix ? 'famille' : 'toutes'] = min; let n = 0; [...nuage.querySelectorAll('button')].forEach((b, i) => { b.hidden = M[i][1].length < min; n += !b.hidden; if (b.hidden && M[i][0] === ouvert) { ouvert = null; montrerGens() } })
    dit.textContent = min > 1 ? `Exercé par au moins ${min} personnes` : 'Tous les métiers'; curseur.setAttribute('aria-valuetext', dit.textContent); vide.hidden = n > 0; vide.textContent = M.length ? 'Aucun métier n’est aussi fréquent : déplacez le curseur vers la droite.' : 'Aucun métier relevé dans cette famille.'; compte.textContent = `${nb(n)} métier${n > 1 ? 's' : ''} sur ${nb(M.length)}`
  }
  function dessinerNuage() {
    M = [...metiers(choix ? tous.filter(p => fam.get(p.id) === choix) : tous)].sort((a, b) => a[0].localeCompare(b[0], 'fr')); const plus = Math.max(1, ...M.map(x => x[1].length)), avec = new Set(M.flatMap(x => x[1])).size
    releves.textContent = `Relevés sur ${pl(avec, 'fiche')}${choix ? ` (${G.find(x => x.g === choix).nom})` : ''}. Plus le mot est grand, plus le métier est fréquent. Choisissez-en un pour voir qui l’exerçait.`
    nuage.replaceChildren(...M.map(([m, L]) => h('button', { 'aria-pressed': 'false', title: pl(L.length, 'personne'), style: `font-size:${(1.05 + 3.1 * Math.sqrt((L.length - 1) / Math.max(1, plus - 1)) * Math.min(1, .35 + plus / 20)).toFixed(2)}rem`, onclick: () => { ouvert = ouvert === m ? null : m; montrerGens(true) } }, m)), vide)
    if (!M.some(x => x[0] === ouvert)) ouvert = null; montrerGens(); curseur.value = seuils[choix ? 'famille' : 'toutes']; filtrer(+curseur.value)
  }
  dessinerNuage()
  const seuil = h('div.seuil', {}, dit, h('span.reglette', {}, h('span', { 'aria-hidden': 'true' }, '30'), curseur, h('span', { 'aria-hidden': 'true' }, '0')), compte)
  const sans = tous.length - dates.length
  return h('main.chiffres', {}, h('h1', {}, page === 'metiers' ? 'Métiers' : 'Époques'), h('p.chapeau', {}, `L’arbre réunit ${pl(tous.length, 'personne')}, nées de ${Math.min(...dates.map(p => an(p.naissance)))} à ${dernier}.`),
    boutons,
    page === 'metiers' ? h('section', {}, releves, seuil, nuage, gens) : [h('section', {}, h('h2', {}, 'Naissances connues, par quart de siècle'), lu1, barres),
    h('section', {}, h('h2', {}, 'Personnes en vie à chaque époque'), lu2, courbe, h('p.note', {}, `Estimation. Sans date de décès, on compte 60 ans de vie pour les anciens ; les personnes nées il y a moins de 105 ans sont supposées en vie. ${pl(sans, 'personne')} sans année de naissance ne figure${sans > 1 ? 'nt' : ''} dans aucun des deux graphiques.`), h('details', {}, h('summary', {}, 'Voir les chiffres en tableau'), table))])
}
