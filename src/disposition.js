// Place toute la famille en un arbre de haut en bas : une ligne par génération, les conjoints côte à côte, les enfants sous leurs parents.
// Un « bloc » réunit une personne et ses conjoints. Les blocs reliés par la filiation forment presque un arbre : on le compose de proche
// en proche, chaque branche glissée contre la précédente ligne par ligne. Les rares liens en trop (cousins mariés…) sont tracés après coup.
const TOURS = 200, TRI = 100 // passes de resserrement, dont celles où l'ordre peut changer
export const PAS = 16, COUPLE = 18, LIGNE = 290

export function disposer(noeuds, couples, racine) {
  // ---------- blocs : une personne au plus de conjoints, le premier à gauche, les autres à droite
  const blocs = [], conjointsDe = n => n.unions.flatMap(U => U.C.filter(c => c !== n))
  for (const n of noeuds) n.unions = [], n.bloc = null
  for (const U of couples) for (const c of U.C) c.unions.push(U)
  for (const d of [...noeuds].sort((a, b) => conjointsDe(b).length - conjointsDe(a).length)) if (!d.bloc) {
    const B = { membres: [d], bas: [], haut: [] }; d.bloc = B; blocs.push(B)
    const etendre = (n, cote) => conjointsDe(n).forEach((c, i) => { if (c.bloc) return; c.bloc = B; const gauche = cote === undefined ? i === 0 : cote; gauche ? B.membres.unshift(c) : B.membres.push(c); etendre(c, gauche) })
    etendre(d); B.membres.forEach((n, i) => n.dansBloc = i * COUPLE); B.unions = [...new Set(B.membres.flatMap(n => n.unions))]
    for (const U of B.unions) U.dansBloc = U.C.length > 1 ? Math.max(...U.C.map(c => c.dansBloc)) - COUPLE / 2 : U.C[0].dansBloc + COUPLE / 2
    B.unions.sort((a, b) => a.dansBloc - b.dansBloc); const A = B.membres.map(n => n.an).filter(Boolean); B.an = A.length ? A.reduce((s, a) => s + a, 0) / A.length : 0
  }
  const aretes = []
  for (const B of blocs) for (const U of B.unions) for (const e of [...U.E].sort((a, b) => (a.an || 9999) - (b.an || 9999))) if (e.bloc !== B) { const l = { U, e, haut: B, bas: e.bloc }; aretes.push(l); B.bas.push(l); e.bloc.haut.push(l) }

  // ---------- lignes : d'après l'année, les enfants toujours sous leurs parents, puis au plus près d'eux
  const debut = Math.min(...blocs.filter(B => B.an).map(B => B.an)), ligneDe = an => Math.round((an - debut) / 30), ordre = [], attend = new Map(blocs.map(B => [B, B.haut.length])), file = blocs.filter(B => !B.haut.length)
  for (const B of file) { ordre.push(B); for (const l of B.bas) { attend.set(l.bas, attend.get(l.bas) - 1); if (!attend.get(l.bas)) file.push(l.bas) } }
  const rang = new Map(ordre.map((B, i) => [B, i])); for (const B of blocs) if (!rang.has(B)) { rang.set(B, ordre.length); ordre.push(B) } // boucle de remariages : ordre quelconque
  const sens = l => rang.get(l.haut) < rang.get(l.bas)
  for (const B of ordre) B.r = Math.max(B.an ? ligneDe(B.an) : 0, ...B.haut.filter(sens).map(l => l.haut.r + 1))
  for (let k = 0; k < 30; k++) for (const B of k % 2 ? ordre : [...ordre].reverse()) {
    const H = B.haut.filter(sens).map(l => l.haut.r + 1), E = B.bas.filter(sens).map(l => l.bas.r - 1), V = [...H, ...E, ...(B.an ? [ligneDe(B.an)] : [])].sort((a, b) => a - b); if (!V.length) continue
    B.r = Math.min(Math.max(V[V.length >> 1], 0, ...H), ...E)
  }

  // ---------- groupes sans lien entre eux, et dans chacun l'arbre des blocs, parcouru depuis la racine
  const groupes = [], parcourir = d => { const g = [d]; d.vu = true; for (const B of g) for (const l of [...B.bas, ...B.haut]) { const v = l.bas === B ? l.haut : l.bas; if (!v.vu) { v.vu = true; l.arbre = true; g.push(v) } } groupes.push(g) }
  if (racine?.bloc) parcourir(racine.bloc); for (const B of blocs) if (!B.vu) parcourir(B)
  const derniere = Math.max(...blocs.map(B => B.r)); for (const g of groupes) if (!g.some(B => B.an)) for (const B of g) B.r += derniere + 1 // aucune date : sous les autres

  // ---------- composition. Une composition : ce qui est posé, et l'étendue de chaque ligne
  const neuve = () => ({ L: [], min: new Map(), max: new Map() })
  const mettre = (C, x, r, n) => { C.L.push({ x, r, n }); C.min.set(r, Math.min(C.min.get(r) ?? Infinity, x)); C.max.set(r, Math.max(C.max.get(r) ?? -Infinity, x)) }
  const reunir = (C, S, dec) => { for (const o of S.L) { o.x += dec; C.L.push(o) } for (const [r, v] of S.min) C.min.set(r, Math.min(C.min.get(r) ?? Infinity, v + dec)); for (const [r, v] of S.max) C.max.set(r, Math.max(C.max.get(r) ?? -Infinity, v + dec)) }
  const ecart = (C, S, proche) => { let d = -Infinity; for (const [r, v] of S.min) if (C.max.has(r)) d = Math.max(d, C.max.get(r) - v + PAS + (r === proche ? 0 : 10)); return d }
  const ou = (C, n) => C.L.find(o => o.n === n).x
  function composer(B, venant, deja) {
    let C = neuve(), avant = -Infinity; const centres = []
    for (const U of B.unions) {
      const X = []
      for (const l of B.bas) if (l.U === U && l.arbre && (l !== venant || deja)) {
        const S = l === venant ? deja : composer(l.bas, l), a = ou(S, l.e); for (let r = B.r + 1; r < l.bas.r; r++) mettre(S, a, r) // le trait qui descend réserve sa place
        const dec = C.L.length ? Math.max(ecart(C, S, l.bas.r), avant + PAS - a) : 0; reunir(C, S, dec); avant = a + dec; X.push(avant)
      }
      if (X.length) centres.push((X[0] + X.at(-1)) / 2 - U.dansBloc)
    }
    // le bloc se met au milieu de ses enfants, ou dans la place libre la plus proche
    const large = (B.membres.length - 1) * COUPLE, G = PAS + 6, vise = centres.length ? centres.reduce((s, x) => s + x, 0) / centres.length : 0, pris = C.L.filter(o => o.r === B.r).map(o => o.x), libre = x => pris.every(p => p <= x - G || p >= x + large + G)
    const x0 = [vise, ...pris.flatMap(p => [p + G, p - large - G])].filter(libre).sort((a, b) => Math.abs(a - vise) - Math.abs(b - vise))[0]
    for (const n of B.membres) mettre(C, x0 + n.dansBloc, B.r, n)
    for (const l of B.haut) if (l.arbre && l !== venant) C = composer(l.haut, l, C) // les parents, avec leurs autres enfants autour
    return C
  }
  // Resserre un groupe : chaque bloc est attiré par ses parents et ses enfants, ligne après ligne, sans jamais toucher ses voisins.
  // D'abord en laissant les blocs changer de place dans leur ligne, puis dans l'ordre obtenu.
  function resserrer(g, C) {
    for (const o of C.L) if (o.n && !o.n.dansBloc) o.n.bloc.x = o.x
    const L = new Map(); for (const B of g) (L.get(B.r) || L.set(B.r, []).get(B.r)).push(B); const R = [...L.keys()].sort((a, b) => a - b), large = B => (B.membres.length - 1) * COUPLE
    const freres = (A, B) => A.haut.some(l => B.haut.some(m => m.U === l.U)), versParent = l => l.haut.x + l.U.dansBloc - l.e.dansBloc, moy = X => X.reduce((s, x) => s + x, 0) / X.length
    const versEnfants = B => B.unions.flatMap(U => { const X = B.bas.filter(l => l.U === U).map(l => l.bas.x + l.e.dansBloc); return X.length ? [(Math.min(...X) + Math.max(...X)) / 2 - U.dansBloc] : [] })
    const vers = (B, sens) => { const H = B.haut.map(versParent), E = versEnfants(B), X = sens > 0 && H.length ? H : sens < 0 && E.length ? E : [...H, ...E]; return X.length ? moy(X) : B.x }
    for (let k = 0; k < TOURS; k++) for (const r of k % 2 ? [...R].reverse() : R) {
      const row = L.get(r), sens = k > TOURS - 12 ? 0 : k % 2 ? -1 : 1; for (const B of row) B.but = vers(B, sens)
      if (k < TRI) row.sort((a, b) => a.but - b.but || a.x - b.x); else row.sort((a, b) => a.x - b.x)
      // places les plus proches des buts à écart minimal imposé : on fusionne les paquets qui se touchent
      let dec = 0; const P = []; row.forEach((B, i) => { if (i) dec += large(row[i - 1]) + PAS + (freres(row[i - 1], B) ? 0 : 10); B.dec = dec; let p = { s: B.but - dec, n: 1 }; while (P.length && P.at(-1).s / P.at(-1).n > p.s / p.n) { const q = P.pop(); p = { s: p.s + q.s, n: p.n + q.n } } P.push(p) })
      let i = 0; for (const p of P) for (let j = 0; j < p.n; j++, i++) row[i].x = p.s / p.n + row[i].dec
    }
    C.L = []; C.min.clear(); C.max.clear(); for (const B of g) for (const n of B.membres) mettre(C, B.x + n.dansBloc, B.r, n)
  }
  const total = neuve(); let xPart = null; const poses = groupes.map(g => ({ g, C: composer(g[0]) }))
  poses.slice(1).sort((a, b) => b.g.length - a.g.length).forEach((p, i) => { p.rang = i + 1 }); poses[0].rang = 0; poses.sort((a, b) => a.rang - b.rang)
  resserrer(groupes[0], poses[0].C)
  const bordDroit = Math.max(...poses[0].C.max.values()) + 200
  for (const { g, C, rang } of poses) {
    if (!rang) { reunir(total, C, 0); continue }
    const gauche = Math.min(...C.min.values()), e = ecart(total, C); reunir(total, C, Math.max(bordDroit - gauche, e + 60)); xPart ??= bordDroit; for (const B of g) for (const n of B.membres) n.aPart = true
  }
  for (const o of total.L) if (o.n) { o.n.x = o.x; o.n.y = o.r * LIGNE; o.n.r = o.r }
  for (const U of couples) { U.x = U.C[0].x - U.C[0].dansBloc + U.dansBloc; U.y = U.C[0].y; U.r = U.C[0].r }

  // ---------- barres des fratries : au-dessus des enfants, à des hauteurs différentes quand elles se croisent
  const parLigne = new Map()
  for (const U of couples) if (U.E.length) { const X = [U.x, ...U.E.map(e => e.x)], r = Math.max(U.r + 1, Math.min(...U.E.map(e => e.r))); U.barre = { a: Math.min(...X), b: Math.max(...X) }; (parLigne.get(r) || parLigne.set(r, []).get(r)).push(U) }
  for (const [r, L] of parLigne) {
    const etages = []; for (const U of L.sort((u, v) => (u.barre.b - u.barre.a) - (v.barre.b - v.barre.a))) { let i = etages.findIndex(E => E.every(b => b.b + 6 < U.barre.a || b.a - 6 > U.barre.b)); if (i < 0) i = etages.push([]) - 1; etages[i].push(U.barre); U.barre.i = i }
    const pas = Math.min(6, 90 / etages.length); for (const U of L) U.barre.y = r * LIGNE - 14 - U.barre.i * pas
  }
  const annees = new Map(); for (const n of noeuds) if (n.an) (annees.get(n.r) || annees.set(n.r, []).get(n.r)).push(n.an)
  return { xPart, lignes: [...annees].sort((a, b) => a[0] - b[0]).map(([r, A]) => ({ y: r * LIGNE, an: A.sort((a, b) => a - b)[A.length >> 1] })) }
}
// tracé d'un lien, en points x, y successifs
export const tracer = l => {
  const { a, b } = l; if (l.proche) return [a.x, a.y, b.x, b.y]
  if (l.enfant) return [a.x, a.y, a.x, a.barre.y, b.x, a.barre.y, b.x, b.y]
  return Math.abs(a.x - b.x) <= COUPLE ? [a.x, a.y, b.x, b.y] : [a.x, a.y, a.x, a.y - 9, b.x, a.y - 9, b.x, b.y] // conjoint plus loin : le trait passe au-dessus
}
