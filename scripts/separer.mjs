#!/usr/bin/env node
// Une seule fois : passe sites/<site> (données dans le dépôt du code) à DONNEES/<site>, au format GEDCOM X, avec son propre dépôt git.
// node scripts/separer.mjs [site] [dossier source]. La source n'est pas modifiée ; en cas d'erreur, la destination est retirée.
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { execFileSync } from 'node:child_process'
import { RACINE, dossier, verifier } from './lib/site.mjs'
import { convertir } from './lib/conversion.mjs'
const anciens = path.join(RACINE, 'sites'), s = process.argv[2] || (fs.existsSync(anciens) && fs.readdirSync(anciens).find(x => fs.existsSync(path.join(anciens, x, 'site.json')))), de = path.resolve(process.argv[3] || path.join(anciens, s || '')), vers = dossier(s || '')
const arreter = m => { console.error(m); process.exit(1) }; if (!s || !fs.existsSync(path.join(de, 'commun/graphe.json'))) arreter(`Aucune donnée de l’ancien format dans ${de}`); if (fs.existsSync(vers)) arreter(`${vers} existe déjà. Rien n’a été modifié.`)
if (await new Promise(r => { const c = net.connect(+(process.env.PORT || 4321), '127.0.0.1', () => { c.destroy(); r(true) }); c.on('error', () => r(false)) })) arreter('Le site tourne : l’arrêter, puis relancer cette commande.')
try {
  const prives = path.join(anciens, s), b = convertir(de, vers, { prives: fs.existsSync(path.join(prives, 'comptes.json')) ? prives : de }); verifier(s)
  const git = (...a) => execFileSync('git', ['-C', vers, ...a], { stdio: ['ignore', 'pipe', 'inherit'] }); git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'Données séparées du code, au format GEDCOM X')
  console.log(`${vers} : ${b.personnes} fiches, ${b.unions} unions et ${b.fichiers} fichiers, relus et identiques.`); if (b.contredites.length) console.log(`\n${b.contredites.length} annonces de l’ancien site contredisent les fiches ; les deux dates sont gardées :\n${b.contredites.map(x => `- ${x.titre} : annonce ${x.annonce}, fiche ${x.fiche}`).join('\n')}`)
} catch (e) { fs.rmSync(vers, { recursive: true, force: true }); arreter(`Rien n’a été modifié. ${e.message}`) }
