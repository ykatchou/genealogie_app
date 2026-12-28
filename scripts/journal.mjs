#!/usr/bin/env node
// Affiche le journal des modifications et vérifie qu'il est intact : node scripts/journal.mjs [site]
// --detail : ce que change la dernière version, champ par champ
import { choisir, lieu, charger } from './lib/site.mjs'
import { lire, verifierJournal, rattraper } from './lib/journal.mjs'
import { differences } from '../src/journal.js'
const detail = process.argv.includes('--detail'), s = choisir(process.argv.slice(2).find(a => !a.startsWith('--'))), f = lieu(s).commun('journal')
try { rattraper(f, charger(s)); const L = lire(f); verifierJournal(L)
  if (detail) { for (const o of L.at(-1).operations) { console.log(`\n${o.type} ${o.id}${o.avant || o.type === 'photo' ? '' : ' (création)'}`); if (o.type !== 'photo') for (const [c, a, b] of differences(o.avant, o.apres)) console.log(`  ${c}\n    avant : ${a || '—'}\n    après : ${b || '—'}`) } process.exit(0) }
  for (const e of L) console.log(`v${e.version}  ${new Date(e.date).toLocaleString('fr-FR')}  ${e.auteur}${e.valide_par ? ` (validé par ${e.valide_par})` : ''}  ${e.origine}${e.operations.length ? ' : ' + e.operations.map(o => `${o.type} ${o.id}`).join(', ') : ''}`); console.log('Journal intact.') } catch (e) { console.error(e.message); process.exit(1) }
