// Situe les lieux nouveaux après chaque enregistrement. La recherche se fait dans le fil des adresses (lib/adresses.mjs), qui n'écrit rien :
// le site reste disponible, et lui seul écrit la table des lieux. Chaque position trouvée est notée au journal.
import { charger, lieu } from './site.mjs'
import { lireLieux, ecrireLieux, libelles } from './lieux.mjs'
import { ajouter, rattraper, ecartsLieux } from './journal.mjs'
// écrit les positions et les note, sans rien laisser passer entre les deux
export function noterLieux(s, positions, qui) {
  const F = lieu(s).commun('lieux'), J = lieu(s).commun('journal'), d = charger(s); rattraper(J, d)
  const A = lireLieux(F), B = { ...A, ...positions }, operations = ecartsLieux(A, B); ecrireLieux(F, B); if (operations.length) ajouter(J, { ...qui, operations }, d)
}

// verifies : positions déjà calculées pendant la saisie. Elles servent aussitôt, et remplacent un ancien « introuvable »
export function suivreLieux(s, { fini = () => {}, chercher, verifies = new Map() }) {
  let enCours = false, encore = false; const F = lieu(s).commun('lieux')
  const qui = { auteur: 'le site', origine: 'positions calculées' }
  const passer = async () => {
    const T0 = lireLieux(F), L = libelles(charger(s)), prets = L.filter(t => !T0[t] && verifies.get(t)); if (prets.length) noterLieux(s, Object.fromEntries(prets.map(t => [t, verifies.get(t)])), qui)
    const manque = L.filter(t => !Object.hasOwn(T0, t) && !prets.includes(t)); if (!manque.length) return prets.length > 0
    const R = await chercher(manque); noterLieux(s, Object.fromEntries(R.map(r => [r.texte, r.gps])), qui); for (const r of R) if (!r.gps) console.log(`Lieu non situé : ${r.texte} (${r.raison})`)
    return prets.length + R.length > 0
  }
  const lancer = async () => {
    if (enCours) { encore = true; return } enCours = true
    try { do { encore = false; if (await passer()) fini() } while (encore) } catch (e) { console.error('Lieux non situés, nouvel essai au prochain enregistrement : ' + e.message) } finally { enCours = false }
  }
  return { lancer, enCours: () => enCours }
}
