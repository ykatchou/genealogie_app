// Reporte une suggestion sur les données d'aujourd'hui : deux modifications successives d'une même fiche s'ajoutent si elles ne touchent pas la même information.
import { canon } from '../../src/operations.js'
import { differences } from '../../src/journal.js'
const egal = (a, b) => canon([a]) === canon([b]), objet = x => x !== null && typeof x === 'object' && !Array.isArray(x), rien = x => x === undefined || x === null
class Conflit extends Error {}
// une date va avec sa précision, un lieu avec ses coordonnées : jamais l'un sans l'autre
const ENSEMBLE = [['date', 'precision'], ['lieu', 'gps']], prendre = (o, K) => Object.fromEntries(K.filter(k => o[k] !== undefined).map(k => [k, o[k]]))

function listes(base, actuel, voulu) {
  const [B, A, V] = [base, actuel, voulu].map(L => L.map(x => canon([x]))), [b, a, v] = [B, A, V].map(L => new Set(L))
  if (b.size < B.length || a.size < A.length || v.size < V.length) throw new Conflit() // doublons : on ne sait plus lequel est lequel
  const ajout = V.some(x => !b.has(x)), ajoutActuel = A.some(x => !b.has(x))
  if (ajout && ajoutActuel && B.some(x => !a.has(x) && !v.has(x))) throw new Conflit() // le même élément réécrit des deux côtés
  if (!egal(B.filter(x => v.has(x)), V.filter(x => b.has(x)))) throw new Conflit() // ordre changé
  const R = actuel.map((x, i) => [A[i], x]).filter(([c]) => !b.has(c) || v.has(c))
  // un ajout se place après l'élément qui le précédait
  V.forEach((c, i) => { if (b.has(c) || a.has(c)) return; let j = i - 1, p = -1; while (j >= 0 && (p = R.findIndex(([r]) => r === V[j])) < 0) j--; R.splice(j < 0 ? (B.length ? 0 : R.length) : p + 1, 0, [c, voulu[i]]) })
  return R.map(([, x]) => x)
}
function reunir(base, actuel, voulu) {
  if (egal(voulu, base) || egal(voulu, actuel)) return actuel
  if (egal(actuel, base)) return voulu
  if ([base, actuel, voulu].every(x => rien(x) || Array.isArray(x))) return listes(base ?? [], actuel ?? [], voulu ?? [])
  if (!objet(actuel) || !objet(voulu) || !(rien(base) || objet(base))) throw new Conflit()
  const o = base ?? {}, r = [], cles = new Set([...Object.keys(actuel), ...Object.keys(voulu)])
  for (const K of ENSEMBLE) { const [x, y, z] = [o, actuel, voulu].map(v => prendre(v, K)); K.forEach(k => cles.delete(k)); if (egal(z, x) || egal(z, y)) r.push(...Object.entries(y)); else if (egal(y, x)) r.push(...Object.entries(z)); else throw new Conflit() }
  for (const k of cles) { const x = k === 'maj' ? [actuel.maj, voulu.maj].filter(Boolean).sort().at(-1) : reunir(o[k], actuel[k], voulu[k]); if (x !== undefined) r.push([k, x]) }
  return Object.fromEntries(r)
}
const ACTUEL = { personne: (d, id) => Object.hasOwn(d.personnes, id) ? d.personnes[id] : null, union: (d, id) => d.graphe.unions.find(x => x.id === id), evenement: (d, id) => d.evenements.find(x => x.id === id), album: (d, id) => d.photos?.find(x => x.id === id) }
// création, suppression ou fiches réunies : rendues telles quelles, appliquer() les contrôle
export function reprendre(d, op) {
  if (!Object.hasOwn(ACTUEL, op?.type) || !objet(op.avant) || !objet(op.valeur)) return op
  const actuel = ACTUEL[op.type](d, op.valeur.id); if (!actuel || egal(actuel, op.avant)) return op
  try { return { ...op, avant: actuel, valeur: reunir(op.avant, actuel, op.valeur) } } catch (e) {
    if (!(e instanceof Conflit)) throw e
    const champs = (x, y) => differences(x, y).map(([c]) => c), autres = champs(op.avant, actuel), communs = champs(op.avant, op.valeur).filter(c => autres.includes(c))
    throw new Error(`la même information a changé depuis cette modification${communs.length ? ` (${communs.join(', ')})` : ''} : à reprendre à la main`)
  }
}
