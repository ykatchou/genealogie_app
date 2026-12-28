#!/usr/bin/env node
// Situe les lieux des fiches et écrit leurs coordonnées GPS dans commun/lieux.json : node scripts/geocoder.mjs [site] [--essai] [--revoir] [--json] [--entrees f1.json …]
// Tout est cherché sur cet ordinateur, dans des bases publiques téléchargées en entier dans .cache/geo/ : aucune adresse ne part sur le réseau.
// Le site le fait de lui-même après chaque enregistrement (lib/gps.mjs) ; cette commande sert à revoir ou à corriger.
// --essai : n'écrit rien ; --json : n'écrit rien et donne les positions trouvées ; --revoir : réessaie les introuvables ; --entrees : lieux déjà interprétés, au lieu de la lecture automatique
import fs from 'node:fs'
import path from 'node:path'
import { CACHE, choisir, charger, lieu } from './lib/site.mjs'
import { situer } from './lib/geocodage.mjs'
import { lireLieux, ecrireLieux, libelles, interpreter } from './lib/lieux.mjs'

const args = process.argv.slice(2), entrees = [], libres = [], options = new Set(); let option
for (const a of args) if (a.startsWith('--')) options.add(option = a); else if (option === '--entrees') entrees.push(a); else libres.push(a)
const s = choisir(libres[0]), F = lieu(s).commun('lieux'), d = charger(s), T = lireLieux(F), lus = new Map(entrees.flatMap(f => JSON.parse(fs.readFileSync(f, 'utf8'))).map(e => [e.texte, e]))
const voulus = libelles(d).filter(t => lus.has(t) || !Object.hasOwn(T, t) || (options.has('--revoir') && !T[t])), bilan = {}
if (voulus.length) {
  const R = await situer(voulus.map(t => lus.get(t) || interpreter(t)), { cache: path.join(CACHE, 'geo'), dire: m => console.error(m) })
  if (options.has('--json')) { fs.writeSync(1, JSON.stringify(R)); process.exit(0) }
  for (const r of R) { T[r.texte] = r.gps; const k = r.gps?.precision || 'introuvable'; bilan[k] = (bilan[k] || 0) + 1 }
  console.log(`${R.length} lieux cherchés : ${Object.entries(bilan).map(([k, n]) => `${k} ${n}`).join(', ')}`); for (const r of R) if (!r.gps) console.log(`  ${r.texte} : ${r.raison}`)
}
if (options.has('--json')) { fs.writeSync(1, '[]'); process.exit(0) }
if (!options.has('--essai') && voulus.length) ecrireLieux(F, T)
