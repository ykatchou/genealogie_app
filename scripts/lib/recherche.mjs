// Aide à la saisie des lieux : propose des communes et des rues, écrites de la façon que la carte sait placer. Mêmes bases hors ligne que geocodage.mjs.
import fs from 'node:fs'
import path from 'node:path'
import { normaliser, cle, departager, situer, gz, inseeCommune, telechargerFichier, SOURCES, BAN } from './geocodage.mjs'
import { interpreter, VOIE } from './lieux.mjs'

const commence = (mots, q) => q.every((m, i) => i < q.length - 1 ? mots.includes(m) : mots.some(x => x.startsWith(m)))
export function ouvrirRecherche(cache, { telecharger = telechargerFichier } = {}) {
  let communes; const rues = new Map() // commune => ses voies ; les 30 dernières
  const obtenir = async (nom, url) => { const f = path.join(cache, nom); if (!fs.existsSync(f)) { fs.mkdirSync(cache, { recursive: true }); if (await telecharger(url, f) === false) return null } return f }
  const lireCommunes = async () => communes ??= JSON.parse(fs.readFileSync(await obtenir('communes.json', SOURCES['communes.json']), 'utf8')).filter(c => c.centre).map(c => ({ ...c, cle: normaliser(c.nom) })).sort((a, b) => (b.population || 0) - (a.population || 0))
  // voies des communes demandées (même département), en une seule lecture du fichier
  async function lireRues(C) {
    const manque = C.filter(c => !rues.has(c.code)); if (manque.length) {
      const d = manque[0].codeDepartement, f = await obtenir(`adresses-${d}.csv.gz`, `${BAN}adresses-${d}.csv.gz`), N = new Map(manque.map(c => [c.code, new Map()])); let col
      if (f) await gz(f, l => {
        const c = l.replace(/\r$/, '').split(';'); if (!col) { col = Object.fromEntries(c.map((n, i) => [n, i])); return }
        const V = N.get(inseeCommune(c[col.code_insee])), nom = c[col.nom_voie]; if (!V || !nom) return
        const k = nom + '|' + c[col.code_postal]; let v = V.get(k); if (!v) V.set(k, v = { nom, cp: c[col.code_postal], mots: cle(nom).split(' '), numeros: new Set() }); v.numeros.add(c[col.numero] + (c[col.rep] || '').toLowerCase())
      })
      for (const [k, V] of N) rues.set(k, [...V.values()]); while (rues.size > 30) rues.delete(rues.keys().next().value)
    }
    return C.flatMap(c => (rues.get(c.code) || []).map(v => ({ ...v, commune: c })))
  }
  const parNom = (L, t) => { const q = normaliser(t); if (!q) return []; const a = L.filter(c => c.cle === q), b = L.filter(c => c.cle !== q && c.cle.startsWith(q)); return [...a, ...b, ...(a.length + b.length < 4 && q.length > 2 ? L.filter(c => !c.cle.startsWith(q) && c.cle.includes(' ' + q)) : [])] }
  // « 12 rue des Lilas Rennes » : où finit la rue, où commence la ville ?
  function decouper(L, t) {
    const m = t.match(/^(.*?)[\s,]*\b(\d{5})\b[\s,]*(.*)$/); if (m) { const C = L.filter(c => c.codesPostaux?.includes(m[2])); return [{ rue: m[1], cp: m[2], C: m[3].trim() ? parNom(C, m[3]) : C }] }
    const i = t.lastIndexOf(','); if (i > 0) return [{ rue: t.slice(0, i), C: parNom(L, t.slice(i + 1)) }]
    if (!VOIE.test(t)) return [{ rue: '', C: parNom(L, t) }]
    const mots = t.trim().split(/\s+/), R = []; for (let n = Math.min(6, mots.length - 2); n > 0; n--) { const v = normaliser(mots.slice(-n).join(' ')), C = L.filter(c => c.cle === v); if (C.length) R.push({ rue: mots.slice(0, -n).join(' '), C }) }
    return R
  }
  async function proposer(texte, avecRue = true) {
    const L = await lireCommunes(), t = String(texte).trim(); if (normaliser(t).length < 2) return { propositions: [] }
    if (!avecRue) return { propositions: parNom(L, t.replace(/\s*\(.*$/, '').replace(/^\d{5}\s*/, '')).slice(0, 8).map(c => { const seul = departager(L.filter(x => x.cle === c.cle), {}) === c; return { valeur: seul ? c.nom : `${c.nom} (${c.codeDepartement})`, detail: `${c.codesPostaux?.[0] || c.codeDepartement}` } }) }
    const essais = decouper(L, t); let villes = []
    for (const { rue, cp, C } of essais) {
      const n = rue.match(/^[^\d]*?(\d+)\s*(bis|ter|quater|[a-d])?\b[\s,]*(.*)$/i), numero = n ? n[1] + (n[2] ? ' ' + n[2].toLowerCase() : '') : '', q = cle(n ? n[3] : rue).split(' ').filter(Boolean)
      if (!q.length || !C.length) { villes = villes.length ? villes : C.map(c => ({ valeur: `${cp || c.codesPostaux?.[0] || ''} ${c.nom}`.trim(), detail: 'commune, sans la rue' })); continue }
      const V = (await lireRues(C.filter(c => c.codeDepartement === C[0].codeDepartement).slice(0, 6))).filter(v => (!cp || v.cp === cp) && commence(v.mots, q))
      V.sort((a, b) => a.mots.length - b.mots.length || a.nom.localeCompare(b.nom, 'fr'))
      if (V.length) return { propositions: V.slice(0, 8).map(v => { const la = numero && v.numeros.has(numero.replace(' ', '')); return { valeur: `${numero ? numero + ' ' : ''}${v.nom}, ${v.cp} ${v.commune.nom}`, detail: numero ? la ? 'numéro trouvé' : 'numéro inconnu dans cette rue' : 'ajoutez le numéro', bon: !!la } }).sort((a, b) => b.bon - a.bon) }
      villes = C.map(c => ({ valeur: `${rue.replace(/[\s,]+$/, '')}, ${cp || c.codesPostaux?.[0]} ${c.nom}`, detail: 'rue non trouvée dans cette commune' }))
    }
    return { propositions: villes.slice(0, 8), ...(!villes.length && VOIE.test(t) && { aide: 'Ajoutez la ville ou le code postal.' }) }
  }
  // exactement le calcul fait après l'enregistrement
  const verifier = async texte => (await situer([interpreter(texte)], { cache, telecharger }))[0]
  // les lieux nouveaux des fiches, tous ensemble
  const placer = textes => situer(textes.map(interpreter), { cache, telecharger, dire: m => console.error(m) })
  return { proposer, verifier, placer }
}
