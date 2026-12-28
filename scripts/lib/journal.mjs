// Journal des modifications : commun/journal.jsonl, une ligne par version, jamais réécrite.
// Chaque ligne porte l'empreinte de la précédente : retoucher ou supprimer une ligne se voit.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { canon } from '../../src/operations.js'
const sha = t => crypto.createHash('sha256').update(t).digest('hex')
// empreinte des données : dit si quelqu'un a modifié les fichiers sans passer par le site
export const empreinte = d => sha(canon([d.personnes, d.graphe, d.evenements, d.memoires, d.photos]))
export const moi = () => { if (process.env.AUTEUR) return process.env.AUTEUR; try { return execFileSync('git', ['config', 'user.name'], { encoding: 'utf8' }).trim() || 'inconnu' } catch { return 'inconnu' } }

export const lire = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
export function verifierJournal(L) {
  let precedent = ''; L.forEach((e, i) => { const { sceau, ...reste } = e; if (e.version !== i + 1 || e.precedent !== precedent || sha(JSON.stringify(reste)) !== sceau) throw new Error(`Journal altéré à la ligne ${i + 1}`); precedent = sceau })
}
export function ajouter(f, entree) {
  const L = lire(f); verifierJournal(L); const e = { version: L.length + 1, date: new Date().toISOString(), ...entree, precedent: L.at(-1)?.sceau || '' }; e.sceau = sha(JSON.stringify(e))
  fs.appendFileSync(f, JSON.stringify(e) + '\n'); return e
}
// À appeler avant d'écrire : crée la version 1, ou note une modification faite directement dans les fichiers
export function rattraper(f, d) {
  const L = lire(f), etat = empreinte(d); verifierJournal(L)
  if (!L.length) return ajouter(f, { auteur: moi(), origine: 'état initial', operations: [], etat })
  if (L.at(-1).etat !== etat) return ajouter(f, { auteur: 'inconnu', origine: 'fichiers modifiés hors du site', operations: [], etat })
  return null
}
// L'état avant est relu dans les données, pas pris dans l'opération reçue
export function decrire(d, op) {
  const copie = x => x === undefined ? null : structuredClone(x), v = op.valeur
  if (op.type === 'photo') return { type: 'photo', id: op.fichier, avant: null, apres: { fichier: op.fichier, sha256: crypto.createHash('sha256').update(Buffer.from(op.base64, 'base64')).digest('hex') } }
  // la fiche retirée et ses unions sont gardées entières : on peut revenir en arrière
  if (op.type === 'fusion') return { type: 'fusion', id: op.id, avant: copie(d.personnes[v?.id]), apres: copie(v), retiree: copie(d.personnes[op.id]), unions: copie(d.graphe.unions.filter(u => [op.id, v?.id].some(i => u.conjoints.includes(i) || u.enfants.includes(i)))) }
  const L = { personne: () => d.personnes[v.id], union: () => d.graphe.unions.find(x => x.id === v.id), evenement: () => d.evenements.find(x => x.id === v.id), 'evenement-supprimer': () => d.evenements.find(x => x.id === op.id), album: () => d.photos?.find(x => x.id === v.id), 'question-supprimer': () => d.questions?.find(x => x.id === op.id) }
  return { type: op.type, id: v?.id ?? op.id, avant: copie(L[op.type]?.()), apres: copie(v) }
}
