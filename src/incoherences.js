// Contrôles de vraisemblance, partagés entre le site (page « À préciser ») et scripts/controler.mjs.
// Dans les textes, une personne est notée [[identifiant]] : à chacun de l'afficher à sa façon.
import { norm, dateCourte, annees, nomComplet } from './outils.js'
const grouper = (L, f) => { const m = new Map(); for (const x of L) { const k = f(x); (m.get(k) || m.set(k, []).get(k)).push(x) } return m }
export const personnesDe = t => [...new Set([...t.matchAll(/\[\[([a-z0-9-]+)\]\]/g)].map(m => m[1]))]

export function controler({ personnes: P, graphe: { unions: U } }) {
  const tous = Object.values(P), lien = p => `[[${p.id}]]`
  const an = d => d ? +d.slice(0, 4) : null, jours = d => Date.UTC(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5
  const sur = x => x?.date && !x.precision ? x.date : null // « vers », « avant » : trop vague pour conclure
  // écart minimal possible entre deux dates plus ou moins précises
  const apres = (a, b) => { const n = Math.min(a.length, b.length); return a.slice(0, n) > b.slice(0, n) }
  const R = { dates: [], ages: [], unions: [], fratries: [], doublons: [], iles: [] }

  for (const p of tous) {
    const n = sur(p.naissance), d = sur(p.deces)
    for (const [t, x] of [['naissance', n], ['décès', d]]) if (x?.length === 10 && new Date(jours(x) * 864e5).toISOString().slice(0, 10) !== x) R.dates.push(`${lien(p)} : ${t} le ${dateCourte(x)}, date qui n’existe pas`)
    if (n && d && apres(n, d)) R.dates.push(`${lien(p)} : décès (${dateCourte(d)}) avant la naissance (${dateCourte(n)})`)
    else if (n && d && an(d) - an(n) > 105) R.dates.push(`${lien(p)} : mort à ${an(d) - an(n)} ans`)
  }
  for (const u of U) {
    const m = sur(u.mariage), C = u.conjoints.map(i => P[i]), couple = C.map(lien).join(' et ')
    for (const c of C) {
      const n = sur(c.naissance), d = sur(c.deces)
      if (m && n && an(m) - an(n) < 14) R.unions.push(`${couple} : mariage en ${an(m)}, ${nomComplet(c)} aurait ${an(m) - an(n)} ans`)
      if (m && d && apres(m, d)) R.unions.push(`${couple} : mariage le ${dateCourte(m)}, après le décès de ${nomComplet(c)} (${dateCourte(d)})`)
      for (const e of u.enfants.map(i => P[i])) {
        const en = sur(e.naissance); if (!en) continue
        if (n && an(en) - an(n) < 15) R.ages.push(`${lien(e)} : ${nomComplet(c)} (${annees(c)}) aurait eu ${an(en) - an(n)} ans à sa naissance`)
        else if (n && an(en) - an(n) > (c.sexe === 'F' ? 50 : 75)) R.ages.push(`${lien(e)} : ${nomComplet(c)} (${annees(c)}) aurait eu ${an(en) - an(n)} ans à sa naissance`)
        if (d && an(en) - an(d) > (c.sexe === 'F' ? 0 : 1)) R.ages.push(`${lien(e)} : né(e) après le décès de ${nomComplet(c)} (${dateCourte(d)})`)
      }
    }
    const E = u.enfants.map(i => P[i]).filter(e => sur(e.naissance)?.length === 10).sort((a, b) => a.naissance.date.localeCompare(b.naissance.date))
    for (let i = 1; i < E.length; i++) { const k = jours(E[i].naissance.date) - jours(E[i - 1].naissance.date); if (k > 3 && k < 215) R.fratries.push(`${lien(E[i - 1])} et ${lien(E[i])} : ${dateCourte(E[i - 1].naissance.date)} et ${dateCourte(E[i].naissance.date)}, ${k} jours d’écart entre frères et sœurs`) }
  }

  // --- doublons possibles : même nom, dates compatibles, et un proche du même nom (ou la même date complète)
  const cle = p => norm(nomComplet(p)).replace(/ (de|du|la|le|des) /g, ' ').replace(/ll/g, 'l').replace(/nn/g, 'n').replace(/rr/g, 'r').replace(/tt/g, 't').replace(/y/g, 'i').replace(/ph/g, 'f')
  const compat = (a, b) => !a?.date || !b?.date || a.date.startsWith(b.date) || b.date.startsWith(a.date)
  const proche = (a, b) => !a?.date || !b?.date || Math.abs(an(a.date) - an(b.date)) <= 3
  const proches = p => ({ parents: U.filter(u => u.enfants.includes(p.id)).flatMap(u => u.conjoints), conjoints: U.filter(u => u.conjoints.includes(p.id)).flatMap(u => u.conjoints).filter(i => i !== p.id), enfants: U.filter(u => u.conjoints.includes(p.id)).flatMap(u => u.enfants) })
  const enfantsDe = grouper(U.flatMap(u => u.conjoints.flatMap(c => u.enfants.map(e => [c, e]))), x => x[0]), descend = (a, b, n = 4) => n > 0 && (enfantsDe.get(a.id) || []).some(([, e]) => e === b.id || descend({ id: e }, b, n - 1))
  const succede = (a, b) => a.deces?.date && b.naissance?.date && !apres(a.deces.date, b.naissance.date) // prénom d'un enfant mort redonné au suivant
  const distincts = (a, b) => descend(a, b) || descend(b, a) || succede(a, b) || succede(b, a)
  const G = grouper(tous.filter(p => p.prenom !== '?'), cle)
  for (const L of G.values()) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const [a, b] = [L[i], L[j]], A = proches(a), B = proches(b); if (distincts(a, b)) continue
    const partage = (k, f) => A[k].some(x => B[k].some(y => P[x].prenom !== '?' && f(x, y))), communs = Object.keys(A).filter(k => partage(k, (x, y) => x === y || cle(P[x]) === cle(P[y])))
    const memeDate = ['naissance', 'deces'].some(k => a[k]?.date?.length === 10 && a[k].date === b[k]?.date)
    if (partage('parents', (x, y) => x === y) && (!compat(a.naissance, b.naissance) || a.sources.some(x => b.sources.includes(x)))) continue // prénom redonné à un cadet
    // d'une génération à l'autre, père et fils homonymes ont des enfants du même nom : un seul point commun ne suffit pas, sauf le conjoint
    if (((communs.length > 1 || communs.includes('conjoints') || partage('parents', (x, y) => x === y) || partage('enfants', (x, y) => x === y)) && proche(a.naissance, b.naissance) && proche(a.deces, b.deces)) || memeDate) R.doublons.push([a, b, `${lien(a)} et ${lien(b)} : ${memeDate ? 'même date complète' : ''}${memeDate && communs.length ? ', ' : ''}${communs.length ? 'mêmes ' + communs.join(' et ') : ''}`])
  }

  // mêmes parents ou même conjoint, noms qui se recoupent et dates voisines (« Jean » et « Jean-Marie »)
  const mots = x => norm(x).split(' ').filter(w => w.length > 2), recoupe = (a, b) => { const [x, y] = [mots(a.prenom), mots(b.prenom)].sort((u, v) => u.length - v.length); return x.length && x.every(w => y.includes(w)) }, consonnes = p => norm(p.nom).replace(/[aeiouy ]/g, '').replace(/(.)\1+/g, '$1').slice(0, 4), dejaVus = new Set(R.doublons.map(([a, b]) => a.id + b.id))
  const parConjoint = tous.map(p => U.filter(u => u.conjoints.includes(p.id)).flatMap(u => u.conjoints).filter(i => i !== p.id))
  for (const [L, quoi] of [...U.map(u => [u.enfants, 'frères ou sœurs']), ...parConjoint.map(l => [l, 'mariés à la même personne'])]) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const [a, b] = [P[L[i]], P[L[j]]], fr = quoi[0] === 'f'; if (a === b || distincts(a, b) || dejaVus.has(a.id + b.id) || dejaVus.has(b.id + a.id)) continue
    const voisines = proche(a.naissance, b.naissance) && proche(a.deces, b.deces), datees = a.naissance?.date && b.naissance?.date
    if (voisines && (fr ? recoupe(a, b) && (!datees || an(a.naissance.date) === an(b.naissance.date) || cle(a) === cle(b)) : consonnes(a) === consonnes(b))) { dejaVus.add(a.id + b.id); R.doublons.push([a, b, `${lien(a)} et ${lien(b)} : ${quoi}, noms proches`]) }
  }

  // --- groupes sans lien avec le reste de l'arbre
  const vois = new Map(tous.map(p => [p.id, []])); for (const u of U) { const M = [...u.conjoints, ...u.enfants]; for (const i of M) vois.get(i).push(...M) }
  const vus = new Set(), groupes = []; for (const p of tous) { if (vus.has(p.id)) continue; const g = [], f = [p.id]; vus.add(p.id); while (f.length) { const i = f.pop(); g.push(i); for (const j of vois.get(i)) if (!vus.has(j)) { vus.add(j); f.push(j) } } groupes.push(g) }
  groupes.sort((a, b) => b.length - a.length); R.iles = groupes.slice(1).map(g => g.length === 1 ? lien(P[g[0]]) : `${g.length} personnes : ${g.slice(0, 4).map(i => lien(P[i])).join(', ')}${g.length > 4 ? '…' : ''}`)
  return { ...R, relies: groupes[0]?.length || 0 }
}
