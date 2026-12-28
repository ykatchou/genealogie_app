// Coordonnées GPS des lieux : commun/lieux.json donne la position de chaque libellé déjà rencontré (null : introuvable), et elle seule est écrite.
// « gps » est posé à la lecture à côté de chaque lieu et de chaque adresse : corriger la table corrige toutes les fiches.
import fs from 'node:fs'
import * as gx from '../../src/gedcomx.js'
import { json, ecrire } from './rangement.mjs'
import { ALIAS, NOM_PAYS, normaliser } from './geocodage.mjs'
export const lireLieux = f => fs.existsSync(f) ? gx.lireLieux(json(f)) : {}
export const ecrireLieux = (f, T) => ecrire(f, gx.versLieux(T))
const connu = (T, t) => Object.hasOwn(T, t)
// pose, corrige ou retire « gps » d'après le libellé ; un libellé encore jamais situé garde ce qu'il a
const situe = (T, x, cle) => {
  const t = x?.[cle]; if (!x) return x; const { gps, ...reste } = x; if (!t) return reste
  if (!connu(T, t)) return x; return T[t] ? { ...reste, gps: T[t] } : reste
}
export function completerPersonne(T, p) {
  const r = { ...p }; for (const k of ['naissance', 'deces', 'bapteme', 'sepulture']) if (p[k]) r[k] = situe(T, p[k], 'lieu')
  if (p.residences) r.residences = p.residences.map(x => situe(T, x, 'lieu')); if (p.contact?.adresses) r.contact = { ...p.contact, adresses: p.contact.adresses.map(x => situe(T, x, 'valeur')) }
  return r
}
export function completerUnion(T, u) { const r = { ...u }; for (const k of ['mariage', 'divorce']) if (u[k]) r[k] = situe(T, u[k], 'lieu'); return r }
export const completer = (T, op) => ['personne', 'fusion'].includes(op.type) && op.valeur ? { ...op, valeur: completerPersonne(T, op.valeur) } : op.type === 'union' && op.valeur ? { ...op, valeur: completerUnion(T, op.valeur) } : op
// tous les libellés de lieux des fiches et des mariages
export function libelles(d) {
  const L = new Set(), mettre = t => t && L.add(t)
  for (const p of Object.values(d.personnes)) { for (const k of ['naissance', 'deces', 'bapteme', 'sepulture']) mettre(p[k]?.lieu); p.residences?.forEach(x => mettre(x.lieu)); p.contact?.adresses?.forEach(x => mettre(x.valeur)) }
  for (const u of d.graphe.unions) { mettre(u.mariage?.lieu); mettre(u.divorce?.lieu) }
  return [...L]
}
// Lecture d'un nouveau libellé : « 12 rue X, 35000 Rennes », « 12 rue X, Rennes », « Bâtiment B, 12 rue X, 35000 Rennes », « Rennes (35) », « Londres, Angleterre », « Paris 14e », « Rennes »
export const VOIE = /^\s*(\d+\s*(bis|ter|quater|[a-d]\b)?[\s,]+)?(r|rue|av|ave|avenue|bd|bld|bvd|boulevard|pl|place|ch|che|chemin|rte|route|imp|impasse|all|allée|allee|qu|quai|sq|square|cours|passage|ruelle|sentier|villa|cité|cite|résidence|residence|lotissement|faubourg|fg|promenade|esplanade|rond-point|hameau|voie|sente|venelle|montée|traverse)\b\.?\s/i
const PAYS = new Set(Object.keys(ALIAS)); for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b), n = NOM_PAYS.of(c); if (n !== c) PAYS.add(normaliser(n)) }
// la partie qui nomme la voie, sans bâtiment, étage ni résidence ; à défaut de voie, un nom de maison et un lieu-dit
const RUE = '(?:rue|avenue|av|boulevard|bd|bld|place|pl|chemin|route|rte|impasse|imp|all[ée]e|quai|square|cours|passage|ruelle|sentier|venelle|promenade|esplanade|canal|faubourg)\\b\\.?', NUMEROTEE = new RegExp(`(?:^|[\\s,:])(\\d+\\s*(?:bis|ter|quater|[a-d](?=[\\s,]))?)\\s*,?\\s*(${RUE}\\s*[^,]+)`, 'i'), NOMMEE = new RegExp(`(?:^|[\\s,:])(${RUE}\\s*[^,]+)`, 'i')
function lireVoie(t) {
  t = t.replace(/\b(?:C\.?\s?S\.?|B\.?\s?P\.?)\s*\d+\b/gi, ''); const m = t.match(NUMEROTEE), n = !m && t.match(NOMMEE); if (m) return { numero: m[1].trim(), voie: m[2].trim() }; if (n) return { numero: null, voie: n[1].trim() }
  const L = t.split(',').map(s => s.trim()).filter(Boolean), s = L.find(s => /^\d+\s*(bis|ter|quater)?\s+\D/i.test(s)) || (L.length > 1 && /^\d+$/.test(L[0]) ? L[0] + ' ' + L[1] : L[0] || ''), v = s.match(/^(\d+\s*(?:bis|ter|quater|[a-d]\b)?)?[\s,]*(.*)$/i)
  return { numero: v[1]?.trim() || null, voie: v[2].replace(/^[\s,.-]+|[\s,.-]+$/g, '') || null, ...(L.length > 1 && /^\D+$/.test(L.at(-1)) && L.at(-1) !== s && { lieudit: L.at(-1) }) }
}
export function interpreter(texte) {
  const E = { texte, numero: null, voie: null, lieudit: null, ville: null, cp: null, dept: null, pays: null, confiance: 'probable' }, propre = s => s.replace(/^[\s,.-]+|[\s,.-]+$/g, '') || null
  let t = texte.trim(), m = t.match(/^(.+?)(?:\s*,\s*([^,()]+)|\s*\(([^()\d]+)\))$/), p = m && normaliser(m[2] || m[3])
  if (PAYS.has(normaliser(t)) && normaliser(t) !== 'france') { E.pays = t; return E }
  if (p && PAYS.has(p)) { t = m[1]; if (p !== 'france') { E.pays = (m[2] || m[3]).trim(); E.ville = propre(t.split(',').at(-1).replace(/\b[A-Z]{0,2}-?\d{4,6}\b/g, '')); return E } }
  m = t.match(/^(.*)(?:^|[\s,])(\d{5})\b[\s,]*(\D.*)$/); if (m) { E.cp = m[2]; E.ville = propre(m[3]); return Object.assign(E, lireVoie(m[1])) }
  m = t.match(/^(.*\D)[\s,]+(\d{5})$/); if (m) { E.cp = m[2]; t = m[1].replace(/[\s,]+$/, '') } // code postal après la ville
  m = !E.cp && t.match(/^(.+?)\s*\((\d{2,3}|2[AB]|\d{5})\)\s*$/i); if (m) { m[2].length === 5 ? E.cp = m[2] : E.dept = m[2]; t = m[1] }
  // une voie, puis la ville après la dernière virgule
  const i = t.lastIndexOf(','); if (i > 0 && t.slice(0, i).split(',').some(s => VOIE.test(s + ' ') || /^\s*\d+\s*$/.test(s)) && !VOIE.test(t.slice(i + 1) + ' ')) { Object.assign(E, lireVoie(t.slice(0, i))); t = t.slice(i + 1) }
  if (/\d/.test(t) && !/^\s*(paris|lyon|marseille)\s*,?\s*\d{1,2}\s*(e|er|ème|eme)?\s*$/i.test(t)) { if (!E.cp && !E.dept && !E.voie) E.confiance = 'inconnue'; else E.ville = propre(t) } else E.ville = propre(t)
  return E
}
