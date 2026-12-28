// Où est rangé chaque fichier d'une famille : seul ce module le sait. Les données vivent hors du code, dans DONNEES (par défaut : donnees/).
//   <famille>/personnes/<id>/  fiche.json, photos/, documents/ : tout ce qui concerne une personne
//   <famille>/commun/          ce qui relie plusieurs personnes : relations, évènements, lieux, albums, souvenirs, journal
//   <famille>/reglages/        comptes, mots de passe, titre et couleurs du site, suggestions en attente : jamais dans les sauvegardes
// Chaque dossier est complet à lui seul : une photo ou un acte partagé est copié chez chacun, sous le même nom.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { enTexte } from '../../src/gedcomx.js'

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
// .env à la racine, sur cet ordinateur : où sont les données (DONNEES) et les bases d'adresses (CACHE)
const LOCAL = path.join(RACINE, '.env'); if (fs.existsSync(LOCAL)) process.loadEnvFile(LOCAL)
export const DONNEES = path.resolve(process.env.DONNEES || path.join(RACINE, 'donnees')), CACHE = path.resolve(process.env.CACHE || path.join(RACINE, '.cache'))
export const dossier = (s, ...p) => path.join(DONNEES, s, ...p), reglages = (s, ...p) => dossier(s, 'reglages', ...p)
const NOMS = Object.fromEntries(['relations', 'evenements', 'lieux', 'arbres', 'albums', 'souvenirs', 'questions', 'sources'].map(n => [n, n + '.json'])); NOMS.journal = 'journal.jsonl'

export const json = f => JSON.parse(fs.readFileSync(f, 'utf8'))
export const ecrire = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.tmp'; fs.writeFileSync(t, enTexte(o)); fs.renameSync(t, f) }
// copie sans doubler la place occupée, si le disque le permet
export const copier = (de, vers) => { fs.mkdirSync(path.dirname(vers), { recursive: true }); fs.copyFileSync(de, vers, fs.constants.COPYFILE_FICLONE) }
const dossiers = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name) : []
export const visibles = d => fs.existsSync(d) ? fs.readdirSync(d).filter(f => !f.startsWith('.')) : []

// base : dossier de la famille
export function rangement(base) {
  const commun = nom => path.join(base, 'commun', NOMS[nom]), P = path.join(base, 'personnes')
  const chez = { personne: id => path.join(P, id), album: id => path.join(base, 'commun/albums', id), souvenir: id => path.join(base, 'commun/souvenirs', id) }
  const fiche = id => path.join(chez.personne(id), 'fiche.json')
  let index = null, lu = 0
  // nom => tous ses exemplaires
  const indexer = () => {
    index = new Map(); lu = Date.now(); const noter = d => { for (const f of visibles(d)) (index.get(f) || index.set(f, []).get(f)).push(path.join(d, f)) }
    for (const id of dossiers(P)) for (const x of dossiers(chez.personne(id))) if (x === 'photos' || x === 'documents') noter(path.join(chez.personne(id), x))
    for (const x of ['album', 'souvenir']) for (const id of dossiers(chez[x](''))) noter(chez[x](id)); return index
  }
  return {
    commun, chez, fiche, indexer, oublier: () => { index = null },
    ids: () => dossiers(P),
    // où trouver un média d'après son nom ; relit les dossiers si un fichier vient d'être ajouté à la main
    media(nom) {
      const lire = () => (index || indexer()).get(nom)?.find(f => fs.existsSync(f)); const f = lire(); if (f || Date.now() - lu < 1000) return f || null
      index = null; return lire() || null
    },
    // les fichiers que chaque dossier doit contenir : [nom, emplacement, à qui]
    attendusPersonne: p => [...(p.photos || []).map(f => [f.fichier, path.join(chez.personne(p.id), 'photos', f.fichier), p.id]), ...(p.documents || []).map(f => [f.fichier, path.join(chez.personne(p.id), 'documents', f.fichier), p.id])],
    attendusAlbum: a => a.photos.map(f => [f.fichier, path.join(chez.album(a.id), f.fichier), `Album ${a.id}`]),
    attendusSouvenir: m => m.fichiers.map(f => [f.fichier, path.join(chez.souvenir(m.id), f.fichier), `Souvenir ${m.id}`])
  }
}
