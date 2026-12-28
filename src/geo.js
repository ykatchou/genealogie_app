// Carte géographique : où la famille est née, s'est mariée, a vécu. La couleur est celle de la famille, son intensité le nombre de personnes.
import { h, annee, nomComplet, vivant, dateCourte } from './outils.js'
import { frise, menuPeriodes, legendeFamilles, dansPeriode, cleFamille } from './filtres.js'
const GENRES = { adresse: 'Adresse', residence: 'Domicile', naissance: 'Naissance', bapteme: 'Baptême', mariage: 'Mariage', deces: 'Décès', sepulture: 'Sépulture' }
const VUES = { tout: ['Tous les lieux', Object.keys(GENRES), 'Lieux'], naissance: ['Lieux de naissance', ['naissance', 'bapteme'], 'Nés'], adresse: ['Adresses actuelles', ['adresse'], 'Nés'], mariage: ['Mariages', ['mariage'], 'Mariés'], deces: ['Lieux de décès', ['deces', 'sepulture'], 'Décédés'] }
const nb = n => n.toLocaleString('fr-FR'), pl = (n, t) => `${nb(n)} ${t}${n > 1 ? 's' : ''}`, an = x => +(annee(x) || 0)

// ---------- données
// Année de naissance, estimée d'après les conjoints, les parents et les enfants quand elle manque
export function anneesDe(d) {
  const A = new Map(Object.values(d.personnes).map(p => [p.id, an(p.naissance) || an(p.bapteme) || (an(p.deces) ? an(p.deces) - 55 : 0)])), moy = L => { const V = L.map(i => A.get(i)).filter(Boolean); return V.length ? V.reduce((s, x) => s + x, 0) / V.length : 0 }
  for (let k = 0; k < 40; k++) { let change = false; for (const u of d.graphe.unions) { const c = moy(u.conjoints), a = an(u.mariage) || (c ? c + 28 : moy(u.enfants)); if (!a) continue; for (const [L, v] of [[u.conjoints, a - 28], [u.enfants, a]]) for (const i of L) if (!A.get(i)) { A.set(i, Math.round(v)); change = true } } if (!change) break }
  return A
}
// Un point par personne et par lieu situé. an : année de l'évènement, ou de la naissance de la personne à défaut
export function lieuxDe(d) {
  const A = anneesDe(d), L = [], mettre = (p, genre, x, texte = x?.lieu) => { if (x?.gps) L.push({ p, genre, texte, gps: x.gps, date: x.date, an: an(x) || A.get(p.id) || 0 }) }
  for (const p of Object.values(d.personnes)) {
    mettre(p, 'naissance', p.naissance); if (!p.naissance?.gps) mettre(p, 'bapteme', p.bapteme); mettre(p, 'deces', p.deces); if (!p.deces?.gps) mettre(p, 'sepulture', p.sepulture)
    for (const r of p.residences || []) mettre(p, 'residence', r)
    if (vivant(p)) for (const a of p.contact?.adresses || []) mettre(p, 'adresse', a, a.valeur)
  }
  for (const u of d.graphe.unions) if (u.mariage?.gps) for (const i of u.conjoints) mettre(d.personnes[i], 'mariage', u.mariage)
  return L
}
// Ville de chaque point : même nom et moins de 30 km, pour ne pas mêler des homonymes. Elle est placée au centre de la commune s'il est connu, sinon au milieu de ses points ; un pays reste à part.
export function villesDe(L) {
  const V = new Map(), R = new Map(), loin = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111 > 30, moy = (T, k) => T.reduce((s, g) => s + g[k], 0) / T.length
  for (const x of L) { const nom = `${x.gps.precision === 'pays' ? 'pays' : 'ville'} ${x.gps.ville || x.texte}`, G = V.get(nom) || V.set(nom, []).get(nom); let v = G.find(v => !loin(v.gps[0], x.gps)); if (!v) G.push(v = { cle: `${nom} ${G.length}`, gps: [] }); v.gps.push(x.gps); R.set(x, v) }
  for (const v of new Set(R.values())) { const c = v.gps.find(g => g.precision === 'commune'); v.lat = c ? c.lat : moy(v.gps, 'lat'); v.lon = c ? c.lon : moy(v.gps, 'lon') }
  return R
}
export const aUnLieu = (d, id) => { const p = d.personnes[id]; return !![p.naissance, p.bapteme, p.deces, p.sepulture, ...(p.residences || []), ...(vivant(p) ? p.contact?.adresses || [] : []), ...d.graphe.unions.filter(u => u.conjoints.includes(id)).map(u => u.mariage)].some(x => x?.gps) }

// ---------- carte. Mercator, en unités « monde » (0 à 1), autour du centre de la France pour garder la précision à fort grossissement
const X0 = .507, Y0 = .3515, projeter = (lat, lon) => { const r = Math.max(-85, Math.min(85, lat)) * Math.PI / 180; return [(lon + 180) / 360 - X0, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 - Y0] }
const FRANCE = [[51.2, -5], [42.2, 8.4]], KMAX = 2e6, KMIN = 500, RAYON = 44, GRILLE = 4
// Fond de carte en SVG, sous les points. Il est demandé dès l'ouverture du site : la carte s'affiche même si le serveur s'arrête ensuite.
const U = 1e6, NS = 'http://www.w3.org/2000/svg', demander = n => import(n ? './fondcarte.js?' + n : './fondcarte.js'); let essais = 0, demande = globalThis.window ? demander(0) : Promise.reject(); demande.catch(() => {})
const svg = (nom, attrs, ...enfants) => { const e = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...enfants); return e }
let fond = null
async function chargerFond() {
  if (fond) return fond; const F = await demande.catch(() => demande = demander(++essais)), n = v => Math.round(v * U * 10) / 10
  const trace = (A, fin) => A.map(a => { let ax = 0, ay = 0; return F.decoder(a).map(([lon, lat], i) => { const [x, y] = projeter(lat, lon).map(n), s = `${i ? 'l' : 'M'}${+(x - ax).toFixed(1)} ${+(y - ay).toFixed(1)}`; ax = x; ay = y; return s }).join('') + fin }).join('')
  const eaux = [[0, 5], [6, 8], [9, 99]].map(([a, b], i) => svg('path', { class: 'fleuve rang' + i, d: trace(F.FLEUVES.filter(f => f.r >= a && f.r <= b).flatMap(f => f.p), '') }))
  const pays = trace(F.PAYS.flatMap(o => o.p), 'z')
  return fond = { formes: [svg('path', { class: 'terre', d: pays }), svg('path', { class: 'departement', d: trace(F.DEPARTEMENTS.flatMap(o => o.p), 'z') }), ...eaux, svg('path', { class: 'lac', d: trace(F.LACS, 'z') }), svg('path', { class: 'frontiere', d: pays })], villes: F.VILLES.map(([nom, lat, lon, rang]) => ({ nom, rang, xy: projeter(lat, lon) })).sort((a, b) => a.rang - b.rang) }
}
const rvb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))

function carte(couleurs, choisir) {
  const monde = svg('g', {}), dessin = svg('svg', { 'aria-hidden': 'true' }, monde), cv = h('canvas', { tabIndex: 0, role: 'img', 'aria-label': 'Carte des lieux de la famille. La liste des lieux, à côté, donne les mêmes informations.' }), g = cv.getContext('2d'), tache = document.createElement('canvas'), gt = tache.getContext('2d')
  const cadreCarte = h('div.fond-carte', {}, dessin, cv)
  let k = 4000, ox = 0, oy = 0, W = 0, H = 0, prevu = 0, anim = 0, lieux = [], choisi = null, survol = null, pris = [], attend = null
  const maj = () => { prevu ||= requestAnimationFrame(dessiner) }, stop = () => cancelAnimationFrame(anim), X = l => l.x * k + ox, Y = l => l.y * k + oy
  // densité par famille sur une grille grossière ; chaque case prend la couleur des familles qui y dominent
  function chaleur() {
    const w = Math.ceil(W / GRILLE), ht = Math.ceil(H / GRILLE), r = RAYON / GRILLE, familles = Object.keys(couleurs), T = familles.map(() => new Float32Array(w * ht)), total = new Float32Array(w * ht); if (!w || !ht) return
    for (const l of lieux) {
      if (l.vague) continue; const cx = X(l) / GRILLE, cy = Y(l) / GRILLE; if (cx < -r || cy < -r || cx > w + r || cy > ht + r) continue
      for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(ht - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
        const d = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (d >= 1) continue; const f = (1 - d) ** 2, i = y * w + x
        for (const [q, n] of l.parFamille) T[q][i] += f * n; total[i] += f * l.n
      }
    }
    let max = 4; for (const v of total) if (v > max) max = v
    const im = new ImageData(w, ht), C = familles.map(f => rvb(couleurs[f]))
    for (let i = 0; i < total.length; i++) { const t = total[i]; if (t < .02) continue; let s = 0, R = 0, V = 0, B = 0; for (let q = 0; q < T.length; q++) { const p = T[q][i] ** 2; if (p) { s += p; R += C[q][0] * p; V += C[q][1] * p; B += C[q][2] * p } } im.data.set([R / s, V / s, B / s, 235 * Math.min(1, (Math.log1p(t) / Math.log1p(max)) * Math.min(1, t * 1.6))], i * 4) }
    tache.width = w; tache.height = ht; gt.putImageData(im, 0, 0)
    g.save(); g.globalAlpha = .8; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(tache, 0, 0, w * GRILLE, ht * GRILLE); g.restore()
  }
  function dessiner() {
    prevu = 0; const r = devicePixelRatio || 1; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r) }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H)
    if (fond) { if (fond.formes[0].parentNode !== monde) monde.append(...fond.formes); monde.setAttribute('transform', `translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${k / U})`); dessin.dataset.zoom = k > 25000 ? 3 : k > 9000 ? 2 : k > 2500 ? 1 : 0 }
    chaleur(); pris = []
    const libre = (x, y, w, ht) => { if (pris.some(p => x < p[0] + p[2] && x + w > p[0] && y < p[1] + p[3] && y + ht > p[1])) return false; pris.push([x, y, w, ht]); return true }, actif = survol || choisi
    const V = lieux.filter(l => { const x = X(l), y = Y(l); return x > -20 && y > -20 && x < W + 20 && y < H + 20 }), rayon = l => Math.min(11, 2.2 + Math.sqrt(l.n) * .75)
    for (const l of [...V].reverse()) { g.beginPath(); g.arc(X(l), Y(l), rayon(l) + (l === actif ? 3 : 0), 0, 7); g.fillStyle = l.vague ? '#f7f9fa' : l.c; g.fill(); g.lineWidth = l === actif ? 3 : 1.2; g.strokeStyle = l === actif ? '#d08a1a' : l.vague ? l.c : '#fff'; g.stroke() }
    // noms : le lieu choisi, puis les plus fréquents, puis des villes repères en gris
    g.textBaseline = 'middle'; g.lineJoin = 'round'
    const ecrire = (t, x, y, taille, couleur, gras) => { g.font = `${gras} ${taille}px Ysabeau, sans-serif`; const w = g.measureText(t).width; if (x > W || y > H || x + w < 0 || y < 0 || !libre(x - 3, y - taille * .6, w + 6, taille * 1.2)) return false; g.strokeStyle = '#f7f9fae0'; g.lineWidth = 3.5; g.strokeText(t, x, y); g.fillStyle = couleur; g.fillText(t, x, y); return true }
    const vus = new Set(); for (const l of actif ? [actif, ...V.filter(l => l !== actif)] : V) { if (vus.has(l.ville) && l !== actif) continue; const t = l === actif ? 16 : 14, x = X(l) + rayon(l) + 5; g.font = `600 ${t}px Ysabeau, sans-serif`; const w = g.measureText(l.ville).width; if (ecrire(l.ville, X(l) < W && x + w > W - 4 ? X(l) - rayon(l) - 5 - w : x, Y(l), t, '#1d2b4a', 600)) vus.add(l.ville) }
    if (fond) { const rang = k > 14000 ? 3 : k > 4500 ? 2 : 1; for (const v of fond.villes) if (v.rang <= rang && !vus.has(v.nom)) { const x = v.xy[0] * k + ox, y = v.xy[1] * k + oy; if (ecrire(v.nom, x + 5, y, 12, '#6d7a8c', 500)) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fillStyle = '#6d7a8c'; g.fill() } } }
    // échelle
    const km = 40075 * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - 2 * ((H / 2 - oy) / k + Y0))))) / k, but = km * 110, e = 10 ** Math.floor(Math.log10(but)), d = e * (but / e >= 5 ? 5 : but / e >= 2 ? 2 : 1), l = d / km
    g.lineWidth = 2; g.strokeStyle = '#53617a'; g.beginPath(); g.moveTo(14, H - 20); g.lineTo(14, H - 14); g.lineTo(14 + l, H - 14); g.lineTo(14 + l, H - 20); g.stroke(); g.font = '500 13px Ysabeau, sans-serif'; g.fillStyle = '#53617a'; g.fillText(d >= 1 ? `${nb(d)} km` : `${d * 1000} m`, 20, H - 26)
  }
  const cadrer = ([a, b], marge = 40) => { const [x0, y0] = a, [x1, y1] = b; k = Math.max(KMIN, Math.min(KMAX, (W - marge * 2) / Math.max(1e-6, x1 - x0), (H - marge * 2) / Math.max(1e-6, y1 - y0))); ox = W / 2 - (x0 + x1) / 2 * k; oy = H / 2 - (y0 + y1) / 2 * k; maj() }
  const boite = L => [[Math.min(...L.map(l => l.x)), Math.min(...L.map(l => l.y))], [Math.max(...L.map(l => l.x)), Math.max(...L.map(l => l.y))]]
  const quandPret = f => { stop(); if (W) f(); else attend = f }
  const zoom = (f, x = W / 2, y = H / 2) => { const n = Math.max(KMIN, Math.min(KMAX, k * f)); ox = x - (x - ox) * n / k; oy = y - (y - oy) * n / k; k = n; maj() }
  const aller = (l, kv = Math.max(k, 30000)) => quandPret(() => { const de = [k, (W / 2 - ox) / k, (H / 2 - oy) / k], t0 = performance.now(), D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450, k1 = Math.min(KMAX, kv); const pas = t => { const q = D ? Math.min(1, Math.max(0, (t - t0) / D)) : 1, e = 1 - (1 - q) ** 3; k = de[0] * (k1 / de[0]) ** e; ox = W / 2 - (de[1] + (l.x - de[1]) * e) * k; oy = H / 2 - (de[2] + (l.y - de[2]) * e) * k; dessiner(); if (q < 1) anim = requestAnimationFrame(pas) }; pas(t0) })
  new ResizeObserver(() => { const [w, ht] = [W, H], r = cv.getBoundingClientRect(); W = r.width; H = r.height; if (!w && attend) { attend(); attend = null } else { ox += (W - w) / 2; oy += (H - ht) / 2 } if (W) dessiner() }).observe(cv)
  // le plus proche du pointeur, sous 16 pixels
  const sous = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.x, y = e.clientY - r.y; let m = null, min = 256; for (const l of lieux) { const d = (X(l) - x) ** 2 + (Y(l) - y) ** 2; if (d < min) { min = d; m = l } } return m }
  cv.addEventListener('wheel', e => { e.preventDefault(); stop(); const r = cv.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX - r.x, e.clientY - r.y) }, { passive: false })
  const doigts = new Map(); let bouge = 0
  cv.addEventListener('pointerdown', e => { stop(); cv.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 1) bouge = 0 })
  cv.addEventListener('pointermove', e => {
    const o = doigts.get(e.pointerId), nv = [e.clientX, e.clientY]; if (!o) { const l = e.pointerType === 'mouse' ? sous(e) : null; if (l !== survol) { survol = l; cv.style.cursor = l ? 'pointer' : ''; maj() } return }
    if (doigts.size === 2) { const a = [...doigts].find(([i]) => i !== e.pointerId)[1], r = cv.getBoundingClientRect(), d0 = Math.hypot(o[0] - a[0], o[1] - a[1]); if (d0 > 5) zoom(Math.hypot(nv[0] - a[0], nv[1] - a[1]) / d0, (a[0] + nv[0]) / 2 - r.x, (a[1] + nv[1]) / 2 - r.y); bouge = 99 }
    else { ox += nv[0] - o[0]; oy += nv[1] - o[1]; bouge += Math.hypot(nv[0] - o[0], nv[1] - o[1]); maj() }
    doigts.set(e.pointerId, nv)
  })
  const fin = e => doigts.delete(e.pointerId); cv.addEventListener('pointercancel', fin); cv.addEventListener('pointerup', e => { fin(e); if (bouge <= 6 && !doigts.size) choisir(sous(e)) }); cv.addEventListener('pointerleave', () => { if (survol) { survol = null; maj() } })
  cv.addEventListener('keydown', e => { const p = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key]; if (e.metaKey || e.ctrlKey || e.altKey) return; if (p) { ox += p[0]; oy += p[1]; maj() } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else return; e.preventDefault() })
  document.fonts?.ready.then(maj)
  return { el: cadreCarte, zoom: f => { stop(); zoom(f) }, montrer: L => { lieux = L; survol = null; maj() }, marquer: l => { choisi = l; maj() }, aller, france: () => quandPret(() => cadrer(FRANCE.map(([a, b]) => projeter(a, b)), 10)), tout: () => quandPret(() => lieux.length ? cadrer(boite(lieux)) : cadrer(FRANCE.map(([a, b]) => projeter(a, b)))), cadre: c => { if (c) quandPret(() => { [k, ox, oy] = [c[0], W / 2 - c[1] * c[0], H / 2 - c[2] * c[0]]; maj() }); return [k, (W / 2 - ox) / k, (H / 2 - oy) / k] }, redessiner: maj }
}

// ---------- page
const etat = { vue: 'tout', degrouper: false, de: '', a: '', familles: new Set(), cadre: null } // gardé quand on revient sur la page
export function pageGeo(D, { familleDe, lienP, gemme, couleurs, personne }) {
  const C = etat, tous = lieuxDe(D), villes = villesDe(tous), palette = { ...Object.fromEntries(Object.entries(couleurs).filter(([g]) => Object.values(D.site.familles || {}).includes(g))), autres: '#64748b' }, cles = Object.keys(palette)
  const fam = new Map(); for (const x of tous) { if (!fam.has(x.p.id)) fam.set(x.p.id, cleFamille(familleDe(x.p.id))); x.f = fam.get(x.p.id) }
  const seule = personne && D.personnes[personne], compte = h('p.compte', { role: 'status' }), panneau = h('aside.encart.lieux', { 'aria-label': 'Lieux' }), zoneFrise = h('div.zone-frise', {}); let lieux = [], F, choisi = null
  const K = carte(palette, l => l ? ouvrir(l) : fermer()), bijou = f => gemme(f === 'autres' ? null : f)
  // un point par ville ; dégroupé, ou pour une seule personne, un point par endroit (une centaine de mètres)
  const grouper = L => {
    const M = new Map(), parVille = !seule && !C.degrouper; for (const x of L) { const c = parVille ? villes.get(x).cle : `${x.gps.lat.toFixed(3)},${x.gps.lon.toFixed(3)}`; (M.get(c) || M.set(c, []).get(c)).push(x) }
    return [...M].map(([cle, pts]) => { const ou = parVille ? villes.get(pts[0]) : pts[0].gps, [px, py] = projeter(ou.lat, ou.lon), N = new Map(), gens = new Map(); for (const x of pts) gens.set(x.p.id, x.f); for (const f of gens.values()) N.set(f, (N.get(f) || 0) + 1); const tri = [...N].sort((a, b) => b[1] - a[1]); return { cle, groupe: villes.get(pts[0]).cle, pts, x: px, y: py, n: gens.size, ville: pts[0].gps.ville || pts[0].texte, familles: tri, parFamille: tri.map(([f, n]) => [cles.indexOf(f), n]), c: palette[tri[0][0]], vague: pts[0].gps.precision === 'pays' } }).sort((a, b) => b.n - a.n)
  }
  const repartition = L => h('span.repartition', {}, L.map(([f, n]) => h('span', {}, bijou(f), nb(n))))
  // liste des lieux les plus fréquents : une ville réunit ses adresses et ses hameaux
  const remplir = (...E) => panneau.replaceChildren(...E.flat(9).filter(Boolean))
  const resume = () => {
    const M = new Map(); for (const l of lieux) { const v = M.get(l.groupe) || M.set(l.groupe, { ville: l.ville, L: [], gens: new Map() }).get(l.groupe); v.L.push(l); for (const x of l.pts) v.gens.set(x.p.id, x.f) }
    const V = [...M.values()].sort((a, b) => b.gens.size - a.gens.size), vagues = lieux.filter(l => l.vague)
    remplir(h('h2', {}, 'Lieux principaux'), h('ol.lieux-principaux', {}, V.slice(0, 40).map(v => { const N = new Map(); for (const f of v.gens.values()) N.set(f, (N.get(f) || 0) + 1); return h('li', {}, h('button.discret', { onclick: () => { ouvrir(v.L.length > 1 ? { ...v.L[0], pts: v.L.flatMap(l => l.pts), n: v.gens.size, familles: [...N].sort((a, b) => b[1] - a[1]) } : v.L[0]); K.marquer(v.L[0]); K.aller(v.L[0]) } }, v.ville), repartition([...N].sort((a, b) => b[1] - a[1]))) })),
      V.length > 40 ? h('p.note', {}, `Et ${pl(V.length - 40, 'autre lieu').replace('lieus', 'lieux').replace('autre l', 'autres l')}, sur la carte.`) : null, V.length ? null : h('p.note', {}, 'Aucun lieu connu pour ces filtres.'), vagues.length ? h('p.note', {}, 'Un rond vide : seul le pays est connu.') : null); panneau.scrollTop = 0
  }
  const fermer = () => { choisi = null; K.marquer(null); resume() }
  const ouvrir = l => {
    choisi = l; K.marquer(lieux.find(x => x.cle === l.cle) || null); const G = Object.keys(GENRES).map(g => [g, l.pts.filter(x => x.genre === g).sort((a, b) => (a.an || 9999) - (b.an || 9999))]).filter(([, L]) => L.length)
    const LIMITE = 60, groupe = ([g, L]) => { const ul = h('ul.liste', {}), aj = T => ul.append(...T.map(x => h('li', {}, bijou(x.f), lienP(x.p.id, true), h('span.note', {}, [x.date && g !== 'naissance' && dateCourte(x.date), x.texte !== l.ville && x.texte].filter(Boolean).map(t => ' ' + t).join(','))))); aj(L.slice(0, LIMITE)); const plus = L.length > LIMITE && h('button.discret', { onclick: () => { plus.remove(); aj(L.slice(LIMITE)) } }, `Afficher les ${L.length - LIMITE} suivants`); return [h('h3', {}, `${GENRES[g]}${L.length > 1 ? ` (${nb(L.length)})` : ''}`), ul, plus] }
    remplir(h('div.haut', {}, h('button.discret', { onclick: fermer }, 'Tous les lieux')), h('h2', {}, l.ville), h('p.note', {}, pl(l.n, 'personne') + ' ', repartition(l.familles)), G.map(groupe)); panneau.scrollTop = 0
  }
  const choisis = () => { const G = VUES[C.vue][1]; return tous.filter(x => (seule ? x.p.id === personne : G.includes(x.genre) && dansPeriode(C, x.an) && (!C.familles.size || C.familles.has(x.f)))) }
  const maj = () => {
    const L = choisis(), cle = choisi?.cle; lieux = grouper(L); K.montrer(lieux); const gens = new Set(L.map(x => x.p.id)).size
    const combien = pl(new Set(lieux.map(l => l.groupe)).size, 'lieu').replace('lieus', 'lieux'); compte.textContent = seule ? combien : `${pl(gens, 'personne')}, ${combien}`
    P.placer(); effacer.style.visibility = C.de || C.a || C.familles.size ? '' : 'hidden'; const garde = cle && lieux.find(l => l.cle === cle); garde ? ouvrir(garde) : fermer()
  }
  let prevu = 0; const bientot = () => { prevu ||= requestAnimationFrame(() => { prevu = 0; maj() }) }
  const poserFrise = () => { F = frise(tous.filter(x => VUES[C.vue][1].includes(x.genre)).map(x => x.an), C, bientot, VUES[C.vue][2]); zoneFrise.replaceChildren(F.el) }
  const P = menuPeriodes(C, () => { F.placer(); maj() }), legende = legendeFamilles(D.site, C.familles, () => maj())
  const effacer = h('button.discret', { onclick: () => { C.de = C.a = ''; C.familles.clear(); F.placer(); legende.placer(); maj() } }, 'Effacer les filtres')
  const vues = h('select', { 'aria-label': 'Lieux à montrer', onchange: () => { C.vue = vues.value; C.de = C.a = ''; poserFrise(); maj() } }, Object.entries(VUES).map(([k, [t]]) => h('option', { value: k, selected: k === C.vue }, t)))
  const degrouper = h('label', { title: 'Un point par adresse ou lieu-dit, au lieu d’un point par ville' }, h('input', { type: 'checkbox', checked: C.degrouper, onchange: e => { C.degrouper = e.target.checked; maj() } }), ' Dégrouper')
  poserFrise(); maj(); const sansFond = h('p.sans-fond', { role: 'alert', hidden: true }, 'Le fond de carte n’a pas pu être chargé : le site est-il bien lancé ? ', h('button.discret', { onclick: () => poserFond() }, 'Réessayer')), poserFond = () => chargerFond().then(() => { sansFond.hidden = true; K.redessiner() }, () => { sansFond.hidden = false }); poserFond()
  if (seule) { K.tout(); if (lieux.length === 1) K.aller(lieux[0], 30000) } else if (C.cadre) K.cadre(C.cadre); else K.france()
  const page = h('main.page-arbre.page-geo', {}, h('div.barre', {}, h('h1', {}, seule ? `Les lieux de ${nomComplet(seule)}` : 'D’où vient la famille'), compte, h('div.vues', {}, seule && h('a', { href: '#/carte' }, 'Toute la famille'), h('button', { onclick: () => K.zoom(1.5), 'aria-label': 'Zoomer' }, '+'), h('button', { onclick: () => K.zoom(1 / 1.5), 'aria-label': 'Dézoomer' }, '−'), h('button', { onclick: () => K.france() }, 'France'), h('button', { onclick: () => K.tout() }, 'Tout voir')),
    seule ? null : h('div.filtres-carte', { role: 'group', 'aria-label': 'Filtres' }, vues, P.el, zoneFrise, degrouper, effacer)), seule ? null : legende.el, h('div.scene', {}, K.el, sansFond, panneau))
  if (!seule) addEventListener('hashchange', () => { C.cadre = K.cadre() }, { once: true })
  return page
}
