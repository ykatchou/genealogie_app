// Journal des modifications : commun/journal.jsonl, une ligne par version, jamais réécrite.
// Chaque ligne porte l'empreinte de la précédente : retoucher ou supprimer une ligne se voit.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'
import { canon } from '../../src/operations.js'
import { lireLieux } from './lieux.mjs'
const sha = t => crypto.createHash('sha256').update(t).digest('hex')
// empreinte des données : dit si quelqu'un a modifié les fichiers sans passer par le site
export const empreinte = d => sha(canon([d.personnes, d.graphe, d.evenements, d.memoires, d.photos]))
// auteur d'une commande : AUTEUR (dans .env, par exemple), sinon le compte de l'ordinateur
export const moi = () => { if (process.env.AUTEUR) return process.env.AUTEUR; try { return os.userInfo().username || 'inconnu' } catch { return 'inconnu' } }

export const lire = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
export function verifierJournal(L) {
  let precedent = ''; L.forEach((e, i) => { const { sceau, ...reste } = e; if (e.version !== i + 1 || e.precedent !== precedent || sha(JSON.stringify(reste)) !== sceau) throw new Error(`Journal altéré à la ligne ${i + 1}`); precedent = sceau })
}
// Copie du dernier état connu, à côté du journal et hors des sauvegardes : elle donne l'avant et l'après d'un fichier modifié à la main.
// Un lieu introuvable n'a pas de position : il ne compte pas. La copie peut disparaître sans dommage : la modification suivante faite à la main serait alors notée sans détail.
const COPIE = f => path.join(path.dirname(f), '.etat.json.gz'), lieuxDe = f => Object.fromEntries(Object.entries(lireLieux(path.join(path.dirname(f), 'lieux.json'))).filter(([, g]) => g)), sansGps = (k, v) => k === 'gps' ? undefined : v
const PARTIES = { personne: d => d.personnes, union: d => parId(d.graphe.unions), arbres: d => ({ arbres: d.graphe.arbres }), evenement: d => parId(d.evenements), souvenir: d => parId(d.memoires), album: d => parId(d.photos), lieu: d => d.lieux }
const parId = L => Object.fromEntries((L || []).map(x => [x.id, x]))
const garder = (f, sceau, d, T) => { const c = COPIE(f), { personnes, graphe, evenements, memoires, photos } = d; fs.writeFileSync(c + '.tmp', zlib.gzipSync(JSON.stringify({ sceau, d: { personnes, graphe, evenements, memoires, photos, lieux: T } }, sansGps), { level: 1 }), { mode: 0o600 }); fs.renameSync(c + '.tmp', c) }
const copie = f => { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(COPIE(f)))) } catch { return null } }
export const ecartsLieux = (A, B) => [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(t => canon(A[t]) !== canon(B[t])).map(t => ({ type: 'lieu', id: t, avant: A[t] ?? null, apres: B[t] ?? null }))
function ecarts(a, b) {
  return Object.entries(PARTIES).flatMap(([type, lire]) => { const A = lire(a) || {}, B = lire(b) || {}; if (type === 'lieu') return ecartsLieux(A, B)
    return [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(i => canon(A[i]) !== canon(B[i])).map(i => ({ type: Object.hasOwn(B, i) ? type : type + '-supprimer', id: i, avant: A[i] ?? null, apres: B[i] ?? null })) })
}
// d : données après la modification ; l'état et les positions des lieux sont alors notés avec la version
export function ajouter(f, entree, d) {
  const L = lire(f), T = d && lieuxDe(f); verifierJournal(L); const e = { version: L.length + 1, date: new Date().toISOString(), ...entree, ...d && { etat: empreinte(d), lieux: sha(canon(T)) }, precedent: L.at(-1)?.sceau || '' }; e.sceau = sha(JSON.stringify(e))
  fs.appendFileSync(f, JSON.stringify(e) + '\n'); if (d) garder(f, e.sceau, d, T); return e
}
// À appeler avant d'écrire : crée la version 1, ou note une modification faite directement dans les fichiers
export function rattraper(f, d) {
  const L = lire(f), T = lieuxDe(f), der = L.at(-1), C = copie(f); verifierJournal(L)
  if (!der) return ajouter(f, { auteur: moi(), origine: 'état initial', operations: [] }, d)
  const connu = L.findLast(e => e.lieux)?.lieux, su = C?.sceau === der.sceau
  if (der.etat === empreinte(d) && (!connu || connu === sha(canon(T)))) { if (!su) garder(f, der.sceau, d, T); return null }
  const nu = JSON.parse(JSON.stringify({ ...d, lieux: T }, sansGps))
  return ajouter(f, { auteur: 'inconnu', origine: su ? 'fichiers modifiés hors du site' : 'fichiers modifiés hors du site, sans détail', operations: su ? ecarts(C.d, nu) : [] }, d)
}
// L'état avant est relu dans les données, pas pris dans l'opération reçue
export function decrire(d, op) {
  const copie = x => x === undefined ? null : structuredClone(x), v = op.valeur
  if (op.type === 'photo') return { type: 'photo', id: op.fichier, avant: null, apres: { fichier: op.fichier, sha256: crypto.createHash('sha256').update(Buffer.from(op.base64, 'base64')).digest('hex') } }
  // la fiche retirée et ses unions sont gardées entières : on peut revenir en arrière
  if (op.type === 'fusion') return { type: 'fusion', id: op.id, avant: copie(d.personnes[v?.id]), apres: copie(v), retiree: copie(d.personnes[op.id]), unions: copie(d.graphe.unions.filter(u => [op.id, v?.id].some(i => u.conjoints.includes(i) || u.enfants.includes(i)))) }
  // fiche entière, et photos d'album où elle était identifiée ; les fichiers eux-mêmes ne sont que dans les sauvegardes
  if (op.type === 'personne-supprimer') return { type: op.type, id: op.id, avant: copie(d.personnes[op.id]), apres: null, albums: (d.photos || []).flatMap(a => a.photos.filter(f => f.personnes.includes(op.id)).map(f => ({ album: a.id, fichier: f.fichier }))) }
  const L = { personne: () => d.personnes[v.id], union: () => d.graphe.unions.find(x => x.id === v.id), evenement: () => d.evenements.find(x => x.id === v.id), 'evenement-supprimer': () => d.evenements.find(x => x.id === op.id), album: () => d.photos?.find(x => x.id === v.id), 'question-supprimer': () => d.questions?.find(x => x.id === op.id) }
  return { type: op.type, id: v?.id ?? op.id, avant: copie(L[op.type]?.()), apres: copie(v) }
}
