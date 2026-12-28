// Toute la famille sur une seule carte : un arbre de haut en bas, dessiné dans un canvas
import { nomComplet, annees } from './outils.js'
import { GEMMES } from './pierre.js'
import { disposer, tracer, LIGNE, COUPLE, PAS } from './disposition.js'
import { plieur } from './plis.js'
import { participantsDe } from './evenements.js'
import { sexeDe, PICTOS, PALE } from './sexe.js'

// Personnes et couples deviennent des points reliés, puis placés.
export function preparer(d, familleDe, plis = new Set()) {
  let noeuds = Object.values(d.personnes).map(p => ({ id: p.id, p, conjoints: [], x: 0, y: 0 })); const par = new Map(noeuds.map(n => [n.id, n])), P = plieur(d), masques = []; let couples = [], liens = []
  for (const u of d.graphe.unions) {
    const U = { couple: true, id: u.id, x: 0, y: 0 }, C = u.conjoints.map(i => par.get(i)), E = u.enfants.map(i => par.get(i)); if (C.length + E.length < 2) continue
    couples.push(U); for (const c of C) liens.push({ a: c, b: U }); for (const e of E) liens.push({ a: U, b: e, enfant: true }); U.C = C; U.E = E
  }
  let tous = [...noeuds, ...couples]; for (const n of tous) n.v = []
  for (const l of liens) { l.a.v.push(l.b); l.b.v.push(l.a) }
  // groupes : ceux que seul un parrainage ou un témoignage relie aux autres y sont rattachés par un pointillé
  const groupes = () => { const G = []; for (const n of tous) n.gr = null; for (const n of tous) if (!n.gr) { const g = [n]; n.gr = g; for (let i = 0; i < g.length; i++) for (const m of g[i].v) if (!m.gr) { m.gr = g; g.push(m) } G.push(g) } return G.sort((a, b) => b.length - a.length) }
  groupes(); const vus = new Set()
  for (const n of noeuds) for (const e of participantsDe(n.p)) { const m = par.get(e.personne); if (!m || m.gr === n.gr || vus.has(m.gr) && vus.has(n.gr)) continue; liens.push({ a: n, b: m, proche: true }); vus.add(m.gr).add(n.gr) }
  for (const l of liens) if (l.proche) { l.a.v.push(l.b); l.b.v.push(l.a) }
  // année de chacun, estimée d'après les proches quand elle manque
  for (const n of noeuds) n.an = +(n.p.naissance?.date?.slice(0, 4) || 0) || (n.p.deces?.date ? +n.p.deces.date.slice(0, 4) - 55 : 0)
  for (let k = 0; k < 40; k++) for (const U of couples) { const e = U.E.filter(x => x.an), c = U.C.filter(x => x.an), m = L => L.reduce((s, x) => s + x.an, 0) / L.length; U.an ||= c.length ? m(c) + 28 : e.length ? m(e) : 0; if (U.an) { for (const x of U.C) x.an ||= U.an - 28; for (const x of U.E) x.an ||= U.an } }
  const seuil = new Date().getFullYear() - 105 // au-delà, ou sans date de décès mais trop ancien : décédé ; sans aucune date : on ne sait pas
  for (const n of noeuds) n.vie = n.p.deces || (n.an && n.an < seuil) ? 'mort' : n.an ? 'vivant' : null
  for (const n of noeuds) { const f = familleDe(n.id); n.famille = f; n.sx = sexeDe(n.p, d.personnes); n.c = GEMMES[f?.gemme] || GEMMES.cristal }
  for (const u of couples) u.c = (u.E[0] || u.C[0]).c
  for (const n of noeuds) n.conjoints = [...new Set(n.v.filter(m => m.couple && m.C.includes(n)).flatMap(m => m.C).filter(m => m !== n).map(m => m.id))]
  // branches masquées : retirées après l'estimation des années, qui a besoin de tout le monde
  for (const n of noeuds) n.pliable = P.enfants(n.id).length > 0
  const H = P.caches(plis)
  if (H.size) {
    const vu = n => !H.has(n.id); masques.push(...noeuds.filter(n => !vu(n))); noeuds = noeuds.filter(vu)
    for (const U of couples) { U.C = U.C.filter(vu); U.E = U.E.filter(vu) } couples = couples.filter(U => U.C.length && U.C.length + U.E.length > 1)
    tous = [...noeuds, ...couples]; const reste = new Set(tous); liens = liens.filter(l => reste.has(l.a) && reste.has(l.b)); for (const n of tous) n.v = n.v.filter(m => reste.has(m))
    for (const n of noeuds) if (P.enfants(n.id).some(i => H.has(i)) && (plis.has(n.id) || !P.conjoints(n.id).some(c => plis.has(c) && !H.has(c)))) {
      if (plis.has(n.id)) n.caches = P.nombre(n.id); else { const D = new Set(P.enfants(n.id).filter(i => H.has(i))); for (const i of D) for (const e of P.enfants(i)) D.add(e); n.caches = D.size }
    }
  }
  const { xPart, lignes } = disposer(noeuds, couples, [par.get(d.site?.pierre)].find(n => n && !H.has(n.id)) || [...noeuds].sort((a, b) => b.gr.length - a.gr.length)[0])
  for (const l of liens) { l.pts = tracer(l); l.b0 = bornes(l) }
  return { noeuds, tous, liens, lignes, masques, plieur: P, xPart, yPart: xPart === null ? null : Math.min(...noeuds.filter(n => n.aPart).map(n => n.y)) - 60 }
}
export const boiteDe = (M, noeuds = M.noeuds.filter(n => !n.cache)) => { let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const n of noeuds) { a = Math.min(a, n.x); b = Math.min(b, n.y); c = Math.max(c, n.x); e = Math.max(e, n.y) } return [a - 60, b - 80, c - a + 120, e - b + LIGNE + 40] }
// Filtre : f(n) dit qui reste. Les autres pâlissent, pour garder la forme de l'arbre, ou disparaissent si « cacher » :
// les vides qu'ils laissent se referment et les autres reviennent au centre, sans changer l'ordre ni les lignes.
const VIDE = 40, bornes = l => { const X = l.pts.filter((_, i) => !(i % 2)), Y = l.pts.filter((_, i) => i % 2); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }
// Ramène vers le centre les personnes restantes, ligne par ligne et dans le même ordre : chacune près de ses parents, frères, sœurs et enfants, sans toucher ses voisins
function rapprocher(V, vu) {
  const lignes = new Map(); for (const n of [...V].sort((a, b) => a.x - b.x)) (lignes.get(n.y) || lignes.set(n.y, []).get(n.y)).push(n)
  const moy = L => L.reduce((s, n) => s + n.x, 0) / L.length, proches = new Map(V.map(n => [n, n.v.filter(m => m.couple).map(U => { const C = U.C.filter(vu), E = U.E.filter(vu); return U.E.includes(n) ? C.length ? C : E : E }).filter(L => L.length)]))
  const R = [...lignes.values()].map(L => { const P = []; for (const n of L) { const p = P.at(-1); if (p && p[0].bloc === n.bloc) p.push(n); else P.push([n]) } const freres = (p, q) => p.some(a => a.v.some(U => U.couple && U.E.includes(a) && q.some(b => U.E.includes(b)))); return P.map((p, i) => ({ p, large: (p.length - 1) * COUPLE, dec: i ? (P[i - 1].length - 1) * COUPLE + PAS + (freres(P[i - 1], p) ? 0 : 10) : 0 })) })
  const milieu = moy(V), TOURS = 90
  for (let k = 0; k < TOURS; k++) for (const L of k % 2 ? [...R].reverse() : R) {
    const serre = k < TOURS - 25 ? .9 : 1, P = []; let dec = 0
    for (const u of L) { dec += u.dec; u.pos = dec; let s = 0, c = 0; u.p.forEach((n, i) => { for (const M of proches.get(n)) { s += moy(M) - i * COUPLE; c++ } }); const but = milieu + ((c ? s / c : u.p[0].x) - milieu) * serre; let q = { s: but - dec, n: 1 }; while (P.length && P.at(-1).s / P.at(-1).n > q.s / q.n) { const r = P.pop(); q = { s: q.s + r.s, n: q.n + r.n } } P.push(q) }
    let i = 0; for (const q of P) for (let j = 0; j < q.n; j++, i++) L[i].p.forEach((n, m) => n.x = q.s / q.n + L[i].pos + m * COUPLE)
  }
}
export function filtrer(M, f, cacher) {
  cacher = !!(f && cacher); M.origine ||= { lignes: M.lignes, xPart: M.xPart, yPart: M.yPart }
  for (const n of [...M.noeuds, ...M.masques]) { n.hors = !!f && !f(n); n.cache = cacher && n.hors }
  for (const l of M.liens) { l.hors = [l.a, l.b].some(n => n.couple ? n.C.every(c => c.hors) : n.hors); l.cache = false }
  if (!cacher && !M.resserre) return
  M.resserre = cacher; for (const n of M.tous) { n.x0 ??= n.x; n.x = n.x0 } Object.assign(M, M.origine)
  if (cacher) {
    const vu = n => !n.cache, couples = M.tous.filter(n => n.couple), V = M.noeuds.filter(vu); for (const U of couples) { U.cv = U.C.filter(vu).length; U.ev = U.E.filter(vu).length }
    const X = [...V, ...couples.filter(U => U.cv)].map(n => n.x0).sort((a, b) => a - b), place = new Map(); let avant = X[0], x = 0
    for (const v of X) { x += Math.min(v - avant, VIDE); place.set(v, x); avant = v }
    for (const n of M.tous) if (place.has(n.x0)) n.x = place.get(n.x0)
    rapprocher(V, vu)
    // un parent resté seul porte le trait ; sans parents, la barre de la fratrie reste, au milieu des enfants
    for (const U of couples) { const C = U.C.filter(vu).map(c => c.x), E = U.E.filter(vu).map(e => e.x); if (C.length) U.x = C.length > 1 ? Math.max(...C) - COUPLE / 2 : C[0]; else if (E.length) U.x = (Math.min(...E) + Math.max(...E)) / 2 }
    for (const l of M.liens) l.cache = l.proche ? !vu(l.a) || !vu(l.b) : l.enfant ? !vu(l.b) || l.a.cv + l.a.ev < 2 : !vu(l.a) || l.b.cv + l.b.ev < 2
    const Y = new Set(V.map(n => n.y)); M.lignes = M.lignes.filter(l => Y.has(l.y)); M.xPart = M.yPart = null
  }
  for (const l of M.liens) { if (cacher) l.hors = false; l.pts = tracer(l); if (cacher && l.enfant && !l.a.cv) l.pts = l.pts.slice(2); l.b0 = bornes(l) }
}
// Flèches : haut, un parent ; bas, un enfant ; gauche et droite, la personne d'à côté sur la même ligne
export function voisinTout(noeuds, n, touche) {
  const U = n.v.filter(m => m.couple)
  if (touche === 'ArrowUp') return U.find(u => u.E.includes(n))?.C.find(c => !c.cache)
  if (touche === 'ArrowDown') { const E = U.filter(u => u.C.includes(n)).flatMap(u => u.E); return E.find(e => !e.hors) || E.find(e => !e.cache) }
  const s = touche === 'ArrowRight' ? 1 : -1; return noeuds.filter(m => !m.hors && m.y === n.y && (m.x - n.x) * s > 0).reduce((a, b) => !a || Math.abs(b.x - n.x) < Math.abs(a.x - n.x) ? b : a, undefined)
}

// Même interface que dessiner() : svg.zoom, recadrer, cadre, deplacer, centrer
export function dessinerTout(M, ouvrir, plier) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.className = 'arbre'; cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Carte de toute la famille. Les flèches passent d’une personne à l’autre.')
  const traces = { M: new Path2D(PICTOS.M.trace), F: new Path2D(PICTOS.F.trace) }
  let k = .1, ox = 0, oy = 0, choisi = null, survol = null, prevu = 0, anim = 0, W = 0, H = 0, touche = false, zones = [] // écran = monde × k + o
  const dessiner = () => {
    prevu = 0; zones = []; const r = devicePixelRatio || 1; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r) }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); const X = n => n.x * k + ox, Y = n => n.y * k + oy
    const actif = [survol, choisi].find(n => n && !n.cache), pres = actif && new Set([actif, ...actif.v, ...actif.v.flatMap(m => m.couple ? m.v : [])])
    // parrains, témoins… : en pointillé, seulement autour de la personne choisie. Une ligne par génération, avec l'année de naissance médiane
    g.lineWidth = 1; g.strokeStyle = '#e3e9ed'; g.beginPath(); for (const l of M.lignes) { const y = Math.round(l.y * k + oy) + .5; g.moveTo(0, y); g.lineTo(W, y) } g.stroke()
    const chemin = L => { g.beginPath(); for (const l of L) { const P = l.pts; g.moveTo(P[0] * k + ox, P[1] * k + oy); for (let i = 2; i < P.length; i += 2) g.lineTo(P[i] * k + ox, P[i + 1] * k + oy) } g.stroke() }
    const parC = new Map(); for (const l of M.liens) { if (l.cache || l.proche && l.a !== actif && l.b !== actif) continue; const [a, b, c, e] = l.b0; if (c * k + ox < 0 || a * k + ox > W || e * k + oy < 0 || b * k + oy > H) continue; const q = (l.hors ? '~' : '') + (l.proche ? '-' : l.enfant ? l.b.c : l.a.c); (parC.get(q) || parC.set(q, []).get(q)).push(l) }
    g.lineWidth = Math.max(.5, Math.min(1.6, k * 1.5)); for (const [q, L] of parC) { const hors = q[0] === '~', c = hors ? q.slice(1) : q; g.globalAlpha = hors ? .1 : c === '-' ? .5 : .55; g.strokeStyle = c === '-' ? '#53617a' : c; g.setLineDash(c === '-' ? [4, 4] : []); chemin(L) }
    g.setLineDash([]); g.globalAlpha = 1
    if (pres) { g.strokeStyle = '#d08a1a'; g.lineWidth = 2; chemin(M.liens.filter(l => !l.cache && pres.has(l.a) && pres.has(l.b))) }
    const R = Math.max(1.4, Math.min(6, 5 * k)), noms = []
    for (const n of M.noeuds) { if (n.cache) continue; const x = X(n), y = Y(n); if (x < -200 || x > W + 20 || y < -200 * Math.max(k, 1) || y > H + 20) continue; const pale = n.hors && !pres?.has(n); g.globalAlpha = pale ? .15 : 1; g.beginPath(); g.arc(x, y, n === actif ? R + 4 : R, 0, 7); g.fillStyle = n.p.deces && k > .6 ? '#f7f9fa' : n.c; g.fill(); if (n === actif || k > .6) { g.strokeStyle = n === actif ? '#d08a1a' : n.c; g.lineWidth = n === actif ? 4 : 1.6; g.stroke() } if (pres?.has(n) || n.caches || k > .72 && !n.hors) noms.push([n, x, y]) }
    g.globalAlpha = 1
    g.lineJoin = 'round'; g.strokeStyle = '#f7f9fa'; g.lineWidth = 3.5; const t = Math.max(12, Math.min(15, 12 * k))
    // les noms descendent sous chaque point, à la verticale. Ils ne se recouvrent pas : la personne choisie (à l'horizontale) et ses proches d'abord
    const pris = [], libre = (x, y, w, h) => { if (pris.some(p => x < p[0] + p[2] && x + w > p[0] && y < p[1] + p[3] && y + h > p[1])) return false; pris.push([x, y, w, h]); return true }
    noms.sort((a, b) => (b[0] === actif) - (a[0] === actif) || (pres ? pres.has(b[0]) - pres.has(a[0]) : 0) || !!b[0].caches - !!a[0].caches)
    for (const [n, x, y] of noms) {
      const gros = n === actif, T = gros ? t + 3 : t, e = t / 17, lp = n.sx ? 10 * e + 3 : 0, d = R + (gros ? 8 : 4), a = annees(n.p); g.font = `600 ${T}px Ysabeau, sans-serif`
      let nom = nomComplet(n.p), w = g.measureText(nom).width; const max = Math.max((LIGNE - 110) * k, 150) - d - lp - (a ? a.length * t * .46 + 4 : 0) - (n.caches ? 40 : 0)
      if (!gros && w > max) { while (nom.length > 3 && w > max) { nom = nom.slice(0, -1); w = g.measureText(nom + '…').width } nom += '…' }
      // pastille au bout du nom : « +12 » personnes masquées, ou « − » pour la personne choisie ou survolée
      const signe = n.caches ? '+' + n.caches : gros && n.pliable ? '−' : '', lb = signe && Math.max(16, 9 + signe.length * 7), fin = d + lp + w + (a ? (g.font = `500 ${t - 1}px Ysabeau, sans-serif`, g.measureText(a).width) + 6 : 0), long = fin + (signe ? lb + 5 : 0); if (gros) pris.push([x, y - T * .7, long, T * 1.4]); else if (!libre(x - t * .42, y, t * .84, long)) continue
      zones.push(gros ? [n, x, y - T * .7, long, T * 1.4] : [n, x - t * .42, y, t * .84, long]); if (signe) zones.push(gros ? [n, x + fin + 1, y - 10, lb + 6, 20, true] : [n, x - 9, y + fin + 1, 18, lb + 6, true])
      g.font = `600 ${T}px Ysabeau, sans-serif`; g.save(); g.translate(x, y); if (!gros) g.rotate(Math.PI / 2)
      if (gros) { g.fillStyle = '#f7f9fae6'; g.fillRect(d - 3, -T * .7, long - d + 6, T * 1.4) }
      if (n.sx) { g.save(); g.translate(d, -8 * e); g.scale(e, e); g.globalAlpha = n.sx.sur ? 1 : PALE; g.fillStyle = PICTOS[n.sx.sexe].couleur; g.fill(traces[n.sx.sexe]); g.restore() }
      g.strokeText(nom, d + lp, T * .33); g.fillStyle = gros ? '#1d2b4a' : foncer(n.c); g.fillText(nom, d + lp, T * .33)
      if (a) { g.font = `500 ${t - 1}px Ysabeau, sans-serif`; g.strokeText(a, d + lp + w + 4, T * .33); g.fillStyle = '#53617a'; g.fillText(a, d + lp + w + 4, T * .33) }
      if (signe) { g.beginPath(); g.roundRect(fin + 4, -7.5, lb, 15, 7.5); g.fillStyle = n.caches ? foncer(n.c) : '#f7f9fa'; g.fill(); g.save(); g.lineWidth = 1; g.strokeStyle = foncer(n.c); g.stroke(); g.restore(); g.font = '700 11px Ysabeau, sans-serif'; g.textAlign = 'center'; g.fillStyle = n.caches ? '#fff' : foncer(n.c); g.fillText(signe, fin + 4 + lb / 2, 4); g.textAlign = 'left' }
      g.restore()
    }
    // repères de temps, toujours visibles à gauche
    g.font = '500 13px Ysabeau, sans-serif'; let yLu = -99; for (const l of M.lignes) { const y = l.y * k + oy; if (y < 8 || y > H - 4 || y - yLu < 15) continue; yLu = y; g.lineWidth = 5; g.strokeText('vers ' + Math.round(l.an / 10) * 10, 10, y + 4); g.fillStyle = '#53617a'; g.fillText('vers ' + Math.round(l.an / 10) * 10, 10, y + 4) }
    if (M.yPart !== undefined && M.yPart !== null) { g.font = `500 ${Math.max(14, Math.min(26, 60 * k))}px Garamond, serif`; g.fillStyle = '#53617a'; g.fillText(M.masques.length ? 'Sans lien visible avec les autres' : 'Sans parenté connue avec les autres', M.xPart * k + ox, M.yPart * k + oy) }
  }
  const foncer = c => c === GEMMES.topaze ? '#8a5a0c' : c === GEMMES.cristal ? '#53617a' : c
  const maj = () => { prevu ||= requestAnimationFrame(dessiner) }, stop = () => cancelAnimationFrame(anim)
  const recadrer = () => { const V = M.noeuds.filter(n => !n.hors), [x, y, w, h] = boiteDe(M, V.length ? V : M.noeuds); k = Math.min((W - 70) / w, H / h, 1.5) || .1; ox = 35 + W / 2 - (x + w / 2) * k; oy = H / 2 - (y + h / 2) * k; maj() }
  const zoom = (f, x, y) => { const n = Math.max(.03, Math.min(6, k / f)); ox = x - (x - ox) * n / k; oy = y - (y - oy) * n / k; k = n; touche = true; maj() }
  cv.filtrer = (f, cacher) => { filtrer(M, f, cacher); survol = null; stop(); recadrer() }
  cv.zoom = f => { stop(); zoom(f, W / 2, H / 2) }; cv.recadrer = () => { stop(); touche = false; recadrer() }; cv.entier = () => !touche; cv.decaler = (c, x, y) => [c[0], c[1] - x * c[0], c[2] - y * c[0]]; cv.deplacer = (x, y) => { stop(); ox -= x; oy -= y; touche = true; maj() }
  cv.cadre = c => { if (c) { [k, ox, oy] = c; touche = true; maj() } return [k, ox, oy] }
  cv.centrer = (x, y) => { stop(); mesurer(); touche = true; const de = [k, ox + 0, oy + 0], k1 = Math.max(k, 1.3), cx = (W / 2 - ox) / k, cy = (H / 2 - oy) / k, t0 = performance.now(), D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320; const pas = t => { const q = D ? Math.min(1, Math.max(0, (t - t0) / D)) : 1, e = 1 - (1 - q) ** 3; k = de[0] * (k1 / de[0]) ** e; ox = W / 2 - (cx + (x - cx) * e) * k; oy = H / 2 - (cy + (y - cy) * e) * k; dessiner(); if (q < 1) anim = requestAnimationFrame(pas) }; if (D) anim = requestAnimationFrame(pas); else pas(t0) }
  const mesurer = () => { const r = cv.getBoundingClientRect(); W = r.width; H = r.height }
  new ResizeObserver(() => { const [w, h] = [W, H]; mesurer(); if (!w) touche ? dessiner() : recadrer(); else { ox += (W - w) / 2; oy += (H - h) / 2; dessiner() } }).observe(cv)
  const zone = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.x, y = e.clientY - r.y; return zones.findLast(z => (z[5] || !z[0].hors) && x >= z[1] && x <= z[1] + z[3] && y >= z[2] && y <= z[2] + z[4]) }
  const sousPointeur = e => { const z = zone(e); if (z) return z[0]; const r = cv.getBoundingClientRect(), x = (e.clientX - r.x - ox) / k, y = (e.clientY - r.y - oy) / k; let m = null, min = (12 / k) ** 2; for (const n of M.noeuds) { if (n.hors) continue; const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < min) { min = d; m = n } } return m }
  cv.addEventListener('wheel', e => { e.preventDefault(); stop(); const r = cv.getBoundingClientRect(); zoom(Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX - r.x, e.clientY - r.y) }, { passive: false })
  const doigts = new Map(); let bouge = 0
  cv.addEventListener('pointerdown', e => { stop(); cv.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 1) bouge = 0 })
  cv.addEventListener('pointermove', e => {
    const o = doigts.get(e.pointerId), nv = [e.clientX, e.clientY]
    if (!o) { const n = e.pointerType === 'mouse' ? sousPointeur(e) : null; if (n !== survol) { survol = n; cv.style.cursor = n ? 'pointer' : ''; maj() } return }
    if (doigts.size === 2) { const a = [...doigts].find(([i]) => i !== e.pointerId)[1], r = cv.getBoundingClientRect(), d1 = Math.hypot(nv[0] - a[0], nv[1] - a[1]); if (d1 > 5) zoom(Math.hypot(o[0] - a[0], o[1] - a[1]) / d1, (a[0] + nv[0]) / 2 - r.x, (a[1] + nv[1]) / 2 - r.y); bouge = 99 }
    else { ox += nv[0] - o[0]; oy += nv[1] - o[1]; bouge += Math.hypot(nv[0] - o[0], nv[1] - o[1]); touche = true; maj() }
    doigts.set(e.pointerId, nv)
  })
  const fin = e => doigts.delete(e.pointerId); cv.addEventListener('pointercancel', fin); cv.addEventListener('pointerup', e => { fin(e); if (bouge <= 6 && !doigts.size) { const z = zone(e); if (z?.[5] && plier) return plier(z[0]); const n = sousPointeur(e); if (n) ouvrir(n) } })
  cv.addEventListener('pointerleave', () => { if (survol) { survol = null; maj() } })
  // les nœuds d'un SVG savent se marquer et recevoir le focus : ceux du canvas font pareil
  for (const n of M.noeuds) n.g = { classList: { add() { choisi = n; survol = null; maj() }, remove() {} }, setAttribute() {}, parentNode: { append() {} }, focus: o => cv.focus(o) }
  document.fonts?.ready.then(maj)
  return { svg: cv, noeuds: M.noeuds, total: M.noeuds.length }
}
