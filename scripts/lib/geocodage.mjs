// Géocodage HORS LIGNE : on télécharge des bases publiques entières et on cherche dedans ici. Aucune adresse, rue ni nom de lieu ne part sur le réseau.
// Homonymes : commune de ce code postal, sinon de ce département (aucune n'y est : null, sauf si le nom est unique en France
// et que le département n'a ni ancienne commune ni hameau de ce nom : c'est alors le département qui est faux).
// Sans l'un ni l'autre : la seule de ce nom, ou celle d'au moins 2 000 habitants et 10 fois plus peuplée que la suivante. Sinon null.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { pipeline, Readable, PassThrough } from 'node:stream'

const ABREV = { mt: 'mont', st: 'saint', ste: 'sainte', sts: 'saints', av: 'avenue', ave: 'avenue', bd: 'boulevard', bld: 'boulevard', bvd: 'boulevard', boul: 'boulevard', pl: 'place', che: 'chemin', chem: 'chemin', rte: 'route', imp: 'impasse', all: 'allee', fg: 'faubourg', fbg: 'faubourg', fb: 'faubourg', sq: 'square', crs: 'cours', dr: 'docteur', gal: 'general', gen: 'general', mal: 'marechal', cdt: 'commandant', lt: 'lieutenant', col: 'colonel', pdt: 'president', res: 'residence', lot: 'lotissement', prom: 'promenade' }
const TETE = { r: 'rue', ch: 'chemin', qu: 'quai' }
export const normaliser = t => String(t ?? '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map((m, i) => (i === 0 && TETE[m]) || ABREV[m] || m).join(' ')
// clé d'une voie ou d'un lieu-dit : les articles ne comptent pas (« rue de la Paroisse » = « rue Paroisse »)
const VIDES = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l', 'a', 'au', 'aux'])
export const cle = t => { const m = normaliser(t).split(' '), n = m.filter(x => !VIDES.has(x)); return (n.length ? n : m).join(' ').replace(/^rue faubourg /, 'faubourg ') }

export const BAN = 'https://adresse.data.gouv.fr/data/ban/adresses/latest/csv/', GEONAMES = 'https://download.geonames.org/export/dump/', MAX_CACHE = 1500e6
export const SOURCES = { 'communes.json': 'https://geo.api.gouv.fr/communes?fields=nom,code,codesPostaux,centre,population,codeDepartement', 'FR.zip': GEONAMES + 'FR.zip', 'cities500.zip': GEONAMES + 'cities500.zip', 'countryInfo.txt': GEONAMES + 'countryInfo.txt' }
const taille = d => fs.readdirSync(d).reduce((n, f) => n + fs.statSync(path.join(d, f)).size, 0)
export async function telechargerFichier(url, f) {
  const r = await fetch(url); if (r.status === 404) return false; if (!r.ok) throw new Error(`${url} : ${r.status}`)
  if (taille(path.dirname(f)) + Number(r.headers.get('content-length') || 0) > MAX_CACHE) { await r.body.cancel(); throw new Error('cache plein (1,5 Go)') }
  await new Promise((ok, ko) => pipeline(Readable.fromWeb(r.body), fs.createWriteStream(f + '.tmp'), e => e ? ko(e) : ok())); fs.renameSync(f + '.tmp', f); return true
}

// lecture en flux, ligne à ligne, sans rien décompresser sur le disque
async function lignes(source, decompresser, voir) {
  let erreur, reste = ''; const flux = pipeline(source, decompresser, e => { erreur = e }); flux.setEncoding('utf8')
  for await (const bloc of flux) { const L = (reste + bloc).split('\n'); reste = L.pop(); for (const l of L) voir(l) }
  if (erreur) throw erreur; if (reste) voir(reste)
}
export const gz = (f, voir) => lignes(fs.createReadStream(f), zlib.createGunzip(), voir)
// un fichier d'une archive zip, repéré par le répertoire central
function zip(f, nom, voir) {
  const fd = fs.openSync(f, 'r'), lire = (pos, n) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, pos); return b }
  try {
    const total = fs.fstatSync(fd).size, fin = lire(Math.max(0, total - 65558), Math.min(total, 65558)), i = fin.lastIndexOf('PK\x05\x06'); if (i < 0) throw new Error(`Archive illisible : ${f}`)
    const rep = lire(fin.readUInt32LE(i + 16), fin.readUInt32LE(i + 12))
    for (let p = 0; p < rep.length; p += 46 + rep.readUInt16LE(p + 28) + rep.readUInt16LE(p + 30) + rep.readUInt16LE(p + 32)) {
      if (rep.toString('utf8', p + 46, p + 46 + rep.readUInt16LE(p + 28)) !== nom) continue
      const n = rep.readUInt32LE(p + 20), o = rep.readUInt32LE(p + 42), h = lire(o, 30), debut = o + 30 + h.readUInt16LE(26) + h.readUInt16LE(28)
      return lignes(fs.createReadStream(f, { start: debut, end: debut + n - 1 }), rep.readUInt16LE(p + 10) ? zlib.createInflateRaw() : new PassThrough(), voir)
    }
    throw new Error(`${nom} absent de ${f}`)
  } finally { fs.closeSync(fd) }
}

// centres approximatifs [lat, lon] ; pour un pays absent d'ici, la capitale
const CENTRES = { FR: [46.6, 2.4], DE: [51.2, 10.4], AT: [47.6, 14.1], BE: [50.6, 4.6], CH: [46.8, 8.2], LU: [49.8, 6.1], NL: [52.2, 5.3], GB: [54, -2.5], IE: [53.2, -8], ES: [40.2, -3.6], PT: [39.6, -8], IT: [42.8, 12.8], GR: [39, 22], PL: [52.1, 19.4], CZ: [49.8, 15.5], SK: [48.7, 19.5], HU: [47.2, 19.4], RO: [45.9, 25], BG: [42.7, 25.3], RS: [44.2, 20.8], HR: [45.1, 15.5], DK: [56, 9.5], SE: [62, 15], NO: [61, 9], FI: [64, 26], IS: [65, -18.6], RU: [56, 38], UA: [49, 32], LT: [55.2, 23.9], LV: [56.9, 25], EE: [58.7, 25.5], TR: [39, 35], LB: [33.9, 35.9], SY: [35, 38.5], IL: [31.4, 35], EG: [26.8, 30], MA: [31.8, -7.1], DZ: [28, 2.6], TN: [34, 9.6], SN: [14.5, -14.5], CI: [7.5, -5.5], CM: [5.7, 12.7], CG: [-0.7, 15.6], CD: [-2.9, 23.6], GA: [-0.6, 11.6], MG: [-19.4, 46.7], MU: [-20.3, 57.6], ZA: [-29, 25], US: [39.8, -98.6], CA: [56, -106], MX: [23.6, -102.5], BR: [-10.8, -52.9], AR: [-34, -64], CL: [-35.7, -71.5], PE: [-9.2, -75], CO: [4, -73], VE: [7, -66], HT: [19, -72.4], CU: [21.5, -79], CN: [35.9, 104.2], JP: [36.5, 138], IN: [22, 79], VN: [16, 107.8], KH: [12.6, 105], LA: [18.2, 103.9], TH: [15, 101], SG: [1.35, 103.82], ID: [-2.5, 118], AU: [-25.3, 133.8], NZ: [-41.5, 172.8] }
export const ALIAS = { angleterre: 'GB', ecosse: 'GB', 'pays de galles': 'GB', 'grande bretagne': 'GB', hollande: 'NL', usa: 'US', 'etats unis d amerique': 'US', 'ile maurice': 'MU', vietnam: 'VN', indochine: 'VN', birmanie: 'MM', 'republique tcheque': 'CZ', russie: 'RU', 'cote d ivoire': 'CI' }
// ces « pays » sont des départements d'outre-mer : on les cherche parmi les communes françaises
const OUTREMER = { france: null, guadeloupe: '971', martinique: '972', guyane: '973', 'la reunion': '974', reunion: '974', mayotte: '976' }
const OUTREMER_ISO = { GP: 'guadeloupe', MQ: 'martinique', GF: 'guyane', RE: 'reunion', YT: 'mayotte' }
export const NOM_PAYS = new Intl.DisplayNames(['fr'], { type: 'region' })
const ANCIENS_DEPTS = { 75: ['92', '93', '94'], 78: ['91', '92', '93', '94', '95'], 20: ['2A', '2B'] }
const ARRONDISSEMENTS = { 75056: [75100, 20], 69123: [69380, 9], 13055: [13200, 16] }
export const inseeCommune = c => { for (const [k, [base, n]] of Object.entries(ARRONDISSEMENTS)) if (c > base && c <= base + n) return k; return c }
const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111
// le point de la liste le plus proche du milieu : il reste sur la voie
function milieu(L) {
  const m = { lat: L.reduce((s, p) => s + p.lat, 0) / L.length, lon: L.reduce((s, p) => s + p.lon, 0) / L.length }
  return L.reduce((a, b) => km(b, m) < km(a, m) ? b : a)
}
const point = (p, precision, ville) => { const k = precision === 'adresse' || precision === 'rue' ? 1e5 : 1e4; return { lat: Math.round(p.lat * k) / k, lon: Math.round(p.lon * k) / k, precision, ville } }
const groupes = (L, f) => L.reduce((m, x) => (m.get(f(x))?.push(x) || m.set(f(x), [x]), m), new Map())

function codeDept(dept, cp) {
  const d = String(dept ?? '').trim().toUpperCase(), m = d.match(/^(\d{1,3}|2[AB])$/)
  if (m) return m[1].padStart(2, '0')
  return /^\d{5}$/.test(cp || '') ? (cp >= '97' ? cp.slice(0, 3) : cp >= '20000' && cp < '21000' ? '20' : cp.slice(0, 2)) : null
}
// ce que l'on cherche, débarrassé des parenthèses, du cedex et de l'arrondissement
function preparer(e) {
  let ville = String(e.ville ?? '').trim(), arr = null, dept = e.dept
  ville = ville.replace(/\((\d{2,3}|2[AB])\)/i, (_, d) => { dept ||= d; return '' }).replace(/\([^)]*\)/g, '').replace(/\s+cedex.*$/i, '').trim()
  const a = ville.match(/^(paris|lyon|marseille)\s*[-, ]?\s*(\d{1,2}|[ivx]+)\s*(e|er|ème|eme)?(\s+arr.*)?$/i)
  if (a) { ville = a[1]; const r = { i: 1, v: 5, x: 10 }, t = a[2].toLowerCase(); arr = /\d/.test(t) ? +t : [...t].reduce((s, c, i) => s + (r[c] < r[t[i + 1]] ? -r[c] : r[c]), 0) }
  let cp = String(e.cp ?? '').replace(/\s/g, ''); if (!/^\d{5}$/.test(cp)) cp = null
  if (!arr && cp && /^(paris|lyon|marseille)$/i.test(ville)) arr = cp === '75116' ? 16 : +cp.slice(3) || null
  let numero = String(e.numero ?? '').trim(), voie = String(e.voie ?? '').trim()
  if (!numero) voie = voie.replace(/^(\d+\s*(?:bis|ter|quater)?)\s*,?\s+/i, (_, n) => { numero = n; return '' })
  const n = numero.toLowerCase().match(/^(\d+)\s*(bis|ter|quater|[a-z](?![a-z]))?/)
  // pays : un code ISO (« DE ») ou un nom français
  const brut = String(e.pays ?? '').trim(), code = /^[a-z]{2}$/i.test(brut) ? brut.toUpperCase() : null
  const p = code ? (code === 'FR' ? 'france' : OUTREMER_ISO[code] || code) : normaliser(brut), outremer = OUTREMER[p]
  if (outremer) dept ||= outremer
  return { ville, arr, cp, dept: codeDept(dept, cp), voie, lieudit: String(e.lieudit ?? '').trim(), numero: n ? n[1] : null, rep: n?.[2] || '', pays: !p || p in OUTREMER ? null : p }
}

// la règle des homonymes
export function departager(L, { cp, dept }) {
  if (!L.length) return null
  let C = cp ? L.filter(c => c.codesPostaux?.includes(cp)) : []
  if (!C.length && dept) { C = L.filter(c => c.codeDepartement === dept); if (!C.length) C = L.filter(c => ANCIENS_DEPTS[dept]?.includes(c.codeDepartement)); if (!C.length) return null }
  const T = [...(C.length ? C : L)].sort((a, b) => (b.population || 0) - (a.population || 0))
  return T.length === 1 || (T[0].population >= 2000 && T[0].population >= 10 * (T[1].population || 0)) ? T[0] : null
}

export async function situer(entrees, { cache, dire = () => {}, telecharger = telechargerFichier } = {}) {
  fs.mkdirSync(cache, { recursive: true })
  const chemin = n => path.join(cache, n)
  const obtenir = async (nom, url) => {
    if (fs.existsSync(chemin(nom))) return true
    dire(`Téléchargement : ${nom}`)
    try { return await telecharger(url, chemin(nom)) !== false && fs.existsSync(chemin(nom)) } catch (e) { dire(`${nom} : ${e.message}`); return false }
  }
  // quatre à la fois au plus
  const tous = async L => { const file = [...L], res = {}; await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = file.shift());) res[x[0]] = await obtenir(...x) })); return res }
  const base = await tous(Object.entries(SOURCES))
  for (const n of Object.keys(SOURCES)) if (!base[n]) throw new Error(`Base indisponible : ${n}`)

  const communes = JSON.parse(fs.readFileSync(chemin('communes.json'), 'utf8')).filter(c => c.centre).map(c => ({ ...c, lat: c.centre.coordinates[1], lon: c.centre.coordinates[0] }))
  const parNom = groupes(communes, c => normaliser(c.nom)), parCode = new Map(communes.map(c => [c.code, c]))
  const pays = new Map(Object.entries(ALIAS)), capitales = {}
  for (const l of fs.readFileSync(chemin('countryInfo.txt'), 'utf8').split('\n')) {
    if (!l || l.startsWith('#')) continue
    const c = l.split('\t'); capitales[c[0]] = normaliser(c[5])
    for (const n of [c[4], NOM_PAYS.of(c[0])]) if (!pays.has(normaliser(n))) pays.set(normaliser(n), c[0])
  }
  const E = entrees.map(e => {
    const x = { e, ...preparer(e) }; x.iso = x.pays ? (x.pays in capitales ? x.pays : pays.get(x.pays)) : null
    if (e.confiance === 'inconnue' && !x.ville && !String(e.pays ?? '').trim()) x.raison = 'lieu non reconnu'
    else if (x.pays && !x.iso) x.raison = 'pays inconnu'
    else if (x.iso === 'FR') x.iso = null
    return x
  })
  const france = E.filter(x => !x.raison && !x.iso), ailleurs = E.filter(x => !x.raison && x.iso)

  // hameaux, anciennes communes et lieux-dits de GeoNames : seulement les noms dont on a besoin
  const voulus = new Set()
  for (const x of france) { if (x.ville && !departager(parNom.get(normaliser(x.ville)) || [], x)) voulus.add(cle(x.ville)); for (const t of [x.lieudit, x.voie]) if (t) voulus.add(cle(t)) }
  const geo = new Map()
  if (voulus.size) await zip(chemin('FR.zip'), 'FR.txt', l => {
    const c = l.split('\t'), fort = [c[1], c[2]], noms = c[6] === 'P' || c[7]?.startsWith('ADM4') ? [...fort, ...c[3].split(',')] : fort
    let p; for (const k of new Set(noms.map(cle))) if (voulus.has(k)) { p ??= { nom: c[1], lat: +c[4], lon: +c[5], classe: c[6], code: c[7], dept: c[11], insee: inseeCommune(c[13]), pop: +c[14] }; geo.get(k)?.push(p) || geo.set(k, [p]) }
  })

  // la commune de chaque lieu français
  for (const x of france) {
    if (x.ville) {
      const L = parNom.get(normaliser(x.ville))
      if (L) x.commune = departager(L, x)
      // aucune de ce nom là où on l'attend : ancienne commune ou hameau donné comme ville
      const absente = !L || (x.dept && !L.some(c => c.codeDepartement === x.dept || ANCIENS_DEPTS[x.dept]?.includes(c.codeDepartement)))
      if (!x.commune && !absente) x.raison = `commune ambiguë (${L.length} homonymes)`
      else if (!x.commune) {
        let G = (geo.get(cle(x.ville)) || []).filter(p => (p.classe === 'P' || p.code.startsWith('ADM4')) && parCode.has(p.insee))
        if (x.dept) G = G.filter(p => p.dept === x.dept || ANCIENS_DEPTS[x.dept]?.includes(p.dept))
        const c = departager([...new Set(G.map(p => p.insee))].map(i => parCode.get(i)), x)
        if (c) { const P = G.filter(p => p.insee === c.code); x.commune = c; x.ancien = cle(x.ville); x.repere = { ...(P.find(p => p.classe === 'P') || P[0]), precision: P.some(p => p.code.startsWith('ADM4')) ? 'commune' : 'lieu-dit' } }
        else if (L?.length === 1 && !G.length) x.commune = L[0]
        // nom mal écrit, mais code postal d'une seule commune
        else if (!L && !G.length && x.cp && communes.filter(c => c.codesPostaux?.includes(x.cp)).length === 1) x.commune = communes.find(c => c.codesPostaux?.includes(x.cp))
        else x.raison = G.length ? 'nom ambigu (plusieurs communes)' : L ? `aucune commune de ce nom dans le département ${x.dept}` : 'commune introuvable'
      }
    } else if (x.cp) {
      const L = communes.filter(c => c.codesPostaux?.includes(x.cp)); if (L.length === 1) x.commune = L[0]
    }
  }

  // BAN : les départements où une entrée a une voie
  const depts = [...new Set(france.filter(x => x.commune && x.voie).map(x => x.commune.codeDepartement))].sort()
  const present = await tous(depts.flatMap(d => [`adresses-${d}.csv.gz`, `lieux-dits-${d}-beta.csv.gz`]).map(n => [n, BAN + n]))
  for (const d of depts) {
    const X = france.filter(x => x.commune?.codeDepartement === d), A = new Map(), D = new Map()
    for (const x of X) for (const t of [x.voie, x.lieudit, x.ancien && x.ville]) if (t) { A.set(x.commune.code + '|' + cle(t), []); D.set(x.commune.code + '|' + cle(t), []) }
    const codes = new Set(X.map(x => x.commune.code)), cles = new Map(), k = n => cles.get(n) ?? cles.set(n, cle(n)).get(n)
    const lire = async (nom, voir) => {
      if (!present[nom]) return
      let col
      try { await gz(chemin(nom), l => { const c = l.replace(/\r$/, '').split(';'); if (!col) { col = Object.fromEntries(c.map((n, i) => [n, i])); return } const insee = inseeCommune(c[col.code_insee]); if (codes.has(insee)) voir(n => c[col[n]] || '', insee) }) } catch (e) { dire(`${nom} illisible, à supprimer : ${e.message}`) }
    }
    dire(`BAN ${d}`)
    await lire(`adresses-${d}.csv.gz`, (v, insee) => {
      let p
      for (const n of new Set([v('nom_voie'), v('nom_afnor'), v('alias'), v('nom_ld')])) {
        const L = n && A.get(insee + '|' + k(n)); if (!L) continue
        p ??= { lat: +v('lat'), lon: +v('lon'), numero: v('numero'), rep: v('rep').toLowerCase(), cp: v('code_postal'), arr: v('code_insee'), ancienne: v('nom_ancienne_commune'), voie: false }
        if (p.lat && L.at(-1) !== p) L.push(p)
      }
    })
    await lire(`lieux-dits-${d}-beta.csv.gz`, (v, insee) => { const n = v('nom_lieu_dit') || v('nom_ld'), L = n && D.get(insee + '|' + k(n)); if (L && +v('lat')) L.push({ lat: +v('lat'), lon: +v('lon') }) })
    for (const x of X) { x.ban = t => A.get(x.commune.code + '|' + cle(t)) || []; x.dits = t => D.get(x.commune.code + '|' + cle(t)) || [] }
  }

  const rue = x => {
    let L = x.ban?.(x.voie) || []
    const garder = f => { const F = L.filter(f); if (F.length) L = F }
    if (!L.length) return null
    if (x.ancien) garder(p => cle(p.ancienne) === x.ancien)
    if (x.cp) garder(p => p.cp === x.cp)
    if (x.arr && ARRONDISSEMENTS[x.commune.code]) garder(p => +p.arr === ARRONDISSEMENTS[x.commune.code][0] + x.arr)
    // deux voies du même nom dans d'anciennes communes d'une commune fusionnée : on ne choisit pas
    const M = [...groupes(L, p => p.ancienne).values()].map(milieu); if (M.some(a => km(a, M[0]) > 2)) return null
    let N = x.numero ? L.filter(p => p.numero === x.numero) : []
    if (N.length) { const R = N.filter(p => p.rep === x.rep); return point(milieu(R.length ? R : N), 'adresse', x.commune.nom) }
    return point(milieu(L), 'rue', x.commune.nom)
  }
  const lieudit = (x, t) => {
    if (!t) return null
    const c = x.commune, direct = x.dits?.(t) || [], voies = x.ban?.(t) || []
    if (direct.length) return point(milieu(direct), 'lieu-dit', c.nom)
    if (voies.length) return point(milieu(voies), 'lieu-dit', c.nom)
    const G = (geo.get(cle(t)) || []).filter(p => p.classe !== 'A' && p.dept === c.codeDepartement && (p.insee === c.code || km(p, c) < 6))
    const P = G.filter(p => p.insee === c.code), R = P.length ? P : G
    return R.length && R.every(p => km(p, R[0]) < 3) ? point(R.find(p => p.classe === 'P') || R[0], 'lieu-dit', c.nom) : null
  }
  // une ancienne commune garde le nom que la famille connaît, suivi de la commune actuelle
  const nomDe = x => x.repere && !normaliser(x.commune.nom).endsWith(normaliser(x.ville)) ? `${x.repere.nom} (${x.commune.nom})` : x.commune.nom
  const centre = x => {
    // un point au milieu de la France tromperait plus qu'il n'aiderait
    if (!x.iso) return null
    const iso = x.iso, p = CENTRES[iso] ? { lat: CENTRES[iso][0], lon: CENTRES[iso][1] } : x.capitale
    return p ? point(p, 'pays', NOM_PAYS.of(iso)) : null
  }

  // étranger : les villes de cities500, par leur nom puis par leurs autres noms (« Londres », « Genève »)
  if (ailleurs.length) {
    const V = new Map()
    for (const x of ailleurs) { if (x.ville) V.set(x.iso + '|' + normaliser(x.ville), [[], []]); if (!CENTRES[x.iso]) V.set(x.iso + '|' + capitales[x.iso], [[], []]) }
    const isos = new Set(ailleurs.map(x => x.iso))
    await zip(chemin('cities500.zip'), 'cities500.txt', l => {
      const c = l.split('\t'); if (!isos.has(c[8])) return
      const p = { lat: +c[4], lon: +c[5], population: +c[14] }, forts = new Set([c[1], c[2]].map(normaliser))
      for (const n of forts) V.get(c[8] + '|' + n)?.[0].push(p)
      for (const n of new Set(c[3].split(',').map(normaliser))) if (n && !forts.has(n)) V.get(c[8] + '|' + n)?.[1].push(p)
    })
    const choisir = k => { const [a, b] = V.get(k) || [[], []]; return departager(a.length ? a : b, {}) }
    for (const x of ailleurs) {
      if (!CENTRES[x.iso]) x.capitale = choisir(x.iso + '|' + capitales[x.iso])
      const v = x.ville && choisir(x.iso + '|' + normaliser(x.ville))
      x.gps = v ? point(v, 'commune', `${x.ville}, ${NOM_PAYS.of(x.iso)}`) : centre(x)
    }
  }

  for (const x of france) {
    if (x.commune) {
      x.gps = (x.voie && rue(x)) || lieudit(x, x.lieudit) || lieudit(x, x.voie) || point(x.repere || x.commune, x.repere?.precision || 'commune', nomDe(x))
    } else if (!x.ville && !x.raison) {
      const G = x.lieudit ? (geo.get(cle(x.lieudit)) || []).filter(p => p.classe !== 'A' && parCode.has(p.insee) && (!x.dept || p.dept === x.dept)) : []
      if (G.length && G.every(p => km(p, G[0]) < 3)) x.gps = point(G[0], 'lieu-dit', parCode.get(G[0].insee).nom)
      else if (String(x.e.pays ?? '').trim()) x.gps = centre(x)
      else x.raison = x.lieudit ? 'lieu-dit sans commune, introuvable ou ambigu' : 'ni commune ni pays'
    }
  }
  return E.map(x => x.gps ? { texte: x.e.texte, gps: x.gps } : { texte: x.e.texte, gps: null, raison: x.raison || 'introuvable' })
}
