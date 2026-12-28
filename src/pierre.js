// Pierres taillées : le repère de chaque famille, et l'arbre de l'accueil (une facette par personne)
export const GEMMES = { saphir: '#2b4c9b', emeraude: '#1e7a5c', grenat: '#8e2440', topaze: '#c18a2a', amethyste: '#6b4596', aigue: '#3b93a8', peridot: '#6f8f36', tourmaline: '#bb4c75', cristal: '#8b99ab' }
const NS = 'http://www.w3.org/2000/svg', el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e }
export const melanger = (h, t) => { const b = t > 0 ? [255, 255, 255] : [14, 20, 40]; return '#' + [1, 3, 5].map((k, i) => { const v = parseInt(h.slice(k, k + 2), 16); return Math.round(v + (b[i] - v) * Math.abs(t)).toString(16).padStart(2, '0') }).join('') }
const pt = (r, a) => [r * Math.sin(a), -r * Math.cos(a)], points = P => P.map(p => p.map(v => v.toFixed(1))).join(' ')
// un quadrilatère coupé en deux triangles, éclairés depuis le haut à gauche
function facette(g, c, r0, r1, a, b, k) {
  const m = (a + b) / 2, lum = Math.cos(m + .75) * .3, [A, B, C, E] = [pt(r0, a), pt(r0, b), pt(r1, b), pt(r1, a)]
  const f = (P, t) => { const col = melanger(c, Math.max(-.45, Math.min(.62, t))); el('polygon', { points: points(P), fill: col, stroke: col, 'stroke-width': .4 }, g) }
  if (k % 2) { f([A, B, C], lum + .2); f([A, C, E], lum - .03) } else { f([A, B, E], lum - .05); f([B, C, E], lum + .16) }
}
export function gemme(nom) {
  const c = GEMMES[nom] || GEMMES.cristal, s = el('svg', { viewBox: '-100 -100 200 200', class: 'gemme', 'aria-hidden': 'true' }), q = Math.PI / 4
  for (let i = 0; i < 8; i++) facette(s, c, 46, 98, (i - .5) * q, (i + .5) * q, i)
  el('polygon', { points: points([...Array(8)].map((_, i) => pt(46.5, (i - .5) * q))), fill: melanger(c, .42) }, s); return s
}
// Pierre de la page de connexion : éteinte, elle prend les couleurs des familles à mesure qu'on tape. Page publique : ni nom, ni forme de l'arbre.
export function pierreDuSeuil() {
  const svg = el('svg', { viewBox: '-500 -500 1000 1000', class: 'pierre-seuil', 'aria-hidden': 'true' }), couleurs = Object.values(GEMMES).slice(0, 8), vives = []
  const coin = (r, n, d) => points([...Array(n)].map((_, i) => pt(r, (i + d) * 2 * Math.PI / n))), Q = Math.PI / 8; el('polygon', { points: coin(494, 16, 0), fill: '#f7f9fa' }, svg)
  // une facette pâle est la même, presque transparente : les teintes restent claires
  const poser = (k, tailler) => { const v = el('g', { class: 'vive' }, svg); tailler(v, couleurs[k]); vives.push(v) }
  for (let k = 0; k < 8; k++) poser(k, (g, c) => { const a = (2 * k - 1) * Q, [A, B, C, M, E] = [pt(150, a), pt(150, a + 2 * Q), pt(268, a + 2 * Q), pt(268, a + Q), pt(268, a)], lum = Math.cos(a + Q + .75) * .3; [[A, M, E, .16], [A, B, M, lum > 0 ? .3 : .08], [B, C, M, -.05]].forEach(([x, y, z, t]) => { const f = melanger(c, lum + t); el('polygon', { points: points([x, y, z]), fill: f, stroke: f, 'stroke-width': .4 }, g) }) })
  for (const [r0, r1] of [[268, 386], [386, 494]]) for (let i = 0; i < 16; i++) poser(i >> 1, (g, c) => facette(g, c, r0, r1, (i - 1) * Q, i * Q, i))
  el('polygon', { points: coin(150, 8, .5), fill: '#f7f9fa' }, svg)
  const ordre = vives.map((_, i) => vives[i * 17 % vives.length]) // 17 et 40 premiers entre eux : les facettes s'allument un peu partout
  // part : de 0 (éteinte) à 1 (toutes les facettes)
  return { svg, eclairer: part => ordre.forEach((v, i) => v.classList.toggle('allumee', i < Math.round(part * ordre.length))) }
}
export const LONGUEUR = 12 // un mot de passe personnel assez long allume toute la pierre
// relie la pierre et le bouton « Afficher » aux champs de mot de passe ; fini() : la pierre entière, le temps de la voir
export function animer(P, champs, voir) {
  const suivi = champs.at(-1), maj = () => P.eclairer(Math.min(1, suivi.value.length / LONGUEUR)); suivi.addEventListener('input', maj); maj()
  voir.addEventListener('click', () => { const v = suivi.type === 'password'; for (const c of champs) c.type = v ? 'text' : 'password'; voir.textContent = v ? 'Masquer' : 'Afficher' })
  return { eteindre: () => P.eclairer(0), fini: () => { P.eclairer(1); return new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650)) } }
}
// montrer(id, idBranche) au survol, montrer() quand on quitte la pierre ; ouvrir(id) au clic
export function pierre(d, racine, montrer, ouvrir) {
  const svg = el('svg', { viewBox: '-500 -500 1000 1000', class: 'pierre', 'aria-hidden': 'true' }), couleurs = Object.values(GEMMES).slice(0, 8)
  const enfantsDe = new Map(); for (const u of d.graphe.unions) for (const c of u.conjoints) enfantsDe.set(c, [...(enfantsDe.get(c) || []), ...u.enfants])
  const noeud = (id, prof, parent, vus) => { const n = { id, prof, parent }; n.enfants = vus.includes(id) ? [] : [...new Set(enfantsDe.get(id) || [])].map(i => noeud(i, prof + 1, n, [...vus, id])); n.f = n.enfants.reduce((s, e) => s + e.f, 0) || 1; return n }
  const R = noeud(racine, 0, null, []), tous = []; (function plat(n) { tous.push(n); n.enfants.forEach(plat) })(R)
  const prof = Math.max(1, ...tous.map(n => n.prof)), pas = 400 / prof, rayon = k => 95 + (k - 1) * pas; let choisie
  const choisir = n => { choisie = n; svg.classList.toggle('survolee', !!n); tous.forEach(m => m.g?.classList.remove('vif')); if (!n) return montrer(); let b = n; for (let m = n; m.prof; m = m.parent) { m.g.classList.add('vif'); b = m } (function bas(m) { m.g.classList.add('vif'); m.enfants.forEach(bas) })(n); montrer(n.id, b.id) }
  const poser = (n, a, b, c) => {
    if (n.prof) {
      const g = n.g = el('g', {}, svg), nb = Math.max(1, Math.ceil((b - a) / (Math.PI / 12))), j = Math.min(.004, (b - a) / 12)
      for (let k = 0; k < nb; k++) facette(g, c, rayon(n.prof) + 1.5, rayon(n.prof + 1) - 1.5, k ? a + (b - a) * k / nb : a + j, k < nb - 1 ? a + (b - a) * (k + 1) / nb : b - j, k + tous.indexOf(n))
      g.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') choisir(n) })
      g.addEventListener('click', e => { if (e.pointerType === 'touch' && choisie !== n) choisir(n); else ouvrir(n.id) }) // au doigt : un premier appui montre, le second ouvre
    }
    let x = a; n.enfants.forEach((e, k) => { const y = x + (b - a) * e.f / n.f; poser(e, x, y, n.prof ? c : couleurs[k % 8]); x = y })
  }
  poser(R, 0, 2 * Math.PI); svg.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') choisir() })
  el('polygon', { points: points([...Array(16)].map((_, i) => pt(88, i * Math.PI / 8))), fill: '#f7f9fa' }, svg)
  const u = d.graphe.unions.find(u => u.conjoints[0] === racine || u.conjoints[1] === racine), noms = [racine, u?.conjoints.find(i => i !== racine)].filter(Boolean).map((i, k) => (k ? 'et ' : '') + d.personnes[i].prenom)
  noms.forEach((t, i) => { el('text', { x: 0, y: noms.length > 1 ? i * 34 - 2 : 10, 'text-anchor': 'middle' }, svg).textContent = t })
  return { svg, descendants: new Set(tous.map(n => n.id)).size - 1, conjoint: u?.conjoints.find(i => i !== racine) }
}
