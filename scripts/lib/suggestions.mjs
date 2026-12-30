// Modifications proposées par la famille : reglages/suggestions/<id>.json. Rien ne change dans les fiches tant qu'un éditeur n'a pas accepté.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { appliquer, validerTout } from '../../src/operations.js'
import { decrire } from './journal.mjs'
import { reprendre } from './reprise.mjs'
const ID = /^[0-9a-f-]{36}$/, MAX_ATTENTE = 200, MAX_OCTETS = 200e6, exiger = (c, m) => { if (!c) throw new Error(m) }
// appliquer() remplace les éléments sans les modifier : une copie des listes suffit pour un essai
const brouillon = d => ({ ...d, personnes: { ...d.personnes }, graphe: { ...d.graphe, unions: [...d.graphe.unions] }, evenements: [...d.evenements], photos: [...d.photos] })
// reporte chaque opération sur les données actuelles, la décrit, et dit pourquoi elle ne s'applique plus, s'il y a lieu
function examiner(d, ops) { const b = brouillon(d), details = [], operations = []; let conflit = null
  for (const brute of ops) { let op = brute; try { op = reprendre(b, brute) } catch (e) { conflit ??= e.message } try { details.push(decrire(b, op)); operations.push(op); if (!conflit) appliquer(b, op) } catch (e) { conflit ??= e.message } }
  if (!conflit) try { validerTout(b) } catch (e) { conflit = e.message } return { details, conflit, operations }
}

export function ouvrirSuggestions(dir) {
  const f = id => { exiger(ID.test(id || ''), 'Suggestion introuvable'); return path.join(dir, id + '.json') }
  const lire = id => { exiger(fs.existsSync(f(id)), 'Suggestion introuvable'); return JSON.parse(fs.readFileSync(f(id), 'utf8')) }
  const ecrire = x => { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const t = f(x.id) + '.tmp'; fs.writeFileSync(t, JSON.stringify(x) + '\n', { mode: 0o600 }); fs.renameSync(t, f(x.id)) }
  const toutes = () => fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => n.endsWith('.json')).map(n => lire(n.slice(0, -5))).sort((a, b) => b.date.localeCompare(a.date)) : []
  const place = () => fs.existsSync(dir) ? fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) : 0
  const enAttente = id => { const x = lire(id); exiger(x.etat === 'attente', 'Cette suggestion a déjà été traitée'); return x }
  const decider = (x, etat, par, motif, details) => ecrire({ ...x, etat, decide_par: par, decide_le: new Date().toISOString(), motif, operations: undefined, details })
  return {
    proposer(d, { auteur, compte, message, operations }) {
      exiger(typeof auteur === 'string' && auteur.trim() && auteur.length <= 100, 'Indiquez votre prénom et votre nom'); exiger(message === undefined || (typeof message === 'string' && message.length <= 2000), 'Message trop long')
      exiger(Array.isArray(operations) && operations.length && operations.length <= 100, 'Aucune modification'); exiger(toutes().filter(x => x.etat === 'attente').length < MAX_ATTENTE, 'Trop de suggestions en attente : prévenez un éditeur'); exiger(place() < MAX_OCTETS, 'Les suggestions en attente prennent trop de place : prévenez un éditeur')
      const { details, conflit } = examiner(d, operations); exiger(!conflit, conflit); exiger(details.some(o => JSON.stringify(o.avant) !== JSON.stringify(o.apres)), 'Rien n’a changé')
      const x = { id: crypto.randomUUID(), date: new Date().toISOString(), auteur: auteur.trim(), compte, message: message?.trim() || '', etat: 'attente', operations }; ecrire(x); return x.id
    },
    // en attente : comparées aux données d'aujourd'hui ; traitées : telles qu'elles étaient
    liste: d => { const L = toutes(), vue = ({ operations, ...x }) => { if (!operations) return x; const { details, conflit } = examiner(d, operations); return { ...x, details, conflit } }; return [...L.filter(x => x.etat === 'attente'), ...L.filter(x => x.etat !== 'attente').slice(0, 50)].map(vue) },
    accepter(id, d, par, enregistrer) { const x = enAttente(id), { details, conflit, operations } = examiner(d, x.operations); exiger(!conflit, conflit); enregistrer({ ...x, operations }); decider(x, 'acceptee', par, '', details) },
    refuser(id, d, par, motif) { const x = enAttente(id); exiger(typeof motif === 'string' && motif.length <= 1000, 'Motif invalide'); decider(x, 'refusee', par, motif.trim(), examiner(d, x.operations).details) },
    photo(id, fichier) { const op = enAttente(id).operations.find(o => o.type === 'photo' && o.fichier === fichier); exiger(op, 'Photo introuvable'); return Buffer.from(op.base64, 'base64') }
  }
}
