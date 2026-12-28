#!/usr/bin/env node
// Commite les modifications des fiches qui ne le sont pas encore, puis les envoie sur le dépôt distant des données (à créer : git -C donnees/<famille> remote add origin …, privé)
import { dossier, choisir } from './lib/site.mjs'
import { sauver, envoyer } from './lib/depot.mjs'
const s = choisir(process.argv[2])
try { console.log(await sauver(dossier(s), '.') || 'Fiches déjà commitées.') } catch (e) { console.error('Commit impossible : ' + e.message); process.exit(1) }
try { await envoyer(dossier(s)); console.log('Envoyé.') } catch (e) { console.error('Commité ici, mais pas envoyé : ' + e.message); process.exit(1) }
