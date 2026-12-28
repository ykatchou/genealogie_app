import fs from 'node:fs'
import path from 'node:path'
import { appliquer, validerTout } from '../../src/operations.js'
import { versFiche, versRelations, versEvenements } from '../../src/gedcomx.js'
import { RACINE, DONNEES, CACHE, dossier, reglages, rangement, ecrire, copier } from './rangement.mjs'
import { lireDossier } from './lecture.mjs'
import { lireLieux, completer } from './lieux.mjs'
import { lire, ajouter, rattraper, decrire, moi } from './journal.mjs'

export { RACINE, DONNEES, CACHE, dossier, reglages }
export const sites = () => fs.existsSync(DONNEES) ? fs.readdirSync(DONNEES, { withFileTypes: true }).filter(e => e.isDirectory() && fs.existsSync(dossier(e.name, 'commun'))).map(e => e.name) : []
// mots de passe du site : reglages/.env, sans remplacer ce que l'environnement donne déjà
export const chargerEnv = s => { const f = reglages(s, '.env'); if (fs.existsSync(f)) process.loadEnvFile(f) }
export function choisir(nom) {
  const s = sites(); if (nom ? s.includes(nom) : s.length === 1) return nom || s[0]
  console.error(s.length ? `Préciser la famille : ${s.join(', ')}` : `Aucune famille dans ${DONNEES}. « just separer » reprend l’ancien dossier sites/, « just restaurer » une sauvegarde.`); process.exit(1)
}
const RANGEMENTS = new Map()
export const lieu = s => RANGEMENTS.get(s) || RANGEMENTS.set(s, rangement(dossier(s))).get(s)

export const charger = s => lireDossier(dossier(s))
const SIGNATURES = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], gif: [0x47, 0x49, 0x46], webp: [0x52, 0x49, 0x46, 0x46] }

// Applique toutes les opérations en mémoire, valide l'ensemble, puis seulement écrit sur le disque.
// qui : { auteur, valide_par, origine }, noté dans le journal avec l'avant et l'après de chaque opération
export function enregistrer(s, ops, options, qui = {}) {
  const R = lieu(s), d = charger(s), T = lireLieux(R.commun('lieux')), J = R.commun('journal'), avant = structuredClone(d), details = [], touchees = new Set(), albums = new Set(), nouvelles = new Map(), copies = new Map(), retirees = new Map(), supprimees = new Set(); let questions = false, memoires = false
  // chaque photo ou document va dans le dossier de la fiche ou de l'album qui le montre, même si une opération suivante l'en retire
  const placer = L => { for (const [nom, vers, qui] of L) { if (fs.existsSync(vers)) continue; const de = nouvelles.get(nom) || R.media(nom); if (!de) throw new Error(`${qui} : fichier absent ${nom}`); copies.set(vers, de) } }
  for (const brute of ops) {
    const op = completer(T, brute), detail = decrire(d, op), r = appliquer(d, op, options); details.push(detail); questions ||= !!r.questions; memoires ||= !!r.memoires
    for (const i of r.supprimees || []) { supprimees.add(i); touchees.delete(i) }
    for (const i of r.personnes || []) if (supprimees.has(i)) throw new Error(`« ${i} » : supprimée puis recréée dans le même envoi`)
    for (const i of r.retirees || []) { retirees.set(i, op.valeur.id); touchees.delete(i) }
    if (r.photo) {
      const { fichier, base64 } = r.photo, b = Buffer.from(base64, 'base64'), ext = fichier.split('.').pop()
      if (!SIGNATURES[ext].every((o, i) => b[i] === o)) throw new Error(`${fichier} n’est pas une image ${ext}`); if (nouvelles.has(fichier) || R.media(fichier)) throw new Error(`La photo ${fichier} existe déjà`); nouvelles.set(fichier, b)
    }
    for (const i of r.personnes || []) { touchees.add(i); placer(R.attendusPersonne(d.personnes[i])) }
    for (const i of r.albums || []) { albums.add(i); placer(R.attendusAlbum(d.photos.find(a => a.id === i))) }
  }
  validerTout(d)
  const placees = new Set(copies.values()); for (const [nom, b] of nouvelles) if (!placees.has(b)) throw new Error(`La photo ${nom} n’est rattachée à aucune fiche ni aucun album`)
  rattraper(J, avant) // refuse aussi d'écrire si le journal a été altéré
  // une fiche réunie à une autre : ses fichiers suivent, même ceux que rien ne cite
  for (const [de, vers] of retirees) for (const x of ['photos', 'documents']) { const D = path.join(R.chez.personne(de), x); if (fs.existsSync(D)) for (const f of fs.readdirSync(D)) { let v = vers; while (retirees.has(v)) v = retirees.get(v); const cible = path.join(R.chez.personne(v), x, f); if (!fs.existsSync(cible)) copies.set(cible, path.join(D, f)) } }
  for (const [vers, de] of copies) if (Buffer.isBuffer(de)) { fs.mkdirSync(path.dirname(vers), { recursive: true }); fs.writeFileSync(vers, de) } else copier(de, vers)
  for (const i of touchees) ecrire(R.fiche(i), versFiche(d.personnes[i]))
  ecrire(R.commun('relations'), versRelations(d.graphe.unions)); ecrire(R.commun('evenements'), versEvenements(d)); if (retirees.size) ecrire(R.commun('arbres'), d.graphe.arbres); if (albums.size) ecrire(R.commun('albums'), d.photos); if (questions) ecrire(R.commun('questions'), d.questions); if (memoires) ecrire(R.commun('souvenirs'), d.memoires)
  for (const i of retirees.keys()) fs.rmSync(R.chez.personne(i), { recursive: true })
  // en dernier : les photos partagées ont déjà leur exemplaire chez les autres fiches et albums
  for (const i of supprimees) fs.rmSync(R.chez.personne(i), { recursive: true })
  if (copies.size || retirees.size || supprimees.size) R.oublier()
  // l'état noté est celui des fichiers relus : la prochaine lecture doit donner exactement le même
  const e = charger(s); ajouter(J, { auteur: moi(), origine: 'commande', ...qui, operations: details }, e); return e
}
export function verifier(s) {
  const R = lieu(s), d = charger(s); validerTout(d)
  for (const [nom, f, qui] of [...Object.values(d.personnes).flatMap(R.attendusPersonne), ...d.photos.flatMap(R.attendusAlbum), ...d.memoires.flatMap(R.attendusSouvenir)]) if (!fs.existsSync(f)) throw new Error(`${qui} : fichier absent ${nom}`)
  // les exemplaires d'une même photo doivent rester identiques
  for (const [nom, L] of R.indexer()) if (L.length > 1) { const b = fs.readFileSync(L[0]); for (const f of L.slice(1)) if (!b.equals(fs.readFileSync(f))) throw new Error(`${nom} : deux exemplaires différents, ${path.relative(dossier(s), L[0])} et ${path.relative(dossier(s), f)}`) }
  return d
}
export const MIME = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp3: 'audio/mpeg', html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' }
