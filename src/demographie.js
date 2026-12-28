// Deux pages, « Prénoms » et « Âges » : le nuage des prénoms, et l'âge au décès. Les mêmes filtres : période et familles.
import { h, norm, age, annee, nomComplet } from './outils.js'
import { frise, menuPeriodes, legendeFamilles, dansPeriode, cleFamille } from './filtres.js'
import { PICTOS, sexeDe } from './sexe.js'
const nb = n => n.toLocaleString('fr-FR'), pl = (n, s) => `${nb(n)} ${s}${n > 1 ? 's' : ''}`, an = x => +(annee(x) || 0)

// ---------- prénoms. « Jean-Baptiste » et « Jean Baptiste » comptent ensemble ; « ? », « X » ou une initiale ne comptent pas
export function prenoms(L) {
  const M = new Map(); for (const p of L) { const vus = new Set(); for (const t of [p.prenom, ...(p.prenoms || [])].flatMap(x => String(x || '').split(','))) { const nom = t.trim(), k = norm(nom); if (k.length < 2 || /^[xyz]+$/.test(k) || vus.has(k)) continue; vus.add(k); const m = M.get(k) || M.set(k, { ecrits: new Map(), gens: [] }).get(k); m.gens.push(p); m.ecrits.set(nom, (m.ecrits.get(nom) || 0) + 1) } }
  return [...M.values()].map(m => ({ nom: [...m.ecrits].sort((a, b) => b[1] - a[1])[0][0], gens: m.gens })).sort((a, b) => b.gens.length - a.gens.length || a.nom.localeCompare(b.nom, 'fr'))
}
// ---------- âge au décès, en années ; à un an près si une date est incomplète. Rien si une date manque ou n'est qu'une borne (« avant 1745 »)
export function ageAuDeces(p) {
  const n = p.naissance, d = p.deces; if (!n?.date || !d?.date || [n, d].some(x => /avant|apr[eè]s/i.test(x.precision || ''))) return null
  const v = age(n.date, d.date) ?? an(d) - an(n); return v < 0 || v > 120 ? null : v
}
export const mediane = L => { const T = [...L].sort((a, b) => a - b), m = T.length >> 1; return !T.length ? null : T.length % 2 ? T[m] : Math.round((T[m - 1] + T[m]) / 2) }

const etats = { prenoms: { de: '', a: '', familles: new Set(), n: 100 }, ages: { de: '', a: '', familles: new Set() } } // gardés quand on revient sur la page
export function pageDemographie(D, { familleDe, lienP }, page) {
  const C = etats[page], tous = Object.values(D.personnes), fam = new Map(tous.map(p => [p.id, cleFamille(familleDe(p.id))])), ages = new Map(page === 'ages' ? tous.map(p => [p.id, ageAuDeces(p)]) : []), base = page === 'ages' ? tous.filter(p => ages.get(p.id) !== null) : tous, date = p => an(page === 'ages' ? p.deces : p.naissance)
  const gens = h('div.gens-metier', { 'aria-live': 'polite' }), dit = h('p.lecture', { role: 'status' }); let ouvert = null
  const lister = (titre, L, note) => gens.replaceChildren(...L ? [h('h3', {}, `${titre} : ${pl(L.length, 'personne')}`), h('ul.liste', {}, [...L].sort((x, y) => (date(x) || 9999) - (date(y) || 9999)).map(p => h('li', {}, lienP(p.id, true), note && h('span.note', {}, ' ' + note(p)))))] : [])
  const maj = () => { P.placer(); effacer.style.visibility = C.de || C.a || C.familles.size ? '' : 'hidden'; montrer(base.filter(p => dansPeriode(C, date(p)) && (!C.familles.size || C.familles.has(fam.get(p.id))))) }
  let prevu = 0; const bientot = () => { prevu ||= requestAnimationFrame(() => { prevu = 0; maj() }) }, annees = base.map(date).filter(Boolean)
  const F = annees.length ? frise(annees, C, bientot, page === 'ages' ? 'Décédés' : 'Nés') : null, P = menuPeriodes(C, () => { F?.placer(); maj() }), legende = legendeFamilles(D.site, C.familles, maj)
  const effacer = h('button.discret', { onclick: () => { C.de = C.a = ''; C.familles.clear(); F?.placer(); legende.placer(); maj() } }, 'Effacer les filtres')
  const filtres = [h('div.filtres-carte', { role: 'group', 'aria-label': 'Filtres' }, P.el, h('div.zone-frise', {}, F?.el), effacer), legende.el]; let montrer, corps

  if (page === 'prenoms') {
    const nuage = h('div.nuage.prenoms', {}), curseur = h('input', { type: 'range', min: 20, max: 300, step: 10, value: C.n, 'aria-label': 'Nombre de prénoms montrés', oninput: () => { C.n = +curseur.value; maj() } }), combien = h('span', {})
    const teinte = L => { const S = L.map(p => sexeDe(p, D.personnes)?.sexe).filter(Boolean), f = S.filter(s => s === 'F').length / S.length; return !S.length || (f > .1 && f < .9) ? 'var(--mine)' : PICTOS[f > .5 ? 'F' : 'M'].couleur }
    montrer = L => {
      const T = prenoms(L), V = T.slice(0, C.n), plus = V[0]?.gens.length || 1; combien.textContent = T.length > V.length ? `Les ${nb(V.length)} plus portés` : 'Tous les prénoms'; curseur.setAttribute('aria-valuetext', combien.textContent)
      dit.textContent = T.length ? `${pl(T.length, 'prénom')} pour ${pl(L.length, 'personne')}. Le plus porté : ${T[0].nom}, ${nb(plus)} fois.` : 'Aucun prénom pour ces filtres.'
      const choisir = x => { ouvert = ouvert === x?.nom ? null : x?.nom; poser(); if (ouvert) gens.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, B = V.sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(x => [x, h('button', { title: pl(x.gens.length, 'personne'), style: `color:${teinte(x.gens)};font-size:${(1.05 + 3.1 * Math.sqrt((x.gens.length - 1) / Math.max(1, plus - 1)) * Math.min(1, .35 + plus / 20)).toFixed(2)}rem`, onclick: () => choisir(x) }, x.nom)])
      const poser = () => { const x = B.find(([x]) => x.nom === ouvert)?.[0]; for (const [y, b] of B) b.setAttribute('aria-pressed', String(y === x)); lister(x?.nom, x?.gens) }; nuage.replaceChildren(...B.map(b => b[1])); poser()
    }
    corps = [h('div.seuil', {}, combien, h('span.reglette.droite', {}, h('span', { 'aria-hidden': 'true' }, '20'), curseur, h('span', { 'aria-hidden': 'true' }, '300'))), dit, nuage, h('p.note', {}, 'Plus le prénom est grand, plus il est porté. En bleu les prénoms masculins, en rose les féminins, en gris ceux des deux. Choisissez-en un pour voir qui le porte. La période est celle de la naissance.'), gens]
  } else {
    const PAS = 5, barres = h('div.barres.ages', { role: 'group', 'aria-label': 'Nombre de décès par tranche de 5 ans' }), siecles = h('div', {}), decedes = tous.filter(p => p.deces).length
    montrer = L => {
      const T = new Map(); for (const p of L) { const t = Math.floor(ages.get(p.id) / PAS) * PAS; (T.get(t) || T.set(t, []).get(t)).push(p) }
      const A = L.map(p => ages.get(p.id)), fin = Math.max(95, ...T.keys()), max = Math.max(1, ...[...T.values()].map(x => x.length)), pas = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(k => max / k <= 5) || 1000, haut = Math.ceil(max / pas) * pas, tranche = t => `De ${t} à ${t + PAS - 1} ans`, dire = t => `${tranche(t)} : ${nb(T.get(t)?.length || 0)} sur ${nb(L.length)}`
      const doyen = L.reduce((x, p) => !x || ages.get(p.id) > ages.get(x.id) ? p : x, null), repos = L.length ? `Âge médian : ${mediane(A)} ans. Moyenne : ${Math.round(A.reduce((s, x) => s + x, 0) / A.length)} ans, sur ${pl(L.length, 'personne')}. Le plus âgé : ${nomComplet(doyen)}, ${ages.get(doyen.id)} ans.`.replace('Le plus âgé', sexeDe(doyen, D.personnes)?.sexe === 'F' ? 'La plus âgée' : 'Le plus âgé') : 'Personne pour ces filtres.'; dit.textContent = repos
      const B = []; for (let t = 0; t <= fin; t += PAS) { const n = T.get(t)?.length || 0, voir = () => dit.textContent = dire(t) + '.', cacher = () => dit.textContent = repos; B.push([t, h('button.barre-an', { 'aria-label': dire(t), disabled: !n, onclick: () => { ouvert = ouvert === t ? null : t; poser() }, onpointerenter: voir, onfocus: voir, onpointerleave: cacher, onblur: cacher }, h('i', { style: `height:${n / haut * 100}%` }), h('span', { 'aria-hidden': 'true' }, t % 10 ? '' : String(t)))]) }
      const poser = () => { if (!T.has(ouvert)) ouvert = null; for (const [t, b] of B) b.setAttribute('aria-pressed', String(t === ouvert)); lister(ouvert === null ? '' : tranche(ouvert), T.get(ouvert), p => `${ages.get(p.id)} ans`) }
      barres.replaceChildren(h('div.grille', { 'aria-hidden': 'true' }, Array.from({ length: haut / pas + 1 }, (_, i) => h('span', { style: `bottom:${i * pas / haut * 100}%` }, nb(i * pas)))), ...B.map(b => b[1])); poser()
      const S = new Map(); for (const p of L) { const s = Math.floor(an(p.deces) / 50) * 50; (S.get(s) || S.set(s, []).get(s)).push(ages.get(p.id)) }
      siecles.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ['Décès', 'Personnes', 'Âge médian', 'Avant 20 ans', '80 ans et plus'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, [...S].sort((a, b) => a[0] - b[0]).map(([s, V]) => h('tr', {}, h('th', { scope: 'row' }, `${s} – ${s + 49}`), h('td', {}, nb(V.length)), h('td', {}, `${mediane(V)} ans`), h('td', {}, nb(V.filter(x => x < 20).length)), h('td', {}, nb(V.filter(x => x >= 80).length)))))))
    }
    corps = [h('section', {}, h('h2', {}, 'Âge au décès, par tranche de 5 ans'), dit, barres, gens), h('section', {}, h('h2', {}, 'Selon l’époque du décès'), siecles), h('p.note', {}, `Calculé pour ${nb(base.length)} des ${nb(decedes)} personnes décédées : les deux dates doivent être connues. À un an près quand une date est incomplète. Les enfants morts jeunes manquent souvent dans les généalogies : l’âge réel était sans doute plus bas, surtout aux époques anciennes.`)]
  }
  maj(); return h('main.chiffres.demographie', {}, h('h1', {}, page === 'prenoms' ? 'Prénoms' : 'Âge au décès'), filtres, corps)
}
