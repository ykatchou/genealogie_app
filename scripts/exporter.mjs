#!/usr/bin/env node
// Exporte tous les arbres en SVG et en PNG, et les fiches en Excel : exports/, dans le dossier de la famille  —  lisibles sans le site ni ses scripts
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { spawn } from 'node:child_process'
import { RACINE, choisir, charger, dossier } from './lib/site.mjs'
import { slug } from '../src/operations.js'

// Juste assez de DOM pour que src/arbre.js dessine hors du navigateur
const ech = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
class Noeud {
  constructor(t) { this.t = t; this.a = {}; this.e = [] }
  setAttribute(k, v) { this.a[k] = v } append(...e) { this.e.push(...e) } addEventListener() {}
  toString() { const a = Object.entries(this.a).filter(([k]) => !['tabindex', 'role', 'aria-label'].includes(k)).map(([k, v]) => ` ${k}="${ech(typeof v === 'number' ? Math.round(v * 100) / 100 : v)}"`).join(''); return `<${this.t}${a}>${this.e.map(x => x instanceof Noeud ? x : ech(x)).join('')}</${this.t}>` }
}
globalThis.document = { createElementNS: (_, t) => new Noeud(t) }
const { dessiner } = await import('../src/arbre.js'), { preparer, boiteDe } = await import('../src/tout.js'), { styleSvg, svgArbre, svgTout, excel } = await import('../src/telecharger.js'), { classeur, infosVersion } = await import('../src/export.js')

const s = choisir(process.argv[2]), d = charger(s), OUT = dossier(s, 'exports'), MAX = 16000
const css = styleSvg(...['style.css', 'polices.css'].map(f => fs.readFileSync(path.join(RACINE, 'src', f), 'utf8')))
for (const f of ['svg', 'png']) { fs.rmSync(path.join(OUT, f), { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, f), { recursive: true }) }
const jour = new Date().toLocaleDateString('fr-FR'), L = []
fs.writeFileSync(path.join(OUT, 'toute-la-famille.xlsx'), Buffer.from(await (await excel(classeur(d))).arrayBuffer()))
for (const a of d.graphe.arbres) for (const vue of a.type === 'ascendance' ? ['ascendance'] : ['cercle', 'lignes']) {
  const r = dessiner(d, a.racine, vue, () => {}), nom = `${slug(a.titre)}${vue === 'ascendance' ? '' : '-' + vue}`
  const { svg, W, H } = svgArbre({ ...r, titre: a.titre, css, version: infosVersion(d).texte, contenu: r.svg.e.join('') }), k = Math.min(r.boite[2] < 2500 ? 2 : 1, MAX / Math.max(W, H))
  fs.writeFileSync(path.join(OUT, 'svg', nom + '.svg'), svg); L.push({ nom, titre: a.titre, vue, groupe: a.groupe, W, H, k, total: r.total })
}
// La carte complète
{
  const parents = new Map(d.graphe.unions.flatMap(u => u.enfants.map(e => [e, u.conjoints]))), F = d.site.familles || {}
  const famille = id => { const vus = new Set(); for (let r = [id]; r.length; r = r.flatMap(i => parents.get(i) || [])) for (const i of r) { if (vus.has(i)) return null; vus.add(i); const g = F[d.personnes[i]?.nom]; if (g) return { gemme: g } } return null }
  const M = preparer(d, famille), nom = 'toute-la-famille', { svg, W, H } = svgTout(M, boiteDe(M), css, infosVersion(d).texte)
  fs.writeFileSync(path.join(OUT, 'svg', nom + '.svg'), svg)
  L.unshift({ nom, titre: 'Toute la famille', vue: 'ascendance', groupe: 'Tout', W, H, k: Math.min(1, MAX / Math.max(W, H)), total: M.noeuds.length })
}
// PNG : Chrome ou Chromium, sans fenêtre
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => f && fs.existsSync(f))
if (!chrome) { console.error('SVG créés. Pour les PNG, installer Chrome ou indiquer son chemin dans la variable CHROME.'); process.exit(1) }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'exports-')), file = [...L], echecs = []
// Une très grande image peut être photographiée avant la fin du dessin : le bas reste alors vide.
// Dans un PNG, une ligne identique à la précédente ne contient que des zéros : on cherche la dernière qui a du contenu.
const complet = async f => {
  const b = fs.readFileSync(f), haut = b.readUInt32BE(20), ligne = b.readUInt32BE(16) * (b[25] === 6 ? 4 : 3) + 1, Z = []; for (let i = 8; i < b.length;) { const n = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') Z.push(b.subarray(i + 8, i + 8 + n)); i += n + 12 }
  const flux = zlib.createInflate({ chunkSize: 1 << 20 }); flux.end(Buffer.concat(Z)); let y = 0, plein = 0, reste = null
  for await (const c of flux) { let t = reste ? Buffer.concat([reste, c]) : c, i = 0; for (; i + ligne <= t.length; i += ligne, y++) if (nonNuls(t, i + 1, i + ligne)) plein = y; reste = t.subarray(i) }
  return plein > haut * .8
}
const nonNuls = (t, a, b) => { let n = 0; for (let i = a; i < b; i++) if (t[i] && ++n > 24) return true; return false }
const ouvrier = async n => {
  for (let x; (x = file.shift());) {
    const png = path.join(OUT, 'png', x.nom + '.png'), page = path.join(TMP, x.nom + '.html')
    fs.writeFileSync(page, `<!DOCTYPE html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}img{display:block;width:${Math.round(x.W * x.k)}px}</style><img src="file://${encodeURI(path.join(OUT, 'svg', x.nom + '.svg'))}">`)
    await new Promise(f => { const c = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--run-all-compositor-stages-before-draw', '--virtual-time-budget=8000', '--force-device-scale-factor=1', `--user-data-dir=${TMP}/p${n}`, `--window-size=${Math.round(x.W * x.k)},${Math.round(x.H * x.k)}`, `--screenshot=${png}`, 'file://' + encodeURI(page)], { stdio: 'ignore' }), t = setTimeout(() => c.kill(), 60000); c.on('close', () => { clearTimeout(t); f() }) })
    const b = fs.existsSync(png) && fs.readFileSync(png), bon = b && b.readUInt32BE(16) === Math.round(x.W * x.k) && await complet(png)
    if (!bon) { fs.rmSync(png, { force: true }); if ((x.essai = (x.essai || 0) + 1) < 4) { x.k *= .8; file.push(x) } else echecs.push(x.nom) } // on réessaie un peu plus petit
  }
}
await Promise.all([1, 2, 3].map(ouvrier)); fs.rmSync(TMP, { recursive: true, force: true })
const G = Object.groupBy(L, x => x.groupe || '')
fs.writeFileSync(path.join(OUT, 'index.html'), `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${ech(d.site.titre)} : arbres en images</title><style>body{font:17px/1.6 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem}</style><h1>${ech(d.site.titre)} : arbres en images</h1><p>Exporté le ${jour}, ${infosVersion(d).texte} des données. Le SVG reste net à toutes les tailles, le PNG s’ouvre partout.</p><p>Toutes les fiches en tableau : <a href="toute-la-famille.xlsx">toute-la-famille.xlsx</a></p>${Object.entries(G).map(([g, l]) => `<h2>${ech(g)}</h2><ul>${l.map(x => `<li>${ech(x.titre)}${x.vue === 'ascendance' ? '' : `, en ${x.vue}`} (${x.total} personnes) : <a href="svg/${x.nom}.svg">SVG</a>, <a href="png/${x.nom}.png">PNG</a></li>`).join('')}</ul>`).join('')}${fs.existsSync(path.join(OUT, 'graphes-originaux')) ? '<h2>Graphes de l’ancien site</h2><p>Les images d’origine sont dans le dossier <a href="graphes-originaux/">graphes-originaux</a>.</p>' : ''}</html>\n`)
console.log(`${s} : ${L.length} arbres exportés en SVG et PNG dans ${OUT}${echecs.length ? ` ; PNG manqués : ${echecs.join(', ')}` : ''}`); if (echecs.length) process.exitCode = 1
