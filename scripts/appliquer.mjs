#!/usr/bin/env node
// Applique un fichier de modifications proposé depuis le site, ou un lot préparé ({ site, auteur, lot: true, operations }) : npm run appliquer -- fichier.json [--ecraser]
import fs from 'node:fs'
import { choisir, enregistrer } from './lib/site.mjs'
import { moi } from './lib/journal.mjs'
const f = process.argv.slice(2).find(a => !a.startsWith('--')); if (!f) { console.error('Usage : npm run appliquer -- modifications.json [--ecraser]'); process.exit(1) }
const p = JSON.parse(fs.readFileSync(f, 'utf8')); const s = choisir(p.site)
if (!Array.isArray(p.operations)) { console.error('Fichier de modifications invalide'); process.exit(1) }
try { enregistrer(s, p.operations, { ecraser: process.argv.includes('--ecraser') }, { auteur: String(p.auteur || 'non précisé').slice(0, 100), valide_par: moi(), origine: p.lot ? 'modifications en lot' : 'fichier envoyé par un proche' }) } catch (e) { console.error(`Rien n’a été modifié. ${e.message}`); process.exit(1) }
for (const o of p.operations) console.log(`✓ ${o.type} ${o.valeur?.id || o.fichier || o.id}`)
