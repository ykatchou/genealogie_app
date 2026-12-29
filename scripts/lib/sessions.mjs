// Les connexions ouvertes, gardées dans reglages/sessions.json pour survivre à un redémarrage ou à une mise en ligne.
// Seule l'empreinte du jeton est écrite : lire ce fichier ne permet pas de se connecter. Il n'entre dans aucune sauvegarde.
import fs from 'node:fs'
import crypto from 'node:crypto'
const sha = t => crypto.createHash('sha256').update(t).digest('hex'), MAX = 5000
export function ouvrirSessions(fichier, duree) {
  let M = new Map()
  // un fichier absent ou abîmé ne bloque pas le site : il faut seulement se reconnecter
  try { M = new Map(Object.entries(JSON.parse(fs.readFileSync(fichier, 'utf8'))).filter(([k, x]) => /^[0-9a-f]{64}$/.test(k) && typeof x?.id === 'string' && typeof x.epoque === 'string' && x.fin > Date.now() && x.fin <= Date.now() + duree)) } catch (e) { if (e.code !== 'ENOENT') console.warn(`Sessions illisibles, à rouvrir : ${e.message}`) }
  const ecrire = () => { try { fs.writeFileSync(fichier + '.tmp', JSON.stringify(Object.fromEntries(M)), { mode: 0o600 }); fs.renameSync(fichier + '.tmp', fichier) } catch (e) { console.warn(`Sessions gardées en mémoire seulement : ${e.message}`) } }
  const oublier = k => { if (M.delete(k)) ecrire() }
  return {
    ouvrir(id, epoque) { const j = crypto.randomBytes(32).toString('base64url'); M.set(sha(j), { id, epoque, fin: Date.now() + duree }); while (M.size > MAX) M.delete(M.keys().next().value); ecrire(); return j },
    // actif(id, epoque) dit si le compte est toujours valable : un mot de passe changé ferme la session, même après un redémarrage
    compte(j, actif) { if (!j) return null; const k = sha(j), x = M.get(k); if (!x) return null; const c = x.fin > Date.now() ? actif(x.id, x.epoque) : null; if (!c) oublier(k); return c },
    fermer: j => { if (j) oublier(sha(j)) },
    purger() { const n = M.size; for (const [k, x] of M) if (x.fin < Date.now()) M.delete(k); if (M.size !== n) ecrire() }
  }
}
