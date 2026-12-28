import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
// dossier d'essai, choisi avant de charger le moindre script : jamais les vraies données
process.env.DONNEES = fs.mkdtempSync(path.join(os.tmpdir(), 'donnees-')); process.on('exit', () => fs.rmSync(process.env.DONNEES, { recursive: true, force: true }))
const { normaliser, situer } = await import('../scripts/lib/geocodage.mjs')

// bases fabriquées : aucune vraie adresse, aucun réseau
const zip = (nom, texte) => {
  const n = Buffer.from(nom), z = zlib.deflateRawSync(texte), l = Buffer.alloc(30), c = Buffer.alloc(46), f = Buffer.alloc(22)
  l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(z.length, 18); l.writeUInt16LE(n.length, 26)
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt16LE(n.length, 28)
  f.writeUInt32LE(0x06054b50, 0); f.writeUInt32LE(46 + n.length, 12); f.writeUInt32LE(30 + n.length + z.length, 16)
  return Buffer.concat([l, n, z, c, n, f])
}
const commune = (nom, code, cp, population, lon, lat) => ({ nom, code, codesPostaux: [cp], codeDepartement: code.slice(0, 2), population, centre: { type: 'Point', coordinates: [lon, lat] } })
const BAN = 'numero;rep;nom_voie;code_postal;code_insee;nom_ancienne_commune;lon;lat;alias;nom_ld;nom_afnor'
const ban = (numero, rep, voie, insee, lat, lon, ld = '', cp = '99000') => [numero, rep, voie, cp, insee, '', lon, lat, '', ld, ''].join(';')
const geonames = (nom, lat, lon, classe, code, dept, insee, autres = '') => [1, nom, nom, autres, lat, lon, classe, code, 'FR', '', '00', dept, '000', insee, 0].join('\t')
const ville = (nom, autres, lat, lon, pays, pop) => [1, nom, nom, autres, lat, lon, 'P', 'PPL', pays, '', '', '', '', '', pop].join('\t')

function bases() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'geo-')), ecrire = (n, c) => fs.writeFileSync(path.join(d, n), c)
  ecrire('communes.json', JSON.stringify([commune('Saint-Exemple', '99001', '99000', 8000, 2, 48), commune('Doublon', '99002', '99100', 20000, 3, 47), commune('Doublon', '98001', '98100', 300, 4, 46),
    commune('Pareil', '99003', '99200', 900, 5, 45), commune('Pareil', '98002', '98200', 1200, 6, 44), commune('Paris', '75056', '75014', 2000000, 2.35, 48.86)]))
  ecrire('countryInfo.txt', ['DE\tDEU\t1\tGM\tGermany\tBerlin', 'GB\tGBR\t2\tUK\tUnited Kingdom\tLondon', 'FR\tFRA\t3\tFR\tFrance\tParis'].join('\n'))
  ecrire('FR.zip', zip('FR.txt', [geonames('Le Hameau Perdu', 48.01, 2.01, 'P', 'PPL', '99', '99001'), geonames('Vieuxbourg', 47.02, 3.02, 'A', 'ADM4H', '99', '99002')].join('\n') + '\n'))
  ecrire('cities500.zip', zip('cities500.txt', [ville('Karlsruhe', 'Carlsruhe', 49.00937, 8.40444, 'DE', 300000), ville('London', 'Londres,Lundun', 51.50853, -0.12574, 'GB', 8000000)].join('\n')))
  ecrire('adresses-99.csv.gz', zlib.gzipSync([BAN, ban('1', '', 'Rue de la Gare', '99001', 48.001, 2.001), ban('3', '', 'Rue de la Gare', '99001', 48.002, 2.002), ban('3', 'bis', 'Rue de la Gare', '99001', 48.0025, 2.0025), ban('5', '', 'Rue de la Gare', '99001', 48.003, 2.003),
    ban('2', '', 'Chemin Creux', '99001', 48.02, 2.02, 'Les Essais'), ban('7', '', 'Avenue du Général Test', '99002', 47.005, 3.005)].join('\n')))
  ecrire('lieux-dits-99-beta.csv.gz', zlib.gzipSync('code_insee;nom_lieu_dit;lon;lat\n99001;Les Bruyères;2.03;48.03\n'))
  ecrire('adresses-75.csv.gz', zlib.gzipSync([BAN, ban('10', '', 'Rue Fictive', '75106', 48.85, 2.33, '', '75006'), ban('10', '', 'Rue Fictive', '75114', 48.83, 2.32, '', '75014')].join('\n')))
  ecrire('lieux-dits-75-beta.csv.gz', zlib.gzipSync('code_insee;nom_lieu_dit;lon;lat\n'))
  return d
}
const L = (texte, plus) => ({ texte, numero: null, voie: null, lieudit: null, ville: null, cp: null, dept: null, pays: 'FR', confiance: 'sure', ...plus })
const situe = async entrees => { const d = bases(); try { return await situer(entrees, { cache: d, telecharger: () => assert.fail('réseau') }) } finally { fs.rmSync(d, { recursive: true }) } }

test('normaliser : accents, ponctuation et abréviations', () => {
  assert.equal(normaliser('St-Exémple'), 'saint exemple'); assert.equal(normaliser('12, Av. du Gal. Test'), '12 avenue du general test'); assert.equal(normaliser('r. de l’Œuf'), 'rue de l oeuf')
})
test('adresse, rue, lieu-dit, commune : du plus précis au plus général', async () => {
  const v = { ville: 'St Exemple', dept: '99' }, R = await situe([L('a', { ...v, numero: '3 bis', voie: 'rue de la Gare' }), L('b', { ...v, numero: '99', voie: 'rue de la Gare' }), L('c', { ...v, voie: 'rue des Gares' }), L('d', { ...v, lieudit: 'Les Bruyères' }), L('e', { ...v, lieudit: 'les essais' }), L('f', { ...v, lieudit: 'Hameau Perdu' }), L('g', { ville: 'Le Hameau Perdu' })])
  assert.deepEqual(R[0].gps, { lat: 48.0025, lon: 2.0025, precision: 'adresse', ville: 'Saint-Exemple' }); assert.equal(R[1].gps.precision, 'rue')
  assert.deepEqual(R[2].gps, { lat: 48, lon: 2, precision: 'commune', ville: 'Saint-Exemple' })
  assert.deepEqual(R.slice(3).map(r => [r.gps.precision, r.gps.lat, r.gps.ville]), [['lieu-dit', 48.03, 'Saint-Exemple'], ['lieu-dit', 48.02, 'Saint-Exemple'], ['lieu-dit', 48.01, 'Saint-Exemple'], ['lieu-dit', 48.01, 'Le Hameau Perdu (Saint-Exemple)']])
})
test('homonymes : cp, puis dept, puis la très nettement plus peuplée, sinon rien', async () => {
  const R = await situe([L('a', { ville: 'Doublon' }), L('b', { ville: 'Doublon', cp: '98100' }), L('c', { ville: 'Doublon', dept: '98' }), L('d', { ville: 'Pareil' }), L('e', { ville: 'Pareil', dept: '99' }), L('f', { ville: 'Vieuxbourg' }), L('g', { ville: 'Nulle Part' }), L('h', { ville: 'Saint-Exemple', dept: '24' }), L('i', { ville: 'Doublon', dept: '24' })])
  assert.deepEqual(R.slice(0, 3).map(r => r.gps.lat), [47, 46, 46]); assert.equal(R[3].gps, null); assert.match(R[3].raison, /ambiguë/); assert.equal(R[4].gps.lat, 45)
  assert.deepEqual([R[5].gps.precision, R[5].gps.ville, R[5].gps.lat], ['commune', 'Vieuxbourg (Doublon)', 47.02]); assert.equal(R[6].raison, 'commune introuvable'); assert.equal(R[7].gps.ville, 'Saint-Exemple'); assert.match(R[8].raison, /département 24/)
})
test('Paris : les arrondissements de la BAN', async () => {
  const v = { numero: '10', voie: 'rue Fictive', ville: 'Paris' }, R = await situe([L('a', { ...v, cp: '75014' }), L('b', { ...v, ville: 'Paris VI' }), L('c', { ville: 'Paris XIV' })])
  assert.deepEqual(R.map(r => [r.gps.precision, r.gps.lat, r.gps.ville]), [['adresse', 48.83, 'Paris'], ['adresse', 48.85, 'Paris'], ['commune', 48.86, 'Paris']])
})
test('étranger et lieux inconnus', async () => {
  const R = await situe([L('a', { ville: 'Carlsruhe', pays: 'DE' }), L('b', { ville: 'Londres', pays: 'Angleterre' }), L('c', { pays: 'Allemagne' }), L('d', { ville: 'Introuvable', pays: 'DE' }), L('e', { confiance: 'inconnue', pays: null }), L('f', { pays: null })])
  assert.deepEqual(R[0].gps, { lat: 49.0094, lon: 8.4044, precision: 'commune', ville: 'Carlsruhe, Allemagne' }); assert.equal(R[1].gps.ville, 'Londres, Royaume-Uni')
  assert.deepEqual(R[2].gps, { lat: 51.2, lon: 10.4, precision: 'pays', ville: 'Allemagne' }); assert.equal(R[3].gps.precision, 'pays'); assert.deepEqual([R[4].gps, R[5].gps], [null, null])
})

test('lecture d’une adresse saisie : sans code postal, avec bâtiment, à l’étranger', async () => {
  const { interpreter } = await import('../scripts/lib/lieux.mjs'), lu = t => { const e = interpreter(t); return [e.numero, e.voie, e.cp || e.dept, e.ville, e.pays] }
  assert.deepEqual(lu('3 bis, rue de la Gare, Saint-Exemple'), ['3 bis', 'rue de la Gare', null, 'Saint-Exemple', null]); assert.deepEqual(lu('Bâtiment B, 3 rue de la Gare, 2e étage, 99000 Saint-Exemple'), ['3', 'rue de la Gare', '99000', 'Saint-Exemple', null])
  assert.deepEqual(lu('3 rue de la Gare, 99000 Saint-Exemple, France'), ['3', 'rue de la Gare', '99000', 'Saint-Exemple', null]); assert.deepEqual(lu('76131 Karlsruhe, Allemagne'), [null, null, null, 'Karlsruhe', 'Allemagne']); assert.deepEqual(lu('Londres (Angleterre)').slice(3), ['Londres', 'Angleterre'])
  assert.deepEqual(lu('Doublon (98)'), [null, null, '98', 'Doublon', null]); assert.equal(interpreter('3 rue de la Gare').confiance, 'inconnue'); assert.equal(interpreter('Paris 14e').ville, 'Paris 14e')
  assert.deepEqual(lu('Résidence Test 7, place du Marché 99361 Doublon Cedex 07').slice(0, 3), ['7', 'place du Marché', '99361']); assert.deepEqual(lu('Maison X, 30 Canal du Test, C.S. 30612 99706 Doublon'), ['30', 'Canal du Test', '99706', 'Doublon', null]); assert.deepEqual(lu('3 rue de la Gare, Saint-Exemple 99000'), ['3', 'rue de la Gare', '99000', 'Saint-Exemple', null])
  assert.equal(interpreter('Le Pré, Les Bruyères 99000 Saint-Exemple').lieudit, 'Les Bruyères'); assert.equal(interpreter('Gabon').pays, 'Gabon')
})
test('saisie : chaque proposition se place sur la carte, à l’endroit annoncé', async () => {
  const { ouvrirRecherche } = await import('../scripts/lib/recherche.mjs'), d = bases(), R = ouvrirRecherche(d, { telecharger: () => assert.fail('réseau') }), valeurs = async (t, rue) => (await R.proposer(t, rue)).propositions.map(p => p.valeur)
  try {
    for (const t of ['3 rue de la gare 99000', '3 rue de la ga, saint-ex', '3 rue de la gare saint exemple']) { const [v] = await valeurs(t); assert.equal(v, '3 Rue de la Gare, 99000 Saint-Exemple', t); assert.equal((await R.verifier(v)).gps.precision, 'adresse') }
    assert.deepEqual(await valeurs('doub', false), ['Doublon', 'Doublon (98)']); for (const [v, lat] of [['Doublon', 47], ['Doublon (98)', 46]]) assert.equal((await R.verifier(v)).gps.lat, lat)
    assert.match((await R.proposer('3 rue de la gare')).aide, /ville/); assert.equal((await R.proposer('99 rue de la gare 99000')).propositions[0].detail, 'numéro inconnu dans cette rue'); assert.equal((await R.verifier('99 rue de la gare, 99000 Saint-Exemple')).gps.precision, 'rue'); assert.equal((await R.verifier('Nulle Part')).gps, null); assert.equal((await R.verifier('3 rue de la Gare, 99000 St Exmple')).gps.precision, 'adresse')
  } finally { fs.rmSync(d, { recursive: true }) }
})
test('une position vérifiée pendant la saisie sert aussitôt, et remplace un ancien « introuvable »', async () => {
  const { suivreLieux } = await import('../scripts/lib/gps.mjs'), { lireLieux, ecrireLieux } = await import('../scripts/lib/lieux.mjs'), { lieu, dossier, charger } = await import('../scripts/lib/site.mjs'), { lire, rattraper } = await import('../scripts/lib/journal.mjs'), { ecrire } = await import('../scripts/lib/rangement.mjs'), { versFiche } = await import('../src/gedcomx.js')
  const F = lieu('x').commun('lieux'), g = { lat: 48, lon: 2, precision: 'commune', ville: 'Saint-Exemple' }; try {
    ecrire(lieu('x').fiche('a'), versFiche({ id: 'a', nom: 'T', prenom: 'A', naissance: { lieu: 'Avant' }, deces: { lieu: 'Neuf' } })); ecrireLieux(F, { Avant: null })
    let fini = 0; await suivreLieux('x', { verifies: new Map([['Avant', g], ['Neuf', g]]), chercher: () => assert.fail('déjà vérifiés'), fini: () => fini++ }).lancer(); assert.equal(fini, 1); assert.deepEqual(lireLieux(F), { Avant: g, Neuf: g })
    const J = lire(lieu('x').commun('journal')); assert.deepEqual(J.at(-1).operations.map(o => [o.type, o.id, o.avant, o.apres.lat]), [['lieu', 'Avant', null, 48], ['lieu', 'Neuf', null, 48]]); assert.equal(rattraper(lieu('x').commun('journal'), charger('x')), null)
  } finally { fs.rmSync(dossier('x'), { recursive: true, force: true }) }
})
test('dates saisies : lues en toutes lettres, jours impossibles refusés', async () => {
  const { lireDate } = await import('../src/outils.js'); for (const t of ['28/09/1908', '28.9.1908', '28 septembre 1908', 'le 28 sept. 1908', '28091908', '1908-09-28']) assert.equal(lireDate(t), '1908-09-28', t)
  assert.equal(lireDate('1er août 1900'), '1900-08-01'); assert.equal(lireDate('09/1908'), '1908-09'); assert.equal(lireDate('décembre 1908'), '1908-12'); assert.equal(lireDate('29/02/1904'), '1904-02-29'); for (const t of ['31/02/1900', '29/02/1900', '12/13/1900', '3 jui 1900', 'hier', '0/5/1900']) assert.throws(() => lireDate(t), /Date/, t)
})
