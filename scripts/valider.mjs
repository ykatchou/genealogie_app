#!/usr/bin/env node
import { choisir, sites, verifier } from './lib/site.mjs'
const a = process.argv[2]
for (const s of a ? [choisir(a)] : sites()) { const d = verifier(s); console.log(`${s} : ${Object.keys(d.personnes).length} fiches, ${d.graphe.unions.length} unions, ${d.evenements.length} évènements – tout est cohérent`) }
