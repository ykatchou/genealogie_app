#!/usr/bin/env node
// Crée un administrateur, ou réinitialise son mot de passe s'il existe : node scripts/compte.mjs <identifiant> "<Prénom Nom>"
// Avec --mdp, le mot de passe est lu sur l'entrée standard au lieu d'être tiré au sort ; l'identifiant « famille » désigne l'accès commun.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { choisir, reglages } from './lib/site.mjs'
import { ouvrirComptes, FAMILLE } from './lib/comptes.mjs'
const choisi = process.argv.includes('--mdp'), [id, nom, site] = process.argv.slice(2).filter(a => a !== '--mdp'); if (!id || (id === FAMILLE && !choisi)) { console.error('Usage : node scripts/compte.mjs <identifiant> "<Prénom Nom>" [site] [--mdp]'); process.exit(1) }
const s = choisir(site), env = reglages(s, '.env'), F = reglages(s, 'comptes.json'); fs.mkdirSync(reglages(s), { recursive: true, mode: 0o700 }); if (fs.existsSync(env)) process.loadEnvFile(env)
if (!process.env.POIVRE) {
  if (fs.existsSync(F)) { console.error('comptes.json existe mais POIVRE manque dans .env : remettre l’ancien poivre, sinon aucun mot de passe ne marchera.'); process.exit(1) }
  const avant = fs.existsSync(env) ? fs.readFileSync(env, 'utf8') : ''; process.env.POIVRE = crypto.randomBytes(32).toString('base64url')
  fs.appendFileSync(env, `${avant && !avant.endsWith('\n') ? '\n' : ''}POIVRE=${process.env.POIVRE}\n`, { mode: 0o600 }); console.log(`Poivre créé dans ${env} : à sauvegarder à part, sans lui les mots de passe sont perdus.`)
}
try {
  const C = ouvrirComptes(F, process.env.POIVRE), mdp = choisi && fs.readFileSync(0, 'utf8').replace(/\r?\n$/, ''); if (choisi && !mdp) throw new Error('Mot de passe vide')
  if (id === FAMILLE) { await C.motDePasseFamille(mdp, { controler: false }); console.log('Mot de passe de la famille enregistré.'); process.exit(0) }
  const existe = C.liste().some(c => c.id === id), p = existe ? await C.reinitialiser(id) : await C.creer({ id, nom, role: 'admin' })
  if (process.env.MOT_DE_PASSE && !C.liste().some(c => c.id === FAMILLE)) { await C.motDePasseFamille(process.env.MOT_DE_PASSE, { controler: false }); console.log('Accès famille (lecture) : même mot de passe que le site actuel (MOT_DE_PASSE).') }
  if (choisi) { await C.imposerMdp(id, mdp); console.log(`${existe ? 'Mot de passe changé' : 'Administrateur créé'} : ${id}`) }
  else console.log(`${existe ? 'Mot de passe réinitialisé' : 'Administrateur créé'} : ${id}\nMot de passe provisoire : ${p}\nIl sera à changer à la première connexion.`)
} catch (e) { console.error(e.message); process.exit(1) }
