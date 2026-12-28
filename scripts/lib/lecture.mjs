// Lit le dossier d'une famille ; un fichier absent vaut une liste vide, et les réglages ont des valeurs par défaut (sauvegarde restaurée sans eux)
import fs from 'node:fs'
import path from 'node:path'
import { lireFiche, lireRelations, lireEvenements, lireLieux } from '../../src/gedcomx.js'
import { rangement, json } from './rangement.mjs'
import { lire } from './journal.mjs'

export function lireDossier(base) {
  const R = rangement(base), lireOu = (f, defaut) => fs.existsSync(f) ? json(f) : defaut, C = (n, defaut = []) => lireOu(R.commun(n), defaut), T = lireLieux(C('lieux', { places: [] })), personnes = {}
  for (const id of R.ids().sort()) { if (!fs.existsSync(R.fiche(id))) throw new Error(`personnes/${id} : fiche.json absente`); try { personnes[id] = lireFiche(json(R.fiche(id)), T) } catch (e) { throw new Error(`personnes/${id}/fiche.json : ${e.message}`, { cause: e }) } }
  const v = lire(R.commun('journal')).at(-1), site = { titre: 'Notre famille', accueil: '', familles: {}, ...lireOu(path.join(base, 'reglages/site.json'), {}), id: path.basename(base), sources: C('sources', {}) }
  const d = { version: v ? { numero: v.version, date: v.date } : null, site, personnes, graphe: { arbres: C('arbres'), noeuds: Object.keys(personnes).sort(), unions: lireRelations(C('relations', { relationships: [] }), T) }, evenements: [], memoires: C('souvenirs'), photos: C('albums'), questions: C('questions') }
  d.evenements = lireEvenements(C('evenements', { events: [] }), d); return d
}
