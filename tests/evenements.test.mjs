import test from 'node:test'
import assert from 'node:assert/strict'
import { evenementsDe } from '../src/evenements.js'
const P = (id, prenom, plus) => ({ id, nom: 'Test', prenom, ...plus }), titres = d => evenementsDe(d).map(e => e.titre)
const base = () => ({ personnes: { a: P('a', 'Zoé'), b: P('b', 'Luc'), c: P('c', 'Anna', { naissance: { date: '2017-02-28', lieu: 'Nantes' } }), e: P('e', 'Paul', { naissance: { date: '1720', precision: 'vers' } }) }, graphe: { unions: [{ id: 'u1', conjoints: ['a', 'b'], statut: 'marié', enfants: ['c'], mariage: { date: '2014-03-29' } }] }, evenements: [] })
test('naissances et mariages datés remontent seuls, pas les dates approximatives', () => {
  const d = base(); assert.deepEqual(titres(d), ['Mariage de Zoé Test et Luc Test', 'Naissance d’Anna']); assert.equal(evenementsDe(d)[1].texte, 'à Nantes, chez Zoé Test et Luc Test')
})
test('une date changée ou retirée dans la fiche se voit aussitôt', () => {
  const d = base(); d.personnes.c.naissance.date = '2018-01-02'; assert.equal(evenementsDe(d).at(-1).date, '2018-01-02'); delete d.personnes.c.naissance; assert.equal(evenementsDe(d).length, 1)
})
test('des jumeaux font un seul évènement', () => {
  const d = base(); d.personnes.f = P('f', 'Eve', { naissance: { date: '2017-02-28' } }); d.graphe.unions[0].enfants.push('f'); assert.deepEqual(titres(d), ['Mariage de Zoé Test et Luc Test', 'Naissance d’Anna et Eve'])
})
test('les anciennes annonces ne font pas doublon, mais aucune ne se perd', () => {
  const d = base(); d.evenements.push({ id: 'x', type: 'naissance', date: '2017-04-27', titre: 'Ancienne', texte: '', personnes: ['c'] }, { id: 'y', type: 'bapteme', date: '2005-03-27', titre: 'Baptême de Léa', texte: '', personnes: [] })
  assert.deepEqual(titres(d), ['Baptême de Léa', 'Mariage de Zoé Test et Luc Test', 'Naissance d’Anna'])
})
