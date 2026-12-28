#!/usr/bin/env node
// Affiche le journal des modifications et vérifie qu'il est intact : node scripts/journal.mjs [site]
import { choisir, lieu, charger } from './lib/site.mjs'
import { lire, verifierJournal, rattraper } from './lib/journal.mjs'
const s = choisir(process.argv[2]), f = lieu(s).commun('journal')
try { rattraper(f, charger(s)); const L = lire(f); verifierJournal(L); for (const e of L) console.log(`v${e.version}  ${new Date(e.date).toLocaleString('fr-FR')}  ${e.auteur}${e.valide_par ? ` (validé par ${e.valide_par})` : ''}  ${e.origine}${e.operations.length ? ' : ' + e.operations.map(o => `${o.type} ${o.id}`).join(', ') : ''}`); console.log('Journal intact.') } catch (e) { console.error(e.message); process.exit(1) }
