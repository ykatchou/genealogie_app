#!/usr/bin/env node
// Construit dist/<site>/ : site statique dont les données et les photos sont chiffrées avec le mot de passe
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'
import { RACINE, choisir, chargerEnv, lieu, charger, verifier, MIME } from './lib/site.mjs'
import { rattraper } from './lib/journal.mjs'

const s = choisir(process.argv[2]), OUT = path.join(RACINE, 'dist', s)
chargerEnv(s)
const mdp = process.env.MOT_DE_PASSE; if (!mdp) { console.error(`Mot de passe absent : créer reglages/.env dans le dossier de la famille avec MOT_DE_PASSE=…`); process.exit(1) }
if ([...mdp].length < 16) console.warn('Attention : MOT_DE_PASSE est court. Sur un site publié, il peut être essayé hors ligne sans limite (voir SECURITE.md).')
verifier(s); rattraper(lieu(s).commun('journal'), charger(s)) // la version publiée correspond toujours aux données
const d = charger(s), ITERATIONS = 600000
const sel = crypto.createHash('sha256').update('genealogie:' + s).digest().subarray(0, 16) // fixe : les visiteurs restent connectés après une mise à jour
const cle = crypto.pbkdf2Sync(mdp.normalize('NFC'), sel, ITERATIONS, 32, 'sha256')
const chiffrer = b => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', cle, iv); return Buffer.concat([iv, c.update(b), c.final(), c.getAuthTag()]) }

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'm'), { recursive: true })
const medias = {}
const media = f => { if (medias[f]) return; const n = crypto.createHmac('sha256', cle).update(f).digest('hex').slice(0, 24) + '.bin'; fs.writeFileSync(path.join(OUT, 'm', n), chiffrer(fs.readFileSync(lieu(s).media(f)))); medias[f] = { url: 'm/' + n, mime: MIME[f.split('.').pop()] } }
for (const f of [...Object.values(d.personnes).flatMap(p => [...(p.photos || []), ...(p.documents || [])]), ...d.photos.flatMap(a => a.photos), ...d.memoires.flatMap(m => m.fichiers)]) media(f.fichier)
fs.writeFileSync(path.join(OUT, 'donnees.bin'), chiffrer(zlib.gzipSync(JSON.stringify({ ...d, medias }))))
for (const f of ['app.js', 'evenements.js', 'arbre.js', 'edition.js', 'champs.js', 'outils.js', 'operations.js', 'gedcomx.js', 'gedcom.js', 'pierre.js', 'sexe.js', 'tout.js', 'plis.js', 'filtres.js', 'geo.js', 'fondcarte.js', 'disposition.js', 'chiffres.js', 'demographie.js', 'lien.js', 'telecharger.js', 'export.js', 'journal.js', 'utilisateurs.js', 'attente.js', 'incoherences.js', 'precisions.js', 'style.css', 'polices.css']) fs.copyFileSync(path.join(RACINE, 'src', f), path.join(OUT, f))
const ech = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
fs.writeFileSync(path.join(OUT, 'index.html'), fs.readFileSync(path.join(RACINE, 'src/index.html'), 'utf8').replaceAll('{{titre}}', ech(d.site.titre)).replace('{{sel}}', sel.toString('base64')).replace('{{iterations}}', ITERATIONS))
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
fs.writeFileSync(path.join(OUT, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n')
console.log(`dist/${s} : ${Object.keys(d.personnes).length} fiches, ${Object.keys(medias).length} médias chiffrés`)
