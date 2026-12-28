#!/usr/bin/env node
// Régénère src/fondcarte.js, le fond de carte embarqué : node scripts/fondcarte.mjs [dossier des sources]
// Les fichiers publics absents du dossier sont téléchargés (environ 40 Mo). Rien n'est envoyé.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DOSSIER = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'fondcarte')), SORTIE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/fondcarte.js')
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
const SOURCES = {
  'pays.geojson': NE + 'ne_50m_admin_0_countries.geojson',
  'places.geojson': NE + 'ne_10m_populated_places.geojson',
  'fleuves.geojson': NE + 'ne_10m_rivers_lake_centerlines.geojson',
  'fleuves-europe.geojson': NE + 'ne_10m_rivers_europe.geojson',
  'lacs.geojson': NE + 'ne_50m_lakes.geojson',
  'departements.geojson': 'https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/latest/geojson/departements-100m.geojson',
  'communes.json': 'https://geo.api.gouv.fr/communes?fields=nom,mairie,population,codeDepartement',
}
fs.mkdirSync(DOSSIER, { recursive: true })
const lire = async nom => {
  const f = path.join(DOSSIER, nom)
  if (!fs.existsSync(f)) { const r = await fetch(SOURCES[nom]); if (!r.ok) throw new Error(`${SOURCES[nom]} : ${r.status}`); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())) }
  return JSON.parse(fs.readFileSync(f, 'utf8'))
}
const polygones = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates
const dans = ([x, y], [o, s, e, n]) => x >= o && x <= e && y >= s && y <= n

// Douglas-Peucker : la tolérance (en degrés) dépend de chaque point
function simplifier(L, tol) {
  const garde = new Set([0, L.length - 1]), pile = [[0, L.length - 1]]
  while (pile.length) {
    const [a, b] = pile.pop(), [ax, ay] = L[a], k = Math.cos(ay * Math.PI / 180), dx = (L[b][0] - ax) * k, dy = L[b][1] - ay, l = dx * dx + dy * dy
    let pire = 1, m = 0
    for (let i = a + 1; i < b; i++) { const x = (L[i][0] - ax) * k, y = L[i][1] - ay, t = l ? Math.max(0, Math.min(1, (x * dx + y * dy) / l)) : 0, d = Math.hypot(x - t * dx, y - t * dy) / tol(L[i]); if (d > pire) { pire = d; m = i } }
    if (m) { garde.add(m); pile.push([a, m], [m, b]) }
  }
  return [...garde].sort((a, b) => a - b).map(i => L[i])
}
// Topologie : les anneaux sont coupés aux points de jonction, et chaque arc commun n'est simplifié qu'une fois, pour ne laisser aucun vide entre voisins
function topologie(anneaux, tol) {
  const cle = p => p[0] + ',' + p[1], voisins = new Map(), jonctions = new Set(), faits = new Map()
  const ouverts = anneaux.map(r => r.slice(0, -1))
  for (const r of ouverts) r.forEach((p, i) => { const v = [cle(r.at(i - 1)), cle(r[(i + 1) % r.length])].sort().join(' '), k = cle(p); if (!voisins.has(k)) voisins.set(k, v); else if (voisins.get(k) !== v) jonctions.add(k) })
  const arc = L => {
    const a = L.map(cle).join(' '), b = L.map(cle).reverse().join(' '), sens = a < b, c = sens ? a : b
    if (!faits.has(c)) faits.set(c, simplifier(sens ? L : [...L].reverse(), tol))
    return sens ? faits.get(c) : [...faits.get(c)].reverse()
  }
  return ouverts.map(r => {
    let d = r.findIndex(p => jonctions.has(cle(p)))
    if (d < 0) { const K = r.map(cle); d = K.indexOf([...K].sort()[0]) } // île ou enclave : même départ des deux côtés
    const t = [...r.slice(d), ...r.slice(0, d), r[d]], out = []
    for (let i = 1, a = 0; i < t.length; i++) if (i === t.length - 1 || jonctions.has(cle(t[i]))) { out.push(...arc(t.slice(a, i + 1)).slice(0, -1)); a = i }
    return out
  })
}

// Encodage : décimales, puis différences (lon, lat) en zigzag, 5 bits par caractère, le 6e annonce une suite
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function coder(points, dec) {
  const q = points.map(p => p.map(v => Math.round(v * 10 ** dec))).filter((p, i, L) => !i || p[0] !== L[i - 1][0] || p[1] !== L[i - 1][1])
  if (q.length > 1 && q[0][0] === q.at(-1)[0] && q[0][1] === q.at(-1)[1]) q.pop()
  if (q.length < 3) return null
  let s = String(dec), avant = [0, 0]
  for (const p of q) { for (const i of [0, 1]) { let v = p[i] - avant[i]; v = v < 0 ? -2 * v - 1 : 2 * v; do { s += ALPHA[(v & 31) + (v > 31 ? 32 : 0)]; v >>= 5 } while (v) } avant = p }
  return s
}
const aire = r => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)) / 2

// Simplifie un ensemble de territoires ; les îlots sous le seuil disparaissent, jamais le plus grand morceau
function carte(liste, dec, tol, seuil) {
  const tous = liste.flatMap(t => t.anneaux), simples = topologie(tous, tol)
  let i = 0
  return liste.map(t => {
    const R = t.anneaux.map(r => ({ r, s: simples[i++], a: aire(r) })), max = Math.max(...R.map(x => x.a))
    const p = R.filter(x => x.a === max || x.a > seuil(x.r[0])).sort((a, b) => b.a - a.a).map(x => coder(x.s, dec) || x.a === max && coder(x.r, 3)).filter(Boolean)
    return { n: t.n, id: t.id, p }
  }).filter(t => t.p.length)
}

// Pays : fins en Europe de l'Ouest, grossiers loin de l'Europe
const OUEST = [-11, 35, 17, 60], EUROPE = [-26, 34, 45, 72], pris = new Set()
const pays = (await lire('pays.geojson')).features.map(({ properties: p, geometry: g }) => ({ n: p.NAME_FR, iso: p.ISO_A2_EH, a3: p.ADM0_A3, anneaux: polygones(g).flat() }))
  .sort((a, b) => Math.max(...b.anneaux.map(aire)) - Math.max(...a.anneaux.map(aire)))
for (const p of pays) { p.id = p.iso === '-99' || pris.has(p.iso) ? p.a3 : p.iso; pris.add(p.id) }
const PAYS = carte(pays, 2, p => dans(p, OUEST) ? .012 : dans(p, EUROPE) ? .035 : .12, p => dans(p, OUEST) ? .003 : dans(p, EUROPE) ? .03 : .25)
  .sort((a, b) => a.n.localeCompare(b.n, 'fr'))

// Départements métropolitains ; contours plus fins à Paris et en petite couronne
const PARIS = [2.08, 48.68, 2.62, 49.02]
const deps = (await lire('departements.geojson')).features.filter(f => f.properties.code.length === 2)
  .map(({ properties: p, geometry: g }) => ({ n: p.nom.replaceAll("'", '’'), id: p.code, anneaux: polygones(g).flat() })).sort((a, b) => a.id.localeCompare(b.id))
const DEPARTEMENTS = carte(deps, 3, p => dans(p, PARIS) ? .0004 : .0014, () => 6e-5)

// Fleuves et rivières d'Europe de l'Ouest (lignes), du plus grand au plus petit, et lacs
const FENETRE = [-11, 35, 20, 60]
const FLEUVES = [...(await lire('fleuves.geojson')).features, ...(await lire('fleuves-europe.geojson')).features].filter(f => f.geometry).map(({ properties: p, geometry: g }) => ({
  r: p.scalerank ?? 9, p: (g.type === 'LineString' ? [g.coordinates] : g.coordinates).filter(L => L.length > 2 && L.some(q => dans(q, FENETRE))).map(L => coder(simplifier(L, () => .006), 3)).filter(Boolean)
})).filter(f => f.p.length).sort((a, b) => a.r - b.r)
const LACS = (await lire('lacs.geojson')).features.filter(f => f.geometry).flatMap(f => polygones(f.geometry).map(p => p[0])).filter(r => r.some(q => dans(q, FENETRE))).map(r => coder(simplifier(r, () => .004), 3)).filter(Boolean)

// Villes : les préfectures et les grandes communes de France, puis une liste choisie ailleurs
const METROPOLES = 'Paris Marseille Lyon Toulouse Nice Nantes Montpellier Strasbourg Bordeaux Lille Rennes'.split(' ')
const PREFECTURES = `01 Bourg-en-Bresse|02 Laon|03 Moulins|04 Digne-les-Bains|05 Gap|06 Nice|07 Privas|08 Charleville-Mézières|09 Foix|10 Troyes|11 Carcassonne|12 Rodez|13 Marseille|14 Caen|15 Aurillac|16 Angoulême|17 La Rochelle|18 Bourges|19 Tulle|2A Ajaccio|2B Bastia|21 Dijon|22 Saint-Brieuc|23 Guéret|24 Périgueux|25 Besançon|26 Valence|27 Évreux|28 Chartres|29 Quimper|30 Nîmes|31 Toulouse|32 Auch|33 Bordeaux|34 Montpellier|35 Rennes|36 Châteauroux|37 Tours|38 Grenoble|39 Lons-le-Saunier|40 Mont-de-Marsan|41 Blois|42 Saint-Étienne|43 Le Puy-en-Velay|44 Nantes|45 Orléans|46 Cahors|47 Agen|48 Mende|49 Angers|50 Saint-Lô|51 Châlons-en-Champagne|52 Chaumont|53 Laval|54 Nancy|55 Bar-le-Duc|56 Vannes|57 Metz|58 Nevers|59 Lille|60 Beauvais|61 Alençon|62 Arras|63 Clermont-Ferrand|64 Pau|65 Tarbes|66 Perpignan|67 Strasbourg|68 Colmar|69 Lyon|70 Vesoul|71 Mâcon|72 Le Mans|73 Chambéry|74 Annecy|75 Paris|76 Rouen|77 Melun|78 Versailles|79 Niort|80 Amiens|81 Albi|82 Montauban|83 Toulon|84 Avignon|85 La Roche-sur-Yon|86 Poitiers|87 Limoges|88 Épinal|89 Auxerre|90 Belfort|91 Évry-Courcouronnes|92 Nanterre|93 Bobigny|94 Créteil|95 Pontoise`.split('|').map(t => [t.slice(0, 2), t.slice(3)])
const AUTRES = `Brest|Reims|Le Havre|Dunkerque|Boulogne-sur-Mer|Valenciennes|Lens|Saint-Quentin|Soissons|Compiègne|Meaux|Fontainebleau|Étampes|Rambouillet|Mantes-la-Jolie|Saint-Germain-en-Laye|Dreux|Châteaudun|Nogent-le-Rotrou|Montargis|Vendôme|Saumur|Cholet|Saint-Nazaire|Châteaubriant|Fougères|Saint-Malo|Morlaix|Lorient|Cherbourg-en-Cotentin|Lisieux|Argentan|Mortagne-au-Perche|Flers|Avranches|Dieppe|Fécamp|Bernay|Sens|Autun|Chalon-sur-Saône|Beaune|Montluçon|Vichy|Roanne|Brive-la-Gaillarde|Bergerac|Libourne|Saintes|Rochefort|Royan|Châtellerault|Les Sables-d'Olonne|Fontenay-le-Comte|Bayonne|Dax|Millau|Castres|Narbonne|Béziers|Sète|Alès|Arles|Aix-en-Provence|Cannes|Antibes|Fréjus|Briançon|Vienne|Thonon-les-Bains|Montbéliard|Mulhouse|Saint-Dié-des-Vosges|Verdun|Sedan|Saint-Dizier|Thionville`.split('|')
const ETRANGER = `1 Londres|1 Bruxelles|1 Berlin|1 Madrid|1 Rome|1 Vienne|1 Moscou|1 New York|1 Pékin|1 Tokyo|2 Amsterdam|2 Genève|2 Zurich|2 Berne|2 Luxembourg|2 Anvers|2 Liège|2 Rotterdam|2 La Haye|2 Cologne|2 Francfort-sur-le-Main|2 Munich|2 Hambourg|2 Stuttgart|2 Dresde|2 Milan|2 Turin|2 Gênes|2 Venise|2 Florence|2 Naples|2 Barcelone|2 Valence|2 Séville|2 Bilbao|2 Lisbonne|2 Porto|2 Dublin|2 Édimbourg|2 Manchester|2 Birmingham|2 Glasgow|2 Copenhague|2 Stockholm|2 Oslo|2 Helsinki|2 Varsovie|2 Cracovie|2 Prague|2 Budapest|2 Zagreb|2 Belgrade|2 Sarajevo|2 Bucarest|2 Sofia|2 Athènes|2 Istanbul|2 Kiev|2 Vilnius|2 Riga|2 Saint-Pétersbourg|3 Bâle|3 Lausanne|3 Gand|2 Alger|2 Tunis|2 Rabat|2 Casablanca|2 Le Caire|2 Dakar|2 Abidjan|2 Tananarive|2 Beyrouth|2 Jérusalem|2 Montréal|3 Québec|2 Washington|2 Chicago|2 Los Angeles|2 San Francisco|2 La Nouvelle-Orléans|2 Mexico|2 Buenos Aires|2 Rio de Janeiro|2 São Paulo|2 Saïgon|2 Shanghai|2 Bombay|2 Sydney`.split('|').map(t => [+t[0], t.slice(2)])

const communes = (await lire('communes.json')).filter(c => c.mairie && c.codeDepartement.length === 2), sansPop = c => c.population || 0
const trouver = (nom, dep) => { const c = communes.filter(c => c.nom === nom && (!dep || c.codeDepartement === dep)).sort((a, b) => sansPop(b) - sansPop(a))[0]; if (!c) console.warn('Commune introuvable :', nom); return c }
const ville = (nom, [lon, lat], rang) => [nom.replaceAll("'", '’'), Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000, rang]
const VILLES = [], vues = new Set()
for (const [dep, nom] of [...PREFECTURES, ...AUTRES.map(n => [null, n])]) { const c = trouver(nom, dep); if (c && !vues.has(c)) { vues.add(c); VILLES.push(ville(nom, c.mairie.coordinates, METROPOLES.includes(nom) ? 1 : sansPop(c) >= 90000 ? 2 : 3)) } }
const places = (await lire('places.geojson')).features.map(f => f.properties).sort((a, b) => b.POP_MAX - a.POP_MAX)
const ALIAS = { Tananarive: 'Antananarivo', Saïgon: 'Ho Chi Minh City', Bombay: 'Mumbai', 'Francfort-sur-le-Main': 'Francfort' }
for (const [rang, nom] of ETRANGER) {
  const p = places.find(p => [nom, ALIAS[nom]].some(n => n && (p.NAME_FR === n || p.NAME === n)))
  if (p) VILLES.push(ville(nom, [p.LONGITUDE, p.LATITUDE], rang)); else console.warn('Ville introuvable :', nom)
}
VILLES.sort((a, b) => a[3] - b[3])

const territoires = L => L.map(t => JSON.stringify(t)).join(',\n')
fs.writeFileSync(SORTIE, `// Fond de carte embarqué, généré par scripts/fondcarte.mjs : ne pas modifier à la main.
// Pays : Natural Earth 1:50m, domaine public (naturalearthdata.com).
// Départements : contours administratifs Etalab, d'après IGN Admin Express, Licence Ouverte 2.0.
// Villes : geo.api.gouv.fr (Licence Ouverte 2.0) et Natural Earth 1:10m (domaine public).
export const PAYS = [
${territoires(PAYS)}]
export const DEPARTEMENTS = [
${territoires(DEPARTEMENTS)}]
// Fleuves et lacs : Natural Earth 1:10m et 1:50m (domaine public). r : 0 grand fleuve, 9 rivière
export const FLEUVES = [
${territoires(FLEUVES)}]
export const LACS = ${JSON.stringify(LACS)}
// [nom, lat, lon, rang] : 1 grande métropole, 2 grande ville, 3 ville moyenne
export const VILLES = ${JSON.stringify(VILLES)}
// anneau -> [[lon, lat], …], non refermé. Le premier caractère donne le nombre de décimales.
export const decoder = anneau => {
  const A = '${ALPHA}', k = 10 ** anneau[0], out = [], p = [0, 0]
  for (let i = 1; i < anneau.length;) {
    for (const j of [0, 1]) { let v = 0, b, d = 0; do { b = A.indexOf(anneau[i++]); v |= (b & 31) << d; d += 5 } while (b > 31); p[j] += v & 1 ? -(v + 1) / 2 : v / 2 }
    out.push([p[0] / k, p[1] / k])
  }
  return out
}
`)
console.log(`${SORTIE} : ${(fs.statSync(SORTIE).size / 1024).toFixed(0)} Ko, ${PAYS.length} pays, ${DEPARTEMENTS.length} départements, ${FLEUVES.length} fleuves, ${VILLES.length} villes`)
