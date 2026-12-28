// Évènements : naissances, baptêmes, mariages et décès datés dans les fiches. Rien n'est recopié ni saisi à part :
// la liste se calcule à l'affichage, elle suit donc toujours les fiches.
import { nomComplet } from './outils.js'
import { FAITS } from './gedcomx.js'
export const DEPUIS = '2000' // les plus anciens ne se montrent qu'à la demande
const NOMS = { naissance: 'Naissance', bapteme: 'Baptême', deces: 'Décès' }, sure = x => x?.date && !x.precision
const de = t => (/^([aeiouàâéèêëîïôöûüh]|y(?![aeiouéè]))/i.test(t) ? 'd’' : 'de ') + t, liste = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L.at(-1) : L[0] || ''

export function evenementsDe(d) {
  const L = [], parents = new Map(); for (const u of d.graphe.unions) for (const i of u.enfants) if (!parents.has(i)) parents.set(i, u)
  const noms = I => liste(I.map(i => d.personnes[i]).filter(Boolean).map(nomComplet)), a = x => x.lieu ? 'à ' + x.lieu : '', phrase = (...T) => T.filter(Boolean).join(', ')
  const jumeaux = new Map() // enfants des mêmes parents nés le même jour : un seul évènement
  for (const p of Object.values(d.personnes)) for (const type of Object.keys(NOMS)) {
    const x = p[type]; if (!sure(x)) continue
    const u = type === 'naissance' && parents.get(p.id), cle = u && x.date.length === 10 && u.id + x.date, G = cle && jumeaux.get(cle), prenom = type === 'deces' || p.prenom === '?' ? nomComplet(p) : p.prenom
    if (G) { G.prenoms.push(prenom); G.e.personnes.push(p.id); G.e.titre = `${NOMS[type]} ${de(liste(G.prenoms))}`; continue }
    const chez = u && noms(u.conjoints), e = { id: `${type}-${p.id}`, type, date: x.date, titre: `${NOMS[type]} ${de(prenom)}`, texte: phrase(a(x), chez && 'chez ' + chez, type === 'deces' && p.sepulture?.lieu && 'sépulture : ' + p.sepulture.lieu), personnes: [p.id] }
    L.push(e); if (cle) jumeaux.set(cle, { e, prenoms: [prenom] })
  }
  for (const u of d.graphe.unions) if (sure(u.mariage)) L.push({ id: 'mariage-' + u.id, type: 'mariage', date: u.mariage.date, titre: `${{ 'pacsé': 'Pacs', union: 'Union' }[u.statut] || 'Mariage'} ${de(noms(u.conjoints))}`, texte: a(u.mariage), personnes: [...u.conjoints] })
  // une annonce de l'ancien site reste dans la liste tant qu'aucune fiche ne donne sa date
  const vus = new Set(L.flatMap(e => e.personnes.map(i => e.type + ' ' + i))); for (const e of d.evenements || []) if (e.date && !e.personnes?.some(i => vus.has(e.type + ' ' + i))) L.push(e)
  return L.sort((x, y) => x.date.localeCompare(y.date))
}
// Témoins, parrain, marraine, officiant d'une naissance, d'un baptême, d'un décès ou d'une sépulture
export const participantsDe = p => FAITS.flatMap(k => (p[k]?.participants || []).map(x => ({ ...x, fait: k })))
// Ce qu'une personne a été dans les évènements des autres : la date et le lieu sont lus sur l'évènement lui-même
export function rolesDe(d, id) {
  const L = [], noter = (type, x, personnes) => { for (const y of x?.participants || []) if (y.personne === id) L.push({ role: y.role, type, x, personnes }) }
  for (const p of Object.values(d.personnes)) for (const k of FAITS) noter(k, p[k], [p.id]); for (const u of d.graphe.unions) for (const k of ['mariage', 'divorce']) noter(k, u[k], u.conjoints)
  return L.sort((a, b) => (a.x.date || '9').localeCompare(b.x.date || '9'))
}
