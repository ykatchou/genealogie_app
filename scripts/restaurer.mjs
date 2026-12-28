#!/usr/bin/env node
// Remet une sauvegarde en place, dans une famille qui n'existe pas encore : node scripts/restaurer.mjs <fichier.zip> <famille>
import fs from 'node:fs'
import { dossier, verifier, reglages } from './lib/site.mjs'
import { deplier } from './lib/archive.mjs'
const [zip, s] = process.argv.slice(2); if (!zip || !/^[a-z0-9][a-z0-9-]*$/.test(s || '')) { console.error('Usage : node scripts/restaurer.mjs <fichier.zip> <famille>'); process.exit(1) }
const B = dossier(s); if (fs.existsSync(B)) { console.error(`${B} existe déjà : le renommer d’abord, puis relancer. Rien n’a été modifié.`); process.exit(1) }
try { const n = deplier(zip, B), d = verifier(s); fs.mkdirSync(reglages(s), { mode: 0o700 })
  console.log(`${s} : ${n} fichiers, ${Object.keys(d.personnes).length} fiches, version ${d.version?.numero ?? '?'}, contrôlés.\nLes réglages et les comptes ne sont pas dans une sauvegarde : importer la configuration (« just importer-config »), ou créer un administrateur avec « just compte ».`) }
catch (e) { fs.rmSync(B, { recursive: true, force: true }); console.error(`Sauvegarde refusée : ${e.message}`); process.exit(1) }
