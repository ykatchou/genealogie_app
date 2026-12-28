// Branches masquées sur la carte complète. Masquer une personne cache ses descendants, leurs conjoints sans parents connus,
// et la belle-famille qui ne tient plus que par eux. Une belle-famille de plus de GRANDE personnes reste visible : c'est une branche à part entière.
const GRANDE = 40
export function plieur(d) {
  const de = new Map(), nes = new Map(), range = (m, i, u) => (m.get(i) || m.set(i, []).get(i)).push(u)
  for (const u of d.graphe.unions) { for (const i of u.conjoints) range(de, i, u); for (const i of u.enfants) range(nes, i, u) }
  const unions = i => de.get(i) || [], parents = i => nes.get(i) || [], enfants = i => unions(i).flatMap(u => u.enfants), voisins = i => [...unions(i), ...parents(i)].flatMap(u => [...u.conjoints, ...u.enfants])
  function caches(plis) {
    const H = new Set(), pile = [...plis].flatMap(enfants); while (pile.length) { const i = pile.pop(); if (!H.has(i)) { H.add(i); pile.push(...enfants(i)) } }
    for (const i of H) for (const u of unions(i)) for (const c of u.conjoints) if (!H.has(c) && !plis.has(c) && !parents(c).length && unions(c).every(v => v.conjoints.some(x => H.has(x)))) H.add(c)
    const vus = new Set(); for (const i of [...H]) for (const v of voisins(i)) {
      if (H.has(v) || vus.has(v)) continue; const ile = new Set([v]); let garde = false
      for (const x of ile) { if (plis.has(x) || vus.has(x) || ile.size > GRANDE) { garde = true; break } for (const y of voisins(x)) if (!H.has(y)) ile.add(y) }
      if (garde) for (const x of ile) vus.add(x); else for (const x of ile) H.add(x)
    }
    return H
  }
  const seul = new Map(), cachesPar = i => seul.get(i) || seul.set(i, caches(new Set([i]))).get(i)
  return { caches, enfants, conjoints: i => unions(i).flatMap(u => u.conjoints).filter(c => c !== i), nombre: i => cachesPar(i).size, coupables: (plis, i) => [...plis].filter(f => cachesPar(f).has(i)) }
}
