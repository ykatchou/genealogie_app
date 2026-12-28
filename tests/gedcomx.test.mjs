import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import { versFiche, lireFiche, versRelations, lireRelations, versEvenements, lireEvenements, versLieux, lireLieux, documentUnique, fichiers, enTexte } from '../src/gedcomx.js'
import { gedcom } from '../src/gedcom.js'
import { appliquer, canon } from '../src/operations.js'
import { evenementsDe, rolesDe } from '../src/evenements.js'
import { moderniser } from '../scripts/lib/conversion.mjs'
import { sauvegarder, deplier, configuration, poserConfiguration } from '../scripts/lib/archive.mjs'

const gps = { lat: 48.11, lon: -1.68, precision: 'commune', ville: 'Rennes' }, P = (id, plus) => ({ id, nom: 'Test', prenom: id, prenoms: [id], professions: [], contact: { adresses: [], telephones: [], courriels: [], liens: [] }, notes: [], photos: [], sources: [], ...plus })
const famille = () => ({
  site: { id: 'fam', sources: {} }, memoires: [], photos: [], questions: [],
  personnes: {
    a: P('a', { prenom: 'Jean', prenoms: ['Marie', 'Jean'], sexe: 'M', naissance: { date: '1850-03', lieu: 'Rennes', gps, participants: [{ personne: 'c', role: 'témoin' }] }, deces: {}, professions: ['notaire', 'maire'], maj: '2026-01-02', notes: ['une\nnote'], aVerifier: ['un doute'], archives: ['Naissance : Rennes'], diplomes: ['droit'], decorations: ['croix'], celibataire: true, residences: [{ date: '1870', lieu: 'Ailleurs' }], sources: ['graphe x'], photos: [{ fichier: 'a-1.jpg', legende: 'Lui' }, { fichier: 'a-2.png' }], documents: [{ fichier: 'acte-1.jpg' }], contact: { adresses: [{ type: 'domicile', valeur: 'Rennes', source: 'x', gps }], telephones: [{ type: 'mobile', valeur: '06 01 02' }], courriels: [{ valeur: 'a@b.fr' }], liens: [{ type: 'site', valeur: 'https://a.fr/b' }] } }),
    b: P('b', { sexe: 'F', naissance: { date: '1650', precision: 'vers' }, deces: { precision: 'avant 14/12/1745' }, bapteme: { paroisse: 'St-Paul', participants: [{ personne: 'a', role: 'parrain' }] } }), c: P('c'), e: P('e')
  },
  graphe: { arbres: [], noeuds: ['a', 'b', 'c', 'e'], unions: [{ id: 'u1', conjoints: ['a', 'b'], statut: 'marié', mariage: { date: '1875-06-01', lieu: 'Rennes', gps, participants: [{ personne: 'c', role: 'témoin' }] }, enfants: ['e'], notes: ['civil'] }, { id: 'u2', conjoints: ['c'], statut: 'union', enfants: ['b'] }] },
  evenements: [{ id: 'x', type: 'fete', date: '2001', titre: 'Fête', texte: 't', personnes: ['a'] }, { id: 'y', type: 'mariage', fait: 'mariage-u1', titre: 'Noces', texte: '', personnes: ['a', 'b'] }]
})
const copie = x => JSON.parse(JSON.stringify(x)), T = { Rennes: gps, Nulle: null }

test('GEDCOM X : aller et retour sans perte', () => {
  const d = famille(), r = { personnes: {}, graphe: {} }; for (const p of Object.values(d.personnes)) r.personnes[p.id] = lireFiche(copie(versFiche(p)), T); r.graphe.unions = lireRelations(copie(versRelations(d.graphe.unions)), T); const annonces = lireEvenements(copie(versEvenements(d)), r)
  assert.deepEqual(JSON.parse(canon(r.personnes)), JSON.parse(canon(d.personnes))); assert.deepEqual(r.personnes.a.naissance.gps, gps); assert.deepEqual(JSON.parse(canon(r.graphe.unions)), JSON.parse(canon(d.graphe.unions))); assert.deepEqual(annonces, d.evenements); assert.deepEqual(lireLieux(copie(versLieux(T))), { Nulle: null, Rennes: gps })
  for (const [n, o] of fichiers(d)) assert.deepEqual(JSON.parse(enTexte(o)), copie(o), n)
})
test('GEDCOM X : dates, statuts et conjoint inconnu suivent le standard', () => {
  const f = x => versFiche(P('p', { deces: x })).persons[0].facts[0].date.formal; assert.deepEqual(['avant 14/12/1745', 'après 1938', 'avant 7/1699', 'avant le 2 mars 1931'].map(precision => f({ precision })), ['/+1745-12-14', '+1938/', '/+1699-07', '/+1931-03-02']); assert.equal(f({ date: '1650', precision: 'vers' }), 'A+1650')
  for (const statut of ['marié', 'pacsé', 'union', 'séparé', 'divorcé', 'veuvage']) for (const plus of [{}, { mariage: { date: '1900' } }]) { const u = { id: 'u', conjoints: ['a', 'b'], statut, enfants: [], ...plus }; assert.deepEqual(copie(lireRelations(versRelations([u]))[0]), copie(u), statut) }
  assert.equal(versRelations([{ id: 'u2', conjoints: ['a'], statut: 'union', enfants: [] }]).relationships[0].person2.resource, '#_u2')
})
test('une date n’est écrite qu’une fois, et la changer suffit partout', () => {
  const d = famille(), texte = () => fichiers(d).map(([, o]) => enTexte(o)).join(''); assert.equal(texte().split('1875-06-01').length, 2)
  const u = d.graphe.unions[0]; appliquer(d, { type: 'union', avant: u, valeur: { ...u, mariage: { ...u.mariage, date: '1876-07-02' } } })
  assert.equal(texte().split('1876-07-02').length, 2); assert.ok(!texte().includes('1875-06-01')); assert.equal(rolesDe(d, 'c').find(r => r.type === 'mariage').x.date, '1876-07-02'); assert.equal(evenementsDe(d).find(e => e.type === 'mariage').date, '1876-07-02')
  const D = documentUnique(d); assert.equal(D.events.find(e => e.id === 'evenement-mariage-u1').date.formal, '+1876-07-02'); assert.equal(D.events.find(e => e.id === 'y').date.formal, '+1876-07-02')
})
test('document unique : identifiants uniques, toutes les références aboutissent', () => {
  const D = copie(documentUnique(famille())), ids = [], refs = []; JSON.stringify(D, (k, v) => { if (k === 'id') ids.push(v); if (typeof v === 'string' && ((k === 'resource' && v[0] === '#') || (k === 'description' && v[0] === '#'))) refs.push(v.slice(1)); return v })
  assert.equal(new Set(ids).size, ids.length); for (const r of refs) assert.ok(ids.includes(r), r)
})
test('GEDCOM 5.5.1 : familles, dates, témoins ; aucune coordonnée', () => {
  const t = gedcom(famille()); for (const x of ['1 NAME Marie Jean /Test/', '2 DATE ABT 1650', '2 DATE (avant 14/12/1745)', '2 DATE 1 JUN 1875', '2 NOTE Témoin : c Test', '1 HUSB @I1@', '1 WIFE @I2@', '1 CHIL @I4@', '2 CONT note', '0 TRLR']) assert.ok(t.includes(x + '\r\n'), x); assert.ok(!/06 01 02|a@b|a@@b|Fête/.test(t))
})
test('participants : personne inconnue et rôle inconnu refusés, divorce daté sans statut refusé', () => {
  const d = famille(), u = d.graphe.unions[0], essai = x => () => appliquer(famille(), { type: 'union', avant: u, valeur: { ...u, ...x } })
  assert.throws(essai({ mariage: { participants: [{ personne: 'zz', role: 'témoin' }] } }), /inconnu/); assert.throws(essai({ mariage: { participants: [{ personne: 'c', role: 'invité' }] } }), /invalide/); assert.throws(essai({ divorce: { date: '1900' } }), /divorcé/)
})
test('reprise de l’ancien format : témoins sur l’évènement, annonces liées, dates contredites gardées', () => {
  const d = { personnes: { a: P('a', { naissance: { date: '2000-01-02' }, entourage: [{ role: 'Parrain', personne: 'b' }, { role: 'Témoin de la naissance', personne: 'b' }] }), b: P('b', { naissance: { date: '1999' } }) }, graphe: { unions: [] }, evenements: [{ id: 'x', type: 'naissance', date: '2000-01', titre: 'A', texte: '', personnes: ['a'] }, { id: 'y', type: 'naissance', date: '1998', titre: 'B', texte: '', personnes: ['b'] }] }
  assert.deepEqual(moderniser(d), [{ titre: 'B', annonce: '1998', fiche: '1999' }]); assert.equal(d.evenements[0].fait, 'naissance-a'); assert.ok(!d.evenements[0].date); assert.equal(d.evenements[1].date, '1998'); assert.equal(d.personnes.a.bapteme.participants[0].role, 'parrain'); assert.ok(!d.personnes.a.entourage)
})
test('sauvegarde : tout revient à l’identique, sans les réglages ; une archive piégée est refusée', async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'archive-')), a = path.join(D, 'a'), poser = (f, x) => { fs.mkdirSync(path.dirname(path.join(a, f)), { recursive: true }); fs.writeFileSync(path.join(a, f), x) }, zip = path.join(D, 'x.zip')
  try {
    const photo = Buffer.from(Array.from({ length: 300000 }, (_, i) => i * 7 & 255)); poser('commun/arbres.json', '[]'); poser('personnes/é/fiche.json', '{"n":"é"}'); poser('personnes/é/photos/p.jpg', photo); poser('vide.txt', ''); poser('reglages/comptes.json', 'SECRET'); poser('reglages/.env', 'POIVRE=SECRET'); poser('.git/config', 'SECRET'); poser('exports/x.png', 'x')
    const f = fs.createWriteStream(zip); await sauvegarder(a, f); f.end(); await once(f, 'close'); assert.ok(!fs.readFileSync(zip).includes('SECRET'))
    assert.equal(deplier(zip, path.join(D, 'b')), 4); assert.deepEqual(fs.readFileSync(path.join(D, 'b/personnes/é/photos/p.jpg')), photo); assert.equal(fs.readFileSync(path.join(D, 'b/personnes/é/fiche.json'), 'utf8'), '{"n":"é"}'); assert.deepEqual(fs.readdirSync(path.join(D, 'b')).sort(), ['commun', 'personnes', 'vide.txt'])
    poser('migration/brut.txt', 'BRUT'); const l = fs.createWriteStream(path.join(D, 'l.zip')); await sauvegarder(a, l, null, ['migration']); l.end(); await once(l, 'close'); assert.equal(deplier(path.join(D, 'l.zip'), path.join(D, 'l')), 4); fs.writeFileSync(path.join(D, 'coupe.zip'), fs.readFileSync(zip).subarray(0, 200000)); assert.throws(() => deplier(path.join(D, 'coupe.zip'), path.join(D, 'e')), /complet/)
    const b = fs.readFileSync(zip); fs.writeFileSync(zip, Buffer.from(b.toString('latin1').replaceAll('vide.txt', '../x.txt'), 'latin1')); assert.throws(() => deplier(zip, path.join(D, 'c')), /refusé/)
    b[b.indexOf(photo.subarray(0, 64)) + 9] ^= 1; fs.writeFileSync(zip, b); assert.throws(() => deplier(zip, path.join(D, 'd')), /abîmé/)
  } finally { fs.rmSync(D, { recursive: true }) }
})
test('configuration : comptes et poivre reviennent, sans journal ni mot de passe en clair ; rien n’est écrasé, une archive étrangère est refusée', async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'config-')), a = path.join(D, 'a'), b = path.join(D, 'b'), poivre = 'p'.repeat(43), id = '0'.repeat(8) + '-0000-0000-0000-' + '0'.repeat(12), poser = (f, x) => { fs.mkdirSync(path.dirname(path.join(a, f)), { recursive: true }); fs.writeFileSync(path.join(a, f), x) }, lu = f => fs.readFileSync(path.join(b, f), 'utf8')
  const zipper = async (nom, textes) => { const f = fs.createWriteStream(path.join(D, nom)); await sauvegarder(null, f, textes); f.end(); await once(f, 'close'); return path.join(D, nom) }, comptes = JSON.stringify([{ id: 'x', role: 'admin', actif: true, mdp: { hash: 'h' } }])
  try {
    assert.throws(() => configuration(a), /Aucun compte/); poser('site.json', '{"titre":"T"}'); poser('comptes.json', comptes); poser('.env', `MOT_DE_PASSE=ENCLAIR\nPOIVRE=${poivre}\n`); poser('acces.jsonl', 'JOURNAL'); poser(`suggestions/${id}.json`, '{"etat":"attente"}')
    const m = configuration(a), z = await zipper('c.zip', m); assert.deepEqual([...m.keys()], ['site.json', 'comptes.json', 'poivre.txt', `suggestions/${id}.json`]); assert.ok(![...m.values()].some(x => /ENCLAIR|JOURNAL/.test(x)))
    fs.mkdirSync(b); assert.deepEqual(poserConfiguration(z, b), { comptes: 1, suggestions: 1 }); assert.equal(lu('comptes.json'), comptes); assert.equal(lu('.env'), `POIVRE=${poivre}\n`); assert.equal(lu('site.json'), '{"titre":"T"}'); assert.equal(fs.statSync(path.join(b, 'comptes.json')).mode & 0o777, 0o600); assert.deepEqual(fs.readdirSync(D).sort(), ['a', 'b', 'c.zip'])
    assert.throws(() => poserConfiguration(z, b), /déjà des comptes/); const c = path.join(D, 'c'), B = x => Buffer.from(x)
    for (const [i, [L, e]] of [[[['comptes.json', comptes], ['poivre.txt', poivre], ['../x.json', '{}']], /inattendu/], [[['comptes.json', comptes], ['poivre.txt', poivre + '\nNODE_OPTIONS=x']], /poivre/], [[['comptes.json', '[]'], ['poivre.txt', poivre]], /administrateur/]].entries()) { const f = await zipper(`p${i}.zip`, new Map(L.map(([k, v]) => [k, B(v)]))); assert.throws(() => poserConfiguration(f, c), e); assert.ok(!fs.existsSync(c) && !fs.existsSync(c + '.tmp')) }
  } finally { fs.rmSync(D, { recursive: true }) }
})
test('arbres : une boîte par conjoint, collée sous la première ; emplois à la demande', async () => {
  class N { constructor(t) { this.t = t; this.a = {}; this.e = [] } setAttribute(k, v) { this.a[k] = v } append(...e) { this.e.push(...e) } addEventListener(_, f) { this.clic = f } tous(t) { return [...this.t === t ? [this] : [], ...this.e.flatMap(x => x instanceof N ? x.tous(t) : [])] } get texte() { return this.e.map(x => x instanceof N ? x.texte : x).join('') } }
  globalThis.document = { createElementNS: (_, t) => new N(t) }; const { dessiner } = await import('../src/arbre.js'), d = famille()
  try {
    for (const vue of ['cercle', 'lignes']) {
      const clics = [], boites = o => { const r = dessiner(d, 'a', vue, (n, i) => clics.push(i), new Set(), null, o), g = r.noeuds[0].g; return { g, R: g.tous('rect').filter(x => x.a.class !== 'zone'), texte: g.tous('text').map(x => x.texte).join('|') } }
      const avec = boites({ conjoints: true, emplois: true }); assert.equal(avec.R.length, 2); const [x, y] = avec.R.map(r => r.a); assert.equal(x.y + x.height, y.y); assert.equal(x.width, y.width); assert.match(avec.texte, /Jean Test.*notaire, maire.*b Test/)
      avec.g.tous('g').filter(e => e.a.class === 'case')[1].clic({ stopPropagation() {} }); assert.deepEqual(clics, ['b'])
      const sans = boites({ conjoints: false, emplois: false }); assert.equal(sans.R.length, 0); assert.ok(!/notaire|b Test/.test(sans.texte))
    }
    assert.equal(dessiner(d, 'e', 'ascendance', () => {}, new Set(), null, { conjoints: true }).noeuds[0].g.tous('rect').length, 1)
  } finally { delete globalThis.document }
})
