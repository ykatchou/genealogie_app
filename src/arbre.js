// Arbres en SVG : cercle, lignes, ascendance
import { nomComplet, annees } from './outils.js'
import { melanger } from './pierre.js'
import { sexeDe, libelleSexe, PICTOS, PALE } from './sexe.js'
const NS = 'http://www.w3.org/2000/svg'
const s = (t, a, ...e) => { const x = document.createElementNS(NS, t); for (const k in a) x.setAttribute(k, a[k]); x.append(...e); return x }
const TEINTES = ['#2b4c9b', '#8e2440', '#1e7a5c', '#96620f', '#6b4596', '#1f7a8e', '#b03d68', '#5f7d24', '#b5502a', '#4a5f7d'], trait = c => c ? melanger(c, .5) : '#a9b6c3'
const court = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t

function construire(d, rac, vue) {
  const unionsDe = i => d.graphe.unions.filter(u => u.conjoints.includes(i))
  const noeud = (id, prof, chemin) => {
    const n = { id, prof, conjoints: [], enfants: [] }; if (chemin.includes(id)) return n
    const ch = [...chemin, id]
    if (vue === 'ascendance') { const u = d.graphe.unions.find(u => u.enfants.includes(id)); n.enfants = (u?.conjoints || []).map(i => noeud(i, prof + 1, ch)) }
    else for (const u of unionsDe(id)) { const c = u.conjoints.find(i => i !== id); if (c) n.conjoints.push(c); n.enfants.push(...u.enfants.map(e => noeud(e, prof + 1, ch))) }
    return n
  }
  return noeud(rac, 0, [])
}
const plat = n => [n, ...n.enfants.flatMap(plat)]

// plis : personnes dont la branche est masquée ; plier(n) : clic sur la pastille d'une branche ; ouvrir(n, i) : clic sur la personne i
// conjoints : une boîte par personne, celle du conjoint collée dessous (en ascendance, les deux parents sont déjà là) ; emplois : une ligne de plus
export function dessiner(d, racine, vue, ouvrir, plis = new Set(), plier, { conjoints = true, emplois = false } = {}) {
  const BOITES = conjoints && vue !== 'ascendance'
  const R = construire(d, racine, vue), complet = plat(R)
  // une couleur par grande branche : on sépare la plus grosse branche tant qu'elle réunit plus du quart de l'arbre
  const branches = [...R.enfants]; for (let k = 0; k < 60; k++) { const i = branches.reduce((m, b, j) => b.enfants.length && (m < 0 || plat(b).length > plat(branches[m]).length) ? j : m, -1); if (i < 0 || (branches.length > 4 && plat(branches[i]).length < complet.length / 4)) break; branches.splice(i, 1, ...branches[i].enfants) }
  branches.forEach((e, i) => plat(e).forEach(n => n.teinte = TEINTES[i % TEINTES.length]))
  for (const n of complet) for (const e of n.enfants) e.parent = n
  // branches masquées, après le choix des couleurs pour qu'elles ne changent pas
  for (const n of complet) { n.pliable = n !== R && n.enfants.length > 0; if (n.pliable && plis.has(n.id)) n.caches = plat(n).length - 1 }
  for (const n of complet) if (n.caches) n.enfants = []
  const tous = plat(R), profMax = Math.max(...tous.map(n => n.prof)), visibles = new Set(tous), masquees = new Map()
  for (const n of complet) if (!visibles.has(n)) { const par = []; for (let m = n.parent; m; m = m.parent) if (m.caches) par.push(m.id); for (const i of [n.id, ...n.conjoints]) if (!masquees.has(i)) masquees.set(i, par) }
  const liens = s('g', { class: 'liens' }), pts = s('g', {}), svg = s('svg', { class: 'arbre', role: 'group', 'aria-label': 'Arbre généalogique' })
  let boite
  const P = i => d.personnes[i]
  // Étiquette d'une personne, ou d'un couple. Formats : 0, nom et dates sur une ligne ; 1, dates dessous ; 2, prénom puis nom, dates dessous.
  const PICTO = 10, NOM = 6.7, DATE = 5.4, EMPLOI = 5.7, HAUTEURS = [16, 26, 37, 49], BORD = BOITES ? 5 : 0
  const etiqueter = (n, max, format) => {
    n.debut = n.prof ? 7 : 12; n.pl = n.caches ? 16 + 7 * String(n.caches).length + 8 : 0
    n.cases = [n.id, ...BOITES ? n.conjoints : []].map(i => {
      const p = P(i), dates = annees(p), nom = nomComplet(p), sx = sexeDe(p, d.personnes), debut = n.debut + (sx ? PICTO : 0), place = max - debut - n.pl - BORD, inline = format ? '' : dates, metier = emplois ? (p.professions || []).join(', ') : ''
      const noms = (format === 2 && p.nom ? [nom.slice(0, -p.nom.length).trim(), p.nom] : [nom]).filter(Boolean).map(t => court(t, Math.floor((place - (inline ? inline.length * DATE + 4 : 0)) / NOM)))
      const bas = [format && dates && { t: dates, classe: 'dates' }, metier && { t: court(metier, Math.floor(place / EMPLOI)), classe: 'emploi' }].filter(Boolean)
      return { i, p, sx, debut, noms, dates: inline, bas, haut: HAUTEURS[noms.length + bas.length - 1] + (BOITES ? 3 : 0), larg: debut + Math.max(...noms.map(t => t.length * NOM), noms.at(-1).length * NOM + (inline ? inline.length * DATE + 4 : 0), ...bas.map(b => b.t.length * EMPLOI)) }
    })
    n.haut = n.cases.reduce((s, c) => s + c.haut, 0) + BORD; n.larg = Math.max(...n.cases.map(c => c.larg)) + BORD + n.pl
  }
  // rayon ou abscisse de chaque génération : juste la place des noms de la précédente, plus une gouttière pour les traits
  const GOUT = 22, largeurs = min => { const L = Array(profMax + 1).fill(min); for (const n of tous) L[n.prof] = Math.max(L[n.prof], n.larg); return L }
  const colonnes = L => { const X = [0]; for (let i = 1; i <= profMax; i++) X[i] = X[i - 1] + L[i - 1] + GOUT; return X }
  // emboîte les branches : chacune se glisse contre la précédente, génération par génération, dès que la place est libre.
  // Pose n.pos (relatif à la racine) et rend l'étendue la plus large ; unite(prof) convertit une hauteur en position.
  const emboiter = unite => {
    const placer = n => {
      const e = n.haut / 2 * unite(n.prof), G = [], D = []
      n.enfants.forEach(f => {
        const c = placer(f); let dec = D.length ? -Infinity : 0; for (let i = 0; i < Math.min(D.length, c.G.length); i++) dec = Math.max(dec, D[i] - c.G[i] + (i ? 5 * unite(n.prof + 1 + i) : 0))
        f.dec = dec; c.G.forEach((g, i) => { if (i >= G.length) G[i] = g + dec; D[i] = c.D[i] + dec })
      })
      const m = n.enfants.length ? (n.enfants[0].dec + n.enfants.at(-1).dec) / 2 : 0; for (const f of n.enfants) f.dec -= m
      return { G: [-e, ...G.map(v => v - m)], D: [e, ...D.map(v => v - m)] }
    }
    const c = placer(R); R.pos = 0; for (const n of tous) for (const f of n.enfants) f.pos = n.pos + f.dec
    // la racine occupe le centre : seules les générations suivantes font le tour
    return { ...c, tour: Math.max(0, ...c.G.slice(1).map((g, i) => c.D[i + 1] - g)) }
  }
  const poser = (n, x, y, rot, retourne) => {
    const c = n.teinte || '#1d2b4a', dit = b => [nomComplet(b.p), annees(b.p), libelleSexe(b.sx)].filter(Boolean).join(' '), sens = retourne ? -1 : 1, r = n.prof ? 4 : 8
    const g = s('g', { class: 'noeud', transform: `translate(${x} ${y})`, tabindex: n.prof ? -1 : 0, role: 'button', 'aria-label': [...n.cases.map(dit), n.caches && `${n.caches} personnes masquées`].filter(Boolean).join(', avec ').replace(/, avec (\d+ personnes masquées)$/, ' $1') })
    const t = s('g', { transform: `rotate(${rot + (retourne ? 180 : 0)})`, 'text-anchor': retourne ? 'end' : 'start' }); g.append(t)
    t.append(s('rect', { class: 'zone', x: retourne ? -n.larg : -5, y: -n.haut / 2, width: n.larg + 5, height: n.haut }))
    let haut = (BORD - n.haut) / 2 // la marge sépare les frères et sœurs, pour que seules les boîtes d'un couple se touchent
    n.cases.forEach((b, k) => {
      const e = s('g', { class: 'case' }), milieu = haut + b.haut / 2, nb = b.noms.length + b.bas.length, y1 = milieu + 4 - (nb - 1) * 5.75, dx = sens * b.debut, couleur = k ? '#1d2b4a' : c, fin = n.larg - n.pl, avant = r + 4
      if (BOITES) e.append(s('rect', { x: retourne ? -fin : -avant, y: haut, width: fin + avant, height: b.haut, rx: 2, fill: k ? '#e9eef2' : '#fff', stroke: c, 'stroke-width': 1 }))
      e.append(s('circle', { class: k ? 'second' : 'premier', cy: BOITES ? milieu : 0, r: k ? 4 : r, fill: b.p.deces ? '#f7f9fa' : couleur, stroke: couleur, 'stroke-width': 2 }))
      b.noms.forEach((l, i) => e.append(s('text', { x: dx, y: y1 + i * 11.5, class: 'nom', fill: couleur }, l, ...b.dates && i === b.noms.length - 1 ? [s('tspan', { class: 'dates' }, ' ' + b.dates)] : [])))
      b.bas.forEach((l, i) => e.append(s('text', { x: dx, y: y1 + (b.noms.length + i) * 11.5, class: l.classe }, l.t)))
      // toujours contre le point : devant le nom, ou à sa suite quand le texte se lit vers le centre
      if (b.sx) e.append(s('path', { d: PICTOS[b.sx.sexe].trace, fill: PICTOS[b.sx.sexe].couleur, opacity: b.sx.sur ? 1 : PALE, transform: `translate(${retourne ? -b.debut + 2 : b.debut - PICTO} ${y1 - 10}) scale(.75)` }))
      e.append(s('title', {}, [nomComplet(b.p), libelleSexe(b.sx), annees(b.p), (b.p.professions || []).join(', '), !BOITES && n.conjoints.length && 'avec ' + n.conjoints.map(i => nomComplet(P(i))).join(', ')].filter(Boolean).join('\n')))
      if (k) e.addEventListener('click', x => { x.stopPropagation(); ouvrir(n, b.i) }); t.append(e); haut += b.haut
    })
    // pastille au bout du nom : « +12 » quand 12 personnes sont masquées, « − » au survol pour masquer la branche
    if (n.caches || (n.pliable && plier)) {
      const w = n.caches ? n.pl - 6 : 14, cx = (n.caches ? n.larg - n.pl / 2 : n.larg + 8) * (retourne ? -1 : 1), b = s('g', { class: n.caches ? 'pli ferme' : 'pli' })
      b.append(s('rect', { x: cx - w / 2, y: -7, width: w, height: 14, rx: 7, fill: n.caches ? c : '#f7f9fa', stroke: c }), s('text', { x: cx, y: 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: n.caches ? '#fff' : c }, n.caches ? '+' + n.caches : '−'), s('title', {}, n.caches ? `Afficher les ${n.caches} personnes masquées (Espace)` : 'Masquer cette branche (Espace)'))
      if (plier) b.addEventListener('click', e => { e.stopPropagation(); plier(n) }); t.append(b)
    }
    g.addEventListener('click', () => ouvrir(n, n.id)); Object.assign(n, { x, y, g }); pts.append(g)
  }
  if (vue === 'cercle' && tous.length > 1) {
    // chaque génération prend le format d'étiquette qui donne le plus petit cercle : peu de monde, noms sur deux lignes et rayon court ; foule, une seule ligne
    const etiquettes = [0, 1, 2].map(f => tous.map(n => { etiqueter(n, 175, f); const { cases, haut, larg } = n; return { cases, haut, larg } }))
    const poserFormats = F => { tous.forEach((n, i) => Object.assign(n, etiquettes[F[n.prof]][i])); return largeurs(95) }
    const essai = (F, max) => {
      const L = poserFormats(F), base = colonnes(L), fin = base[profMax] + L[profMax], rayons = plus => base.map((v, i) => i ? v + plus : 0), tient = plus => { const r = rayons(plus); return emboiter(i => i ? 1 / r[i] : 0).tour <= 2 * Math.PI }
      if (fin >= max || (max < Infinity && !tient(max - fin))) return Infinity
      let bas = 0, haut = max < Infinity ? max - fin : 200; if (tient(0)) haut = 0; else { while (!tient(haut)) haut *= 2; while (haut - bas > 5) { const m = (bas + haut) / 2; if (tient(m)) haut = m; else bas = m } }
      return fin + haut
    }
    let F = Array(profMax + 1).fill(1), mieux = essai(F, Infinity)
    for (let tourne = true, k = 0; tourne && k < 3; k++) { tourne = false; for (let i = 0; i <= profMax; i++) for (const f of [0, 1, 2]) if (f !== F[i]) { const G = F.map((v, j) => j === i ? f : v), b = essai(G, mieux - 4); if (b < mieux) { mieux = b; F = G; tourne = true } } }
    const L = poserFormats(F), base = colonnes(L), plus = mieux - base[profMax] - L[profMax], r = base.map((v, i) => i ? v + plus : 0), c = emboiter(i => i ? 1 / r[i] : 0)
    const k = c.tour ? 2 * Math.PI / c.tour : 1, xy = (ray, a) => [ray * Math.cos(a), ray * Math.sin(a)]
    for (const n of tous) n.a = n.pos * k - Math.PI / 2
    for (let i = 1; i <= profMax; i++) liens.append(s('circle', { r: r[i], class: 'anneau' }))
    for (const n of tous) for (const e of n.enfants) {
      const m = r[e.prof] - GOUT / 2, [u, v] = xy(r[e.prof], e.a), da = e.a - n.a
      const [x, y] = xy(r[n.prof] + n.larg, n.a), [x1, y1] = xy(m, n.a), [x2, y2] = xy(m, e.a)
      liens.append(s('path', { d: n.prof ? `M${x} ${y}L${x1} ${y1}A${m} ${m} 0 ${Math.abs(da) > Math.PI ? 1 : 0} ${da > 0 ? 1 : 0} ${x2} ${y2}L${u} ${v}` : `M0 0L${u} ${v}`, stroke: trait(e.teinte) }))
    }
    const X = [], Y = []
    for (const n of tous) { const [x, y] = xy(r[n.prof], n.a), g = n.prof && Math.cos(n.a) < -1e-9; poser(n, x, y, n.prof ? n.a * 180 / Math.PI : 0, g); const f = n.prof ? xy(r[n.prof] + n.larg, n.a) : [n.larg, 0]; X.push(x, f[0]); Y.push(y, f[1]) }
    const M = 30, x = Math.min(...X) - M, y = Math.min(...Y) - M; boite = [x, y, Math.max(...X) + M - x, Math.max(...Y) + M - y]
  } else {
    tous.forEach(n => etiqueter(n, 230, 0)); const L = largeurs(150), X = colonnes(L), c = emboiter(() => 1), haut = Math.min(...c.G)
    for (const n of tous) for (const e of n.enfants) { const x = X[n.prof] + n.larg, g = X[e.prof] - GOUT, m = g + GOUT / 2; liens.append(s('path', { d: `M${Math.min(x, g)} ${n.pos}H${g}C${m} ${n.pos} ${m} ${e.pos} ${X[e.prof]} ${e.pos}`, stroke: trait(e.teinte) })) }
    for (const n of tous) poser(n, X[n.prof], n.pos, 0, false)
    boite = [-30, haut - 24, Math.max(...tous.map(n => X[n.prof] + n.larg)) + 60, Math.max(...c.D) - haut + 48]
  }
  svg.append(liens, pts)
  zoomer(svg, boite)
  return { svg, boite, noeuds: tous, total: complet.length, masques: complet.length - tous.length, masquees, ids: [...new Set(complet.flatMap(n => [n.id, ...n.conjoints]))], generations: Math.max(...complet.map(n => n.prof)) + 1 }
}

// Personne voisine dans la direction d'une flèche. En lignes : parent, enfant, même génération. Sinon : la plus proche à l'écran, la famille directe d'abord.
export function voisin(noeuds, n, touche, vue) {
  const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[touche]
  if (vue !== 'cercle') {
    if (dx < 0) return n.parent
    const L = dx ? n.enfants : noeuds.filter(m => m.prof === n.prof && (m.y - n.y) * dy > 0)
    return L.reduce((a, b) => !a || Math.abs(b.y - n.y) < Math.abs(a.y - n.y) ? b : a, undefined)
  }
  let mieux, min = Infinity
  for (const m of noeuds) {
    const X = m.x - n.x, Y = m.y - n.y, long = X * dx + Y * dy, cote = Math.abs(X * dy) + Math.abs(Y * dx)
    if (m === n || long < 1 || cote > long * 1.2) continue
    const d = (long + cote * 2) * (m === n.parent || m.parent === n || (n.parent && m.parent === n.parent) ? .5 : 1)
    if (d < min) { min = d; mieux = m }
  }
  return mieux
}

function zoomer(svg, boite) {
  let v = [...boite]; const maj = () => svg.setAttribute('viewBox', v.join(' ')); maj()
  const pt = (x, y) => { const m = svg.getScreenCTM(); return m ? [(x - m.e) / m.a, (y - m.f) / m.d] : [v[0] + v[2] / 2, v[1] + v[3] / 2] }
  const zoom = (f, x, y) => { const w = v[2] * f; if (w < 150 || w > boite[2] * 3) return; const [px, py] = pt(x, y); v = [px - (px - v[0]) * f, py - (py - v[1]) * f, w, v[3] * f]; maj() }
  svg.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY) }, { passive: false })
  const doigts = new Map(); let bouge = 0
  svg.addEventListener('pointerdown', e => { doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 1) bouge = 0 })
  svg.addEventListener('pointermove', e => {
    const o = doigts.get(e.pointerId); if (!o) return; const nv = [e.clientX, e.clientY]
    if (doigts.size === 2) { const a = [...doigts.entries()].find(([k]) => k !== e.pointerId)[1]; const d0 = Math.hypot(o[0] - a[0], o[1] - a[1]), d1 = Math.hypot(nv[0] - a[0], nv[1] - a[1]); if (d1 > 5) zoom(d0 / d1, (a[0] + nv[0]) / 2, (a[1] + nv[1]) / 2); bouge = 99 }
    else { const m = svg.getScreenCTM(); v[0] -= (nv[0] - o[0]) / m.a; v[1] -= (nv[1] - o[1]) / m.d; bouge += Math.hypot(nv[0] - o[0], nv[1] - o[1]); if (bouge > 6 && !svg.hasPointerCapture(e.pointerId)) svg.setPointerCapture(e.pointerId); maj() }
    doigts.set(e.pointerId, nv)
  })
  const fin = e => doigts.delete(e.pointerId); svg.addEventListener('pointerup', fin); svg.addEventListener('pointercancel', fin); svg.addEventListener('pointerleave', e => { if (!svg.hasPointerCapture(e.pointerId)) fin(e) })
  svg.addEventListener('click', e => { if (bouge > 6) e.stopPropagation() }, true)
  svg.zoom = f => { const r = svg.getBoundingClientRect(); zoom(f, r.x + r.width / 2, r.y + r.height / 2) }; svg.recadrer = () => { stop(); v = [...boite]; maj() }
  svg.entier = () => v.every((x, i) => x === boite[i]); svg.decaler = (c, x, y) => [c[0] + x, c[1] + y, c[2], c[3]]
  svg.cadre = c => { if (c) { stop(); v = [...c]; maj() } return [...v] }
  svg.deplacer = (x, y) => { stop(); const m = svg.getScreenCTM(); v[0] += x / m.a; v[1] += y / m.d; maj() }
  // amène un point au centre, en grossissant si les noms sont trop petits pour être lus
  let anim = 0; const stop = () => cancelAnimationFrame(anim); for (const t of ['wheel', 'pointerdown']) svg.addEventListener(t, stop, { passive: true })
  svg.centrer = (x, y) => {
    stop(); const m = svg.getScreenCTM(); if (!m) return
    const f = Math.min(1, m.a / 1.15), de = [...v], w = v[2] * f, ht = v[3] * f, a = [x - w / 2, y - ht / 2, w, ht], t0 = performance.now(), duree = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260
    const pas = t => { const k = duree ? Math.min(1, Math.max(0, (t - t0) / duree)) : 1, e = 1 - (1 - k) ** 3; v = de.map((d, i) => d + (a[i] - d) * e); maj(); if (k < 1) anim = requestAnimationFrame(pas) }
    if (duree) anim = requestAnimationFrame(pas); else pas(t0)
  }
}
