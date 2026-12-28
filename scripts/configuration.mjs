#!/usr/bin/env node
// La configuration d'une famille en un zip : titre, couleurs, comptes, suggestions en attente. node scripts/configuration.mjs [famille] [dossier de destination]
// Pour la remettre en place, après les données : node scripts/configuration.mjs --importer <fichier.zip> <famille>
import fs from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import { choisir, reglages, DONNEES } from './lib/site.mjs'
import { sauvegarder, configuration, poserConfiguration, nomConfiguration } from './lib/archive.mjs'
const [a, b, c] = process.argv.slice(2)
try {
  if (a === '--importer') {
    if (!b) throw new Error('indiquer le fichier zip'); const s = choisir(c), r = poserConfiguration(b, reglages(s))
    console.log(`${s} : ${r.comptes} comptes et ${r.suggestions} suggestions en place, avec leurs mots de passe. Redémarrer le site, puis effacer ${b}.`)
  } else {
    const s = choisir(a), D = path.resolve(b || path.join(DONNEES, 'sauvegardes')), f = path.join(D, nomConfiguration(s)), textes = configuration(reglages(s)); fs.mkdirSync(D, { recursive: true, mode: 0o700 }); fs.rmSync(f + '.tmp', { force: true })
    const flux = fs.createWriteStream(f + '.tmp', { mode: 0o600 }); await sauvegarder(null, flux, textes); flux.end(); await once(flux, 'close'); fs.renameSync(f + '.tmp', f)
    console.log(`${f}\nContient les comptes et de quoi essayer leurs mots de passe : à garder à part des données, et à effacer après l’import.`)
  }
} catch (e) { console.error(`Configuration refusée : ${e.message}`); process.exit(1) }
