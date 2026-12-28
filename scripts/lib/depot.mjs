// Les données ont leur propre dépôt git, à part du code : chaque version du journal y devient un commit local. Rien n'est envoyé en ligne ici.
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
const git = (racine, ...args) => new Promise((ok, non) => execFile('git', ['-C', racine, ...args], { encoding: 'utf8', timeout: 60e3, maxBuffer: 1e9 }, (e, sortie, erreur) => e ? non(new Error((erreur || e.message).trim())) : ok(sortie)))
const lignes = t => t.split('\n').filter(Boolean), propre = t => String(t ?? '').replace(/\s+/g, ' ').trim()

function objet({ type, avant, apres }) {
  const x = apres || avant || {}
  if (type === 'fusion') return `fiches de ${propre(`${x.prenom || '?'} ${x.nom || '?'}`)} réunies`
  return type === 'personne' ? `fiche de ${propre(`${x.prenom || '?'} ${x.nom || '?'}`)}` : type === 'union' ? 'union' : type === 'evenement' ? `évènement « ${propre(x.titre)} »` : type === 'evenement-supprimer' ? `évènement supprimé « ${propre(x.titre)} »` : type === 'question-supprimer' ? 'point à préciser réglé' : type === 'album' ? `album « ${propre(x.titre)} »` : 'photo'
}
export function titre(e) {
  const L = [...new Set(e.operations.map(objet))], quoi = L.length ? L.slice(0, 2).join(', ') + (L.length > 2 ? ` et ${L.length - 2} de plus` : '') : propre(e.origine)
  return `v${e.version} : ${quoi}, ${e.valide_par ? `proposition de ${propre(e.auteur)} validée par ${propre(e.valide_par)}` : `modification de ${propre(e.auteur)}`}`
}
// le dossier est-il un dépôt à lui seul ? Rangé dans le dépôt du code, il ne faudrait ni commiter ni envoyer celui-ci
const estDepot = async racine => { const haut = await git(racine, 'rev-parse', '--show-toplevel').catch(() => null); return !!haut && fs.realpathSync(haut.trim()) === fs.realpathSync(racine) }
const exigerDepot = async racine => { if (!await estDepot(racine)) throw new Error(`${racine} n’a pas son propre dépôt git : « git init » dans ce dossier`) }
// Renvoie le titre du commit, ou null s'il n'y a rien à faire ou pas de dépôt git ici
async function commiter(racine, dossier) {
  if (!await estDepot(racine)) return null
  const chemins = ['personnes', 'commun'].map(n => path.posix.join(dossier, n)), journal = path.posix.join(dossier, 'commun/journal.jsonl')
  const changes = lignes(await git(racine, 'status', '--porcelain', '--', ...chemins)); if (!changes.length) return null
  await git(racine, 'symbolic-ref', '-q', 'HEAD').catch(() => { throw new Error('aucune branche en cours') })
  const deja = lignes(await git(racine, 'show', `HEAD:${journal}`).catch(() => '')).length, f = path.join(racine, journal)
  const V = (fs.existsSync(f) ? lignes(fs.readFileSync(f, 'utf8')) : []).slice(deja).map(l => titre(JSON.parse(l)))
  const message = !V.length ? changes.every(l => l.endsWith('commun/lieux.json')) ? 'Lieux situés sur la carte' : 'Données modifiées hors du site' : V.length === 1 ? V[0] : `${V.length} versions du journal\n\n${V.join('\n')}`
  await git(racine, 'add', '-A', '--', ...chemins); await git(racine, 'commit', '-q', '-m', message, '--', ...chemins)
  return message
}
// un commit à la fois ; ce qui échoue est repris au suivant
let file = Promise.resolve()
export const sauver = (racine, dossier) => { const p = file.then(() => commiter(racine, dossier)); file = p.catch(() => {}); return p }
export const envoyer = async racine => { await exigerDepot(racine); const suivi = await git(racine, 'rev-parse', '--abbrev-ref', '@{upstream}').catch(() => null); return suivi ? git(racine, 'push') : git(racine, 'push', '-u', 'origin', 'HEAD') }
// échange les données avec le serveur en ligne : ce qui a été modifié là-bas d'abord, puis ce qui l'a été ici
export async function echanger(racine) { await exigerDepot(racine); await git(racine, 'pull', '--no-rebase', '--no-edit', 'serveur', 'main'); await git(racine, 'push', 'serveur', 'main') }
