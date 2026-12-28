#!/usr/bin/env node
// Contrôles de vraisemblance => INCOHERENCES.md, dans le dossier de la famille  —  node scripts/controler.mjs [site]
import fs from 'node:fs'
import { choisir, charger, dossier } from './lib/site.mjs'
import { dateCourte, annees, nomComplet } from '../src/outils.js'
import { controler } from '../src/incoherences.js'

const s = choisir(process.argv.slice(2).find(a => !a.startsWith('--'))), D = charger(s), P = D.personnes, tous = Object.values(P)
const lien = p => `[${nomComplet(p)}](personnes/${p.id}/fiche.json)${annees(p) ? ` (${annees(p)})` : ''}`
const C = controler(D), montrer = t => t.replace(/\[\[([a-z0-9-]+)\]\]/g, (_, i) => lien(P[i])), L = k => C[k].map(montrer), R = { dates: L('dates'), ages: L('ages'), unions: L('unions'), fratries: L('fratries'), doublons: C.doublons.map(([a, b, t]) => [a, b, montrer(t)]), iles: L('iles') }
if (process.argv.includes('--json')) { console.log(JSON.stringify({ ...R, doublons: R.doublons.map(([a, b, t]) => [a.id, b.id, t.replace(/\]\([^)]*\)/g, ']')]) })); process.exit() }

const sec = (t, intro, l) => { const v = [...new Set(l)]; return v.length ? `\n## ${t} (${v.length})\n\n${intro}\n\n${v.map(x => '- ' + x).join('\n')}\n` : '' }
const F = dossier(s, 'migration/rapport.json'), M = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : {}, averif = tous.filter(p => p.aVerifier?.length)
// « Untel – naissance : 1928 (fiche), 1927 (graphe x) » répété par plusieurs graphes => une seule ligne
const regrouper = L => { const m = new Map(), autres = []; for (const x of L) { const r = x.match(/^(.+? – .+?) : (\S+) (?:\((.+?)\)|dans la fiche), (\S+) (?:\((.+?)\)|dans (.+))$/); if (!r) { autres.push(x); continue } const seule = tous.filter(p => `${p.prenom} ${p.nom}` === r[1].split(' – ')[0]), k = seule.length === 1 ? r[1].replace(' – ', ` (${seule[0].id}) – `) : r[1], ici = P[k.match(/\(([a-z0-9-]+)\) – /)?.[1]], champ = { naissance: ici?.naissance, 'décès': ici?.deces }[k.split(' – ').at(-1)]
    if (ici && champ !== undefined && champ?.date !== r[2] && champ?.date === r[4]) continue // déjà corrigé
    const o = m.get(k) || m.set(k, { garde: champ?.date ?? r[2], v: new Map() }).get(k), v = dateCourte(r[4]), src = (r[5] || r[6]).replace(/^(graphe|répertoire) /, '').replace(/.*\//, ''); o.v.set(v, (o.v.get(v) || new Set()).add(src)) }
  const L2 = [...m].sort((a, b) => a[0].localeCompare(b[0], 'fr')), ligne = ([k, o]) => `${k} : **${dateCourte(o.garde)}** gardé ; ${[...o.v].map(([v, s]) => `${v} (${[...s].join(', ')})`).join(' ; ')}`
  const isole = L2.filter(([, o]) => [...o.v.values()].some(s => s.size > 1)) // au moins deux autres sources disent la même chose
  return [isole.map(ligne), [...L2.filter(x => !isole.includes(x)).map(ligne), ...autres]] }
const [contredites, simples] = regrouper(M.conflits || [])
let t = `# Incohérences à trancher\n\nFichier produit par \`node scripts/controler.mjs\` : ne pas le modifier à la main. Corriger la fiche, puis relancer.\n\n${tous.length} fiches contrôlées, dont ${averif.length} portent un encadré « À vérifier » sur le site. L’arbre principal relie ${C.relies} personnes.\n`
if (D.questions.length) t += '\n## À trancher en priorité\n\nRelevé en lisant les graphes un par un, dans `commun/questions.json`. Un éditeur les marque « réglé » sur la page « À préciser » du site.\n' + [...new Set(D.questions.map(q => q.theme))].map(x => `\n### ${x}\n\n${D.questions.filter(q => q.theme === x).map(q => '- ' + q.texte).join('\n')}\n`).join('')
t += sec('Dates impossibles', 'Une des deux dates est fausse.', R.dates) + sec('Âges des parents impossibles ou douteux', 'Date fausse, ou enfant rattaché à la mauvaise génération.', R.ages) + sec('Mariages impossibles ou douteux', '', R.unions) + sec('Naissances trop rapprochées', 'Moins de sept mois entre deux enfants d’un même couple.', R.fratries)
t += sec('Doublons possibles', 'Deux fiches qui décrivent peut-être la même personne.', R.doublons.map(x => x[2])) + sec('Personnes sans lien avec l’arbre principal', 'Aucune parenté connue avec les autres fiches.', R.iles)
t += '\n---\n\n# Désaccords entre les sources de l’ancien site\n\nRelevés pendant la migration. La valeur indiquée en premier est celle qui a été gardée dans la fiche.\n'
t += sec('Corrections faites pendant la migration', 'La valeur de l’ancien site était manifestement fausse.', M.corrections || []) + sec('Dates que deux autres sources contredisent', 'La date gardée est celle de la fiche, mais au moins deux graphes ou répertoires en donnent une autre, la même.', contredites) + sec('Autres dates et noms différents selon les sources', 'Une seule source contredit la fiche.', simples) + sec('Parents différents selon les sources', '', M.parenteDivergente || []) + sec('Informations douteuses sur les graphes', 'Lecture incertaine, date impossible ou doute noté par l’auteur.', M.douteux || []) + sec('Enfants, unions et témoins qui ne concordent pas', '', M.incoherences || []) + sec('Noms écrits autrement sur les graphes', '', M.orthographes || []) + sec('Entrées des répertoires sans fiche sûre', '', M.repertoireTexte || []) + sec('Coordonnées du répertoire non rattachées', '', M.repertoireNonRattache || []) + sec('Évènements non rattachés à une fiche', '', M.evenementsNonRattaches || []) + sec('Personnes non identifiées avec certitude sur les photos', '', M.albums || []) + sec('Actes non rattachés à une fiche', 'Ils sont dans le souvenir « Actes à rattacher ».', M.actes || [])
fs.writeFileSync(dossier(s, 'INCOHERENCES.md'), t)
console.log(`${s} : ${Object.entries(R).map(([k, v]) => `${k} ${v.length}`).join(', ')} ; détail dans ${dossier(s, 'INCOHERENCES.md')}`)
