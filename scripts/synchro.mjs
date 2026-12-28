#!/usr/bin/env node
// Échange les données avec le serveur en ligne : dépôt distant « serveur » du dossier de la famille
import { dossier, choisir } from './lib/site.mjs'
import { sauver, echanger } from './lib/depot.mjs'
const s = choisir(process.argv[2])
try { await sauver(dossier(s), '.'); await echanger(dossier(s)); console.log('Données échangées avec le serveur.') } catch (e) { console.error('Échange impossible : ' + e.message); process.exit(1) }
