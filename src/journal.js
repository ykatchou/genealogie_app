// Historique lisible : ce qui change entre deux états d'une fiche, et la page du journal
import { h, norm, nomComplet, dateCourte } from './outils.js'
const NOMS = { nom: 'Nom', prenom: 'Prénom', prenoms: 'Prénoms', sexe: 'Sexe', naissance: 'Naissance', deces: 'Décès', professions: 'Métiers', notes: 'Notes', photos: 'Photos', conjoints: 'Conjoints', enfants: 'Enfants', statut: 'Statut', mariage: 'Mariage', divorce: 'Divorce', titre: 'Titre', texte: 'Texte', date: 'Date', personnes: 'Personnes', 'contact.adresses': 'Adresses', 'contact.telephones': 'Téléphones', 'contact.courriels': 'Courriels', 'contact.liens': 'Liens', lat: 'Latitude', lon: 'Longitude', precision: 'Précision', ville: 'Commune' }
const plat = o => Object.fromEntries(Object.entries(o || {}).flatMap(([k, v]) => k === 'contact' && v ? Object.entries(v).map(([c, x]) => ['contact.' + c, x]) : [[k, v]]))
const vide = v => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)
export function enTexte(v, nom = i => i) {
  if (vide(v)) return ''; if (Array.isArray(v)) return v.map(x => enTexte(x, nom)).join(' ; ')
  if (typeof v !== 'object') return nom(/^\d{4}-\d\d/.test(v) ? dateCourte(v) : String(v))
  if ('valeur' in v) return v.valeur + (v.type ? ` (${v.type})` : '')
  if ('fichier' in v) return [v.fichier, v.legende, v.date && dateCourte(v.date), v.personnes?.map(nom).join(', ')].filter(Boolean).join(', ')
  return Object.entries(v).filter(([k, x]) => k !== 'gps' && !vide(x)).map(([k, x]) => k === 'date' ? dateCourte(x) : enTexte(x, nom)).join(', ')
}
// Les coordonnées GPS sont calculées : elles ont leur propre ligne, pour ne pas faire croire que le lieu a changé
const sansGps = v => JSON.stringify(v, (k, x) => k === 'gps' ? undefined : x), positions = v => { const L = []; JSON.stringify(v, (k, x) => { if (k === 'gps' && x) L.push(`${x.ville || ''} (${x.lat}, ${x.lon})`.trim()); return x }); return [...new Set(L)].join(' ; ') }
export function differences(avant, apres, nom) {
  const a = plat(avant), b = plat(apres), g = [positions(avant || {}), positions(apres || {})]
  const L = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !['id', 'maj'].includes(k) && !(vide(a[k]) && vide(b[k])) && sansGps(a[k]) !== sansGps(b[k])).map(k => [NOMS[k] || k, enTexte(a[k], nom), enTexte(b[k], nom)])
  if (g[0] !== g[1]) L.push(['Coordonnées GPS', ...g]); return L
}
const TYPES = { personne: 'Fiche', fusion: 'Fiches réunies', union: 'Union', evenement: 'Évènement', 'evenement-supprimer': 'Évènement supprimé', 'question-supprimer': 'Point à préciser réglé', album: 'Album', photo: 'Photo ajoutée', lieu: 'Position sur la carte', souvenir: 'Souvenir', arbres: 'Liste des arbres', 'personne-supprimer': 'Fiche supprimée', 'union-supprimer': 'Union supprimée', 'album-supprimer': 'Album supprimé', 'souvenir-supprimer': 'Souvenir supprimé' }
// titre et tableau avant / après d'une opération ; ops : les opérations voisines, qui créent peut-être des personnes citées
export function rendu(D, ops = []) {
  const nom = i => { const p = D.personnes[i] || ops.find(o => o.type === 'personne' && o.id === i)?.apres; return p ? nomComplet(p) : i }
  const titreDe = o => { const v = o.apres || o.avant || {}; return o.type === 'lieu' ? o.id : o.type === 'arbres' ? '' : ['union', 'union-supprimer'].includes(o.type) ? (v.conjoints || []).map(nom).join(' et ') : ['personne', 'personne-supprimer', 'fusion'].includes(o.type) ? nomComplet(v) : v.titre || v.texte || o.id }
  const operation = o => h('div.changement', {}, h('p', {}, `${TYPES[o.type] || o.type} : `, (o.type === 'personne' && D.personnes[o.id]) || (o.type === 'fusion' && D.personnes[o.apres.id]) ? h('a', { href: '#/p/' + (o.type === 'fusion' ? o.apres.id : o.id) }, titreDe(o)) : titreDe(o), o.avant || ['photo', 'lieu'].includes(o.type) ? '' : ' (création)'),
    o.type === 'photo' ? null : h('table', {}, h('thead', {}, h('tr', {}, ['Champ', 'Avant', 'Après'].map(t => h('th', {}, t)))), h('tbody', {}, differences(o.avant, o.apres, nom).map(([c, a, b]) => h('tr', {}, h('th', {}, c), h('td', {}, a || '—'), h('td', {}, b || '—'))))))
  return { nom, titreDe, operation }
}
export function pageJournal(D, id) {
  const { nom, titreDe, operation } = rendu(D), zone = h('div', {}, h('p.attente', {}, 'Chargement…')), compte = h('p.compte', { role: 'status' }); let L = []
  const touche = o => o.id === id || o.apres?.id === id || [o.avant, o.apres].some(x => [x?.conjoints, x?.enfants, x?.personnes].some(l => l?.includes(id)))
  const q = h('input', { type: 'search', placeholder: 'Un auteur, une personne, une date (28/12/2026)…', 'aria-label': 'Filtrer le journal', oninput: () => maj() })
  // une mise à jour de masse ne s'affiche en entier que sur demande
  const suite = O => { if (O.length <= 30) return O.map(operation); const b = h('button.discret', { onclick: () => b.replaceWith(...O.slice(10).map(operation)) }, `Afficher les ${(O.length - 10).toLocaleString('fr-FR')} autres`); return [O.slice(0, 10).map(operation), b] }
  const maj = () => {
    const m = norm(q.value).split(' ').filter(Boolean), V = L.filter(e => m.every(k => e.cherche.includes(k))); compte.textContent = `${V.length} version${V.length > 1 ? 's' : ''}`
    zone.replaceChildren(...V.slice(0, 200).map(e => h('section.version', {}, h('h2', {}, `Version ${e.version}`), h('p.note', {}, `${e.quand}, par ${e.auteur}${e.valide_par ? `, validé par ${e.valide_par}` : ''} (${e.origine})`), suite(e.operations.filter(o => !id || touche(o))))), V.length > 200 ? h('p.note', {}, 'Seules les 200 dernières sont affichées : précisez la recherche.') : '', V.length ? '' : h('p', {}, id ? 'Aucune modification de cette fiche depuis le début du journal.' : 'Aucune version trouvée.'))
  }
  fetch('/api/journal').then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.erreur); L = j.reverse().filter(e => !id || e.operations.some(touche)); for (const e of L) { e.quand = new Date(e.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); e.cherche = norm([e.version, e.quand, e.auteur, e.valide_par, e.origine, ...e.operations.map(titreDe)].join(' ')) } maj() }).catch(e => zone.replaceChildren(h('p.erreur', { role: 'alert' }, e.message)))
  return h('main', {}, h('h1', {}, id ? `Historique de ${nom(id)}` : 'Journal des modifications'), id && h('p', {}, h('a', { href: '#/p/' + id }, 'Retour à la fiche'), ' ', h('a', { href: '#/journal' }, 'Tout le journal')), h('div.recherche', {}, q), compte, zone)
}
