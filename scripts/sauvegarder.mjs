#!/usr/bin/env node
// Sauvegarde complète d'une famille en un zip, sans les réglages ni les mots de passe : node scripts/sauvegarder.mjs [famille] [dossier de destination]
import fs from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import { choisir, charger, dossier, DONNEES } from './lib/site.mjs'
import { sauvegarder, nomSauvegarde } from './lib/archive.mjs'
const s = choisir(process.argv[2]), D = path.resolve(process.argv[3] || path.join(DONNEES, 'sauvegardes')), f = path.join(D, nomSauvegarde(s, charger(s).version)); fs.mkdirSync(D, { recursive: true, mode: 0o700 })
const flux = fs.createWriteStream(f + '.tmp', { mode: 0o600 }); await sauvegarder(dossier(s), flux); flux.end(); await once(flux, 'close'); fs.renameSync(f + '.tmp', f)
console.log(`${f} (${Math.round(fs.statSync(f).size / 1e6)} Mo). Non chiffré : à garder dans la famille.`)
