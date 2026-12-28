// Situe les lieux nouveaux après chaque enregistrement. La recherche (2 s, 200 Mo) se fait dans un autre programme, qui n'écrit rien :
// le site reste disponible, et lui seul écrit la table des lieux.
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { RACINE, charger, lieu } from './site.mjs'
import { lireLieux, ecrireLieux, libelles } from './lieux.mjs'
const chercher = s => new Promise((ok, non) => { const { POIVRE, MOT_DE_PASSE, ...env } = process.env; execFile(process.execPath, [path.join(RACINE, 'scripts/geocoder.mjs'), s, '--json'], { env, maxBuffer: 50e6, timeout: 15 * 60e3 }, (e, t) => { try { if (e) throw e; ok(JSON.parse(t)) } catch (x) { non(x) } }) })

// verifies : positions déjà calculées pendant la saisie. Elles servent aussitôt, et remplacent un ancien « introuvable »
export function suivreLieux(s, { fini = () => {}, chercher: trouver = chercher, verifies = new Map() } = {}) {
  let enCours = false, encore = false; const F = lieu(s).commun('lieux')
  const passer = async () => {
    const T0 = lireLieux(F), L = libelles(charger(s)), prets = L.filter(t => !T0[t] && verifies.get(t)); if (prets.length) { for (const t of prets) T0[t] = verifies.get(t); ecrireLieux(F, T0) }
    if (L.every(t => Object.hasOwn(T0, t))) return prets.length > 0
    const R = await trouver(s), T = lireLieux(F); for (const r of R) T[r.texte] = r.gps
    ecrireLieux(F, T); for (const r of R) if (!r.gps) console.log(`Lieu non situé : ${r.texte} (${r.raison})`)
    return prets.length + R.length > 0
  }
  const lancer = async () => {
    if (enCours) { encore = true; return } enCours = true
    try { do { encore = false; if (await passer()) fini() } while (encore) } catch (e) { console.error('Lieux non situés, nouvel essai au prochain enregistrement : ' + e.message) } finally { enCours = false }
  }
  return { lancer, enCours: () => enCours }
}
