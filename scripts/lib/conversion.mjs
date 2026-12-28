// Reprise des anciens rangements : « à plat », puis sites/<site> (format maison), vers le format GEDCOM X d'aujourd'hui.
import fs from 'node:fs'
import path from 'node:path'
import { FAITS, fichiers, lireLieux, lieuxDe } from '../../src/gedcomx.js'
import { canon } from '../../src/operations.js'
import { rangement, json, ecrire, copier, visibles } from './rangement.mjs'
import { lireDossier } from './lecture.mjs'
import { ajouter, lire, verifierJournal, empreinte, moi } from './journal.mjs'
const exiger = (c, m) => { if (!c) throw new Error(m) }

// Range un site « à plat » (data/, photos/, documents/) par personne, dans l'ancien format. Copie tout, ne retire rien de la source.
export function ranger(brut, base) {
  const R = rangement(base), D = path.join(brut, 'data'), ici = (...x) => path.join(brut, ...x), commun = f => path.join(base, 'commun', f); let n = 0; const places = new Set()
  if (fs.existsSync(path.join(base, 'personnes')) || fs.existsSync(commun('graphe.json'))) throw new Error(`${base} est déjà rangé`)
  const poser = L => { for (const [nom, vers, qui] of L) { const de = [ici('photos', nom), ici('documents', nom)].find(f => fs.existsSync(f)); if (!de) throw new Error(`${qui} : fichier absent ${nom}`); copier(de, vers); places.add(nom); n++ } }
  for (const f of fs.readdirSync(path.join(D, 'personnes'))) if (f.endsWith('.json')) { const p = json(path.join(D, 'personnes', f)); if (p.id + '.json' !== f) throw new Error(`${f} : l’identifiant diffère`); copier(path.join(D, 'personnes', f), R.fiche(p.id)); poser(R.attendusPersonne(p)) }
  for (const [de, vers] of [['graphe.json', 'graphe.json'], ['evenements.json', 'evenements.json'], ['photos.json', 'albums.json'], ['memoires.json', 'souvenirs.json'], ['lieux.json', 'lieux.json'], ['journal.jsonl', 'journal.jsonl']]) if (fs.existsSync(path.join(D, de))) copier(path.join(D, de), commun(vers))
  if (fs.existsSync(commun('albums.json'))) for (const a of json(commun('albums.json'))) poser(R.attendusAlbum(a)); for (const m of json(commun('souvenirs.json'))) poser(R.attendusSouvenir(m))
  // un fichier que plus rien ne cite (photo retirée d'une fiche) va chez la personne dont il porte le nom
  for (const x of ['photos', 'documents']) for (const f of visibles(ici(x))) if (!places.has(f)) { const m = f.match(/^(?:acte-)?(.+)-[a-z0-9]+\.[a-z0-9]+$/); if (m && fs.existsSync(R.fiche(m[1]))) { copier(ici(x, f), path.join(R.chez.personne(m[1]), x, f)); n++ } }
  return n
}

function lireAncien(base) {
  const R = rangement(base), C = (f, defaut) => { const x = path.join(base, 'commun', f + '.json'); return fs.existsSync(x) ? json(x) : defaut }
  return { site: json(path.join(base, 'site.json')), personnes: Object.fromEntries(R.ids().map(i => [i, json(R.fiche(i))])), graphe: C('graphe'), evenements: C('evenements', []), memoires: C('souvenirs', []), photos: C('albums', []), questions: C('questions', []), lieux: C('lieux', {}) }
}
const ROLES = { 'Témoin de la naissance': ['naissance', 'témoin'], 'Témoin du décès': ['deces', 'témoin'], Parrain: ['bapteme', 'parrain'], Marraine: ['bapteme', 'marraine'] }
// Témoins et parrains passent sur l'évènement lui-même ; une annonce qui répète la date d'une fiche ne garde que le lien vers elle.
// Rend les annonces dont la date contredit les fiches : elles gardent la leur.
export function moderniser(d) {
  for (const p of Object.values(d.personnes)) {
    for (const { role, personne } of p.entourage || []) { exiger(ROLES[role], `${p.id} : rôle inconnu « ${role} »`); const [k, r] = ROLES[role]; p[k] = { ...p[k], participants: [...p[k]?.participants || [], { personne, role: r }] } }
    delete p.entourage
  }
  const contredites = []; d.graphe.noeuds = Object.keys(d.personnes).sort()
  d.evenements = d.evenements.map(e => {
    const C = e.type === 'mariage' ? d.graphe.unions.filter(u => e.personnes.length > 1 ? e.personnes.every(i => u.conjoints.includes(i)) : u.conjoints.includes(e.personnes[0])).map(u => [`mariage-${u.id}`, u.mariage]) : FAITS.includes(e.type) ? e.personnes.map(i => [`${e.type}-${i}`, d.personnes[i][e.type]]) : []
    const datees = C.filter(([, x]) => x?.date), bonne = datees.find(([, x]) => x.date.startsWith(e.date)); if (!bonne) { if (datees.length) contredites.push({ titre: e.titre, annonce: e.date, fiche: datees.map(([, x]) => x.date).join(', ') }); return e }
    const { date, ...reste } = e; return { ...reste, fait: bonne[0] }
  })
  return contredites
}
const arbre = (D, x = '') => fs.existsSync(path.join(D, x)) ? fs.readdirSync(path.join(D, x), { withFileTypes: true }).flatMap(e => e.name === '.DS_Store' ? [] : e.isDirectory() ? arbre(D, path.join(x, e.name)) : [path.join(x, e.name)]) : []

// de : ancien sites/<site> ; vers : dossier de la famille, qui ne doit pas exister ; prives : où sont .env et comptes.json, s'ils sont ailleurs. La source n'est jamais modifiée.
export function convertir(de, vers, { prives = de } = {}) {
  exiger(!fs.existsSync(path.join(vers, 'commun')) && !fs.existsSync(path.join(vers, 'personnes')), `${vers} contient déjà des données`)
  const d = lireAncien(de), R = rangement(vers), T = { ...lieuxDe(d), ...d.lieux }, contredites = moderniser(d), J = path.join(de, 'commun/journal.jsonl'); if (fs.existsSync(J)) verifierJournal(lire(J))
  for (const [f, o] of fichiers(d, T)) ecrire(path.join(vers, f), o)
  // tous les autres fichiers sont copiés tels quels : photos, actes, albums, souvenirs, journal, pièces de la migration, images exportées
  const medias = [...arbre(de, 'personnes').filter(f => path.basename(f) !== 'fiche.json'), ...arbre(de, 'commun').filter(f => path.dirname(f) !== 'commun' || f.endsWith('journal.jsonl')), ...arbre(de, 'migration'), ...arbre(de, 'exports')]
  for (const f of medias) copier(path.join(de, f), path.join(vers, f))
  const { sources, ...site } = d.site; ecrire(path.join(vers, 'reglages/site.json'), site); fs.chmodSync(path.join(vers, 'reglages'), 0o700)
  for (const f of ['.env', 'comptes.json', 'acces.jsonl', ...arbre(prives, 'suggestions')]) if (fs.existsSync(path.join(prives, f))) copier(path.join(prives, f), path.join(vers, 'reglages', f))
  fs.writeFileSync(path.join(vers, '.gitignore'), '# réglages et mots de passe : jamais dans l’historique ni dans les sauvegardes\nreglages/\nexports/\n*.tmp\n.DS_Store\n')
  // relecture : rien n'a changé, sauf la forme
  const e = lireDossier(vers); for (const k of ['personnes', 'graphe', 'evenements', 'memoires', 'photos', 'questions']) for (const i of new Set([...Object.keys(d[k]), ...Object.keys(e[k])])) exiger(canon(d[k][i]) === canon(e[k][i]), `${k}/${i} diffère après conversion`)
  exiger(canon(T) === canon(lireLieux(json(R.commun('lieux')))), 'Les lieux diffèrent après conversion'); for (const f of medias) exiger(fs.statSync(path.join(de, f)).size === fs.statSync(path.join(vers, f)).size, `${f} : copie incomplète`)
  ajouter(R.commun('journal'), { auteur: moi(), origine: 'passage au format GEDCOM X', operations: [], etat: empreinte(e) })
  return { personnes: Object.keys(d.personnes).length, unions: d.graphe.unions.length, fichiers: medias.length, contredites }
}
