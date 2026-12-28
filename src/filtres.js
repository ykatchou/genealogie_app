// Filtres communs à la carte de toute la famille et à la carte géographique : période, familles
import { h } from './outils.js'
import { gemme } from './pierre.js'
export const PERIODES = [['Toutes les périodes', '', ''], ['Avant 1700', '', 1699], ['XVIIIe siècle', 1700, 1799], ['XIXe siècle', 1800, 1899], ['1900 à 1949', 1900, 1949], ['1950 à 1999', 1950, 1999], ['Depuis 2000', 2000, '']]
// Frise : effectif par décennie, deux curseurs, et la période choisie qu'on fait glisser. Un curseur au bout ne filtre rien de son côté.
export function frise(annees, C, changer, phrase = 'Nés') {
  const A = annees.filter(Boolean), min = Math.floor(Math.min(...A) / 10) * 10, max = Math.max(new Date().getFullYear(), ...A), pc = v => (v - min) / (max - min) * 100
  const T = new Map(); for (const a of A) { const d = Math.floor(a / 10) * 10; T.set(d, (T.get(d) || 0) + 1) } const haut = Math.max(...T.values())
  const barres = [...T].map(([d, n]) => [d, h('i', { style: `left:${pc(d)}%;width:${Math.min(pc(d + 10), 100) - pc(d)}%;height:${Math.max(6, Math.sqrt(n / haut) * 100)}%`, title: `${d} à ${d + 9} : ${n}` })])
  const curseur = (k, t) => h('input', { type: 'range', min, max, step: 1, 'aria-label': t, oninput: () => { const v = +de.value, w = +a.value; if (v > w) (k === 'de' ? de : a).value = k === 'de' ? w : v; lire(); changer() } })
  const de = curseur('de', 'Début de la période'), a = curseur('a', 'Fin de la période'), choix = h('div.choix', { title: 'Faire glisser la période' }), dit = h('output', {})
  const lire = () => { C.de = +de.value > min ? +de.value : ''; C.a = +a.value < max ? +a.value : ''; montrer() }
  const montrer = () => {
    const v = +de.value, w = +a.value; choix.style.left = pc(v) + '%'; choix.style.width = pc(w) - pc(v) + '%'; de.style.zIndex = v > (min + max) / 2 ? 2 : 1; a.style.zIndex = 1; for (const [d, b] of barres) b.classList.toggle('dedans', d + 9 >= v && d <= w)
    dit.textContent = C.de && C.a ? `${phrase} de ${C.de} à ${C.a}` : C.de ? `${phrase} depuis ${C.de}` : C.a ? `${phrase} jusqu’en ${C.a}` : 'Toutes les dates'; for (const x of [de, a]) x.setAttribute('aria-valuetext', x.value)
  }
  const placer = () => { de.value = C.de || min; a.value = C.a || max; montrer() }
  let prise = null; choix.addEventListener('pointerdown', e => { choix.setPointerCapture(e.pointerId); prise = [e.clientX, +de.value, +a.value]; e.preventDefault() })
  choix.addEventListener('pointermove', e => { if (!prise) return; const [x, v, w] = prise, d = Math.max(min - v, Math.min(max - w, Math.round((e.clientX - x) / choix.parentNode.clientWidth * (max - min)))); de.value = v + d; a.value = w + d; lire(); changer() })
  for (const t of ['pointerup', 'pointercancel']) choix.addEventListener(t, () => prise = null)
  const siecles = []; for (let s = Math.ceil(min / 100) * 100; s <= max; s += 100) siecles.push(h('span', { style: `left:${pc(s)}%` }, s))
  placer(); return { el: h('div.frise', { role: 'group', 'aria-label': 'Période' }, dit, h('div.piste', {}, h('div.histo', { 'aria-hidden': 'true' }, barres.map(b => b[1])), choix, de, a, h('div.siecles', { 'aria-hidden': 'true' }, siecles))), placer }
}
// Menu des périodes toutes faites
export function menuPeriodes(C, changer) {
  const el = h('select', { 'aria-label': 'Période', onchange: () => { const p = PERIODES[el.value]; if (!p) return; [, C.de, C.a] = p; changer() } }, PERIODES.map(([t], i) => h('option', { value: i }, t)), h('option', { value: 'x', hidden: true }, 'Autre période'))
  return { el, placer: () => { const i = PERIODES.findIndex(p => p[1] === C.de && p[2] === C.a); el.value = i < 0 ? 'x' : i } }
}
export const dansPeriode = (C, an) => !C.de && !C.a || !!an && an >= (C.de || 0) && an <= (C.a || 9999)
// Légende des familles : un clic choisit une famille, un autre clic la retire ; plusieurs à la fois, ou aucune pour toutes
export const cleFamille = f => f?.gemme || 'autres'
export function legendeFamilles(site, choisies, changer) {
  const F = site.familles || {}, L = [...new Set(Object.values(F))].map(g => [g, Object.keys(F).filter(n => F[n] === g).join(', ')]); L.push(['autres', 'Autres familles'])
  const boutons = L.map(([g, nom]) => [g, h('button', { type: 'button', title: `Ne montrer que : ${nom}`, onclick: () => { choisies.delete(g) || choisies.add(g); placer(); changer() } }, gemme(g), nom)])
  const placer = () => { for (const [g, b] of boutons) { b.setAttribute('aria-pressed', String(choisies.has(g))); b.classList.toggle('eteint', choisies.size > 0 && !choisies.has(g)) } }
  placer(); return { el: h('div.legende', { role: 'group', 'aria-label': 'Filtrer par famille' }, boutons.map(b => b[1])), placer }
}
