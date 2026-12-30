import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
// jamais dans les vraies données : le dossier est choisi avant de charger les scripts
process.env.DONNEES = fs.mkdtempSync(path.join(os.tmpdir(), 'donnees-')); process.on('exit', () => fs.rmSync(process.env.DONNEES, { recursive: true, force: true }))
const { rangement, json } = await import('../scripts/lib/rangement.mjs'), { ranger, convertir } = await import('../scripts/lib/conversion.mjs'), { charger, enregistrer, verifier, lieu, dossier } = await import('../scripts/lib/site.mjs'), { reunir } = await import('../src/operations.js'), { rattraper } = await import('../scripts/lib/journal.mjs')
// un site de l'ancien format, converti dans DONNEES
const installer = (brut, d, s) => { const ancien = path.join(d, 'ancien'); ranger(brut, ancien); fs.writeFileSync(path.join(ancien, 'site.json'), JSON.stringify({ id: s, titre: 'Essai', sources: { x: 2000 } })); convertir(ancien, dossier(s)) }

const P = (id, plus) => ({ id, nom: 'Test', prenom: id, prenoms: [id], professions: [], contact: { adresses: [], telephones: [], courriels: [], liens: [] }, notes: [], photos: [], sources: [], ...plus })
const plat = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rangement-')), brut = path.join(d, 'brut'), poser = (f, o) => { const x = path.join(brut, f); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, typeof o === 'string' ? o : JSON.stringify(o)) }
  poser('data/personnes/a.json', P('a', { photos: [{ fichier: 'a-1.jpg' }], documents: [{ fichier: 'acte-1.jpg' }] })); poser('data/personnes/b.json', P('b', { documents: [{ fichier: 'acte-1.jpg' }] })); poser('data/personnes/c.json', P('c'))
  poser('data/graphe.json', { arbres: [], noeuds: ['a', 'b', 'c'], unions: [] }); poser('data/evenements.json', []); poser('data/photos.json', [{ id: 'fete', titre: 'Fête', photos: [{ fichier: 'a-1.jpg', personnes: ['a'] }] }]); poser('data/memoires.json', [{ id: 'recit', titre: 'Récit', personnes: [], texte: [], fichiers: [{ fichier: 'recit-1.pdf' }] }])
  poser('photos/a-1.jpg', 'photo'); poser('photos/c-my71b4to0.jpg', 'retirée'); poser('documents/acte-1.jpg', 'acte'); poser('documents/recit-1.pdf', 'pdf'); return { d, brut, base: path.join(d, 'site') }
}
test('ranger : un dossier complet par personne, le reste en commun', () => {
  const { d, brut, base } = plat()
  try {
    ranger(brut, base); const la = f => fs.existsSync(path.join(base, f)), R = rangement(base)
    for (const f of ['personnes/a/fiche.json', 'personnes/a/photos/a-1.jpg', 'personnes/a/documents/acte-1.jpg', 'personnes/b/documents/acte-1.jpg', 'commun/graphe.json', 'commun/albums/fete/a-1.jpg', 'commun/souvenirs/recit/recit-1.pdf']) assert.ok(la(f), f)
    assert.deepEqual(fs.readdirSync(path.join(base, 'personnes/b')).sort(), ['documents', 'fiche.json']); assert.ok(la('personnes/c/photos/c-my71b4to0.jpg')); assert.deepEqual(R.ids().sort(), ['a', 'b', 'c']); assert.equal(json(R.commun('albums'))[0].id, 'fete')
    assert.equal(fs.readFileSync(R.media('recit-1.pdf'), 'utf8'), 'pdf'); assert.equal(R.media('absente.jpg'), null); assert.equal(R.indexer().get('acte-1.jpg').length, 2); assert.throws(() => ranger(brut, base), /déjà rangé/)
    assert.ok(fs.existsSync(path.join(brut, 'photos/a-1.jpg'))) // la source n'est pas touchée
  } finally { fs.rmSync(d, { recursive: true }) }
})
test('ranger : un fichier absent arrête tout', () => { const { d, brut, base } = plat(); try { fs.rmSync(path.join(brut, 'documents/acte-1.jpg')); assert.throws(() => ranger(brut, base), /acte-1\.jpg/) } finally { fs.rmSync(d, { recursive: true }) } })
test('enregistrer : la photo va chez la personne, une photo déjà rangée est copiée', async () => {
  const { d, brut } = plat(), s = `essai-${process.pid}`, base = dossier(s), jpg = Buffer.from([0xff, 0xd8, 0xff, 1]).toString('base64')
  try {
    installer(brut, d, s); const c = charger(s).personnes.c
    enregistrer(s, [{ type: 'photo', fichier: 'c-1.jpg', base64: jpg }, { type: 'personne', avant: c, valeur: { ...c, photos: [{ fichier: 'c-1.jpg' }, { fichier: 'a-1.jpg' }] } }], {}, { auteur: 'Test' })
    assert.deepEqual(fs.readdirSync(path.join(base, 'personnes/c/photos')).sort(), ['a-1.jpg', 'c-1.jpg', 'c-my71b4to0.jpg']); assert.ok(lieu(s).media('c-1.jpg')); verifier(s)
    enregistrer(s, [{ type: 'personne', valeur: { id: 'bref', nom: 'N', prenom: 'B' } }], {}, { auteur: 'Test' }); assert.equal(rattraper(lieu(s).commun('journal'), charger(s)), null, 'une fiche courte, complétée à la lecture, n’est pas une modification à la main')
    enregistrer(s, [{ type: 'personne', valeur: P('neuf') }], {}, { auteur: 'Test' }); assert.ok(fs.existsSync(path.join(base, 'personnes/neuf/fiche.json')))
    // deux suggestions parties de la même fiche, acceptées l'une après l'autre
    const { ouvrirSuggestions } = await import('../scripts/lib/suggestions.mjs'), S = ouvrirSuggestions(path.join(process.env.DONNEES, 'essai-suggestions')), n = charger(s).personnes.neuf, L = [{ nom: 'Changé' }, { naissance: { date: '1900', lieu: 'Lyon' } }].map(x => S.proposer(charger(s), { auteur: 'Zoé', operations: [{ type: 'personne', avant: n, valeur: { ...n, ...x } }] }))
    for (const id of L) S.accepter(id, charger(s), 'Luc', x => enregistrer(s, x.operations, {}, { auteur: 'Zoé', valide_par: 'Luc' })); const fin = charger(s).personnes.neuf; assert.deepEqual([fin.nom, fin.naissance.date, fin.naissance.lieu], ['Changé', '1900', 'Lyon'])
    assert.throws(() => enregistrer(s, [{ type: 'photo', fichier: 'seule.jpg', base64: jpg }], {}, { auteur: 'Test' }), /rattachée à aucune/); assert.throws(() => enregistrer(s, [{ type: 'photo', fichier: 'c-1.jpg', base64: jpg }], {}, { auteur: 'Test' }), /existe déjà/)
    fs.writeFileSync(path.join(base, 'personnes/b/documents/acte-1.jpg'), 'autre'); assert.throws(() => verifier(s), /deux exemplaires différents/)
  } finally { fs.rmSync(d, { recursive: true }); fs.rmSync(base, { recursive: true, force: true }) }
})
test('fusion : liens, fichiers et doutes passent sur la fiche gardée, l’autre dossier disparaît', async () => {
  const { d, brut } = plat(), s = `fusion-${process.pid}`, base = dossier(s)
  try {
    installer(brut, d, s)
    enregistrer(s, [{ type: 'personne', valeur: { ...P('garde'), naissance: { date: '1700' }, deces: { date: '1754-02-28' }, sources: ['graphe x/a.jpg'] } }, { type: 'personne', valeur: { ...P('double'), nom: 'Autre', naissance: { date: '1700-02-03', lieu: 'Rennes' }, deces: { date: '1757-08-15' }, sources: ['graphe x/b.jpg'], photos: [{ fichier: 'a-1.jpg' }] } }, { type: 'personne', valeur: P('epoux') }, { type: 'personne', valeur: { ...P('enfant'), bapteme: { participants: [{ role: 'parrain', personne: 'double' }] } } },
      { type: 'union', valeur: { id: 'v1', conjoints: ['garde', 'epoux'], enfants: [], statut: 'union' } }, { type: 'union', valeur: { id: 'v2', conjoints: ['epoux', 'double'], enfants: ['enfant'], statut: 'marié', mariage: { date: '1720' } } }], {}, { auteur: 'Test' })
    fs.writeFileSync(path.join(base, 'personnes/double/photos/libre.jpg'), 'x')
    const D = charger(s), op = { type: 'fusion', id: 'double', retiree: D.personnes.double, avant: D.personnes.garde, valeur: reunir(D.personnes.double, D.personnes.garde) }
    assert.throws(() => enregistrer(s, [{ ...op, retiree: P('double') }], {}, { auteur: 'Test' }), /a changé/); assert.ok(fs.existsSync(path.join(base, 'personnes/double')))
    enregistrer(s, [op], {}, { auteur: 'Test' }); verifier(s); const E = charger(s), g = E.personnes.garde
    assert.ok(!fs.existsSync(path.join(base, 'personnes/double'))); assert.deepEqual(fs.readdirSync(path.join(base, 'personnes/garde/photos')).sort(), ['a-1.jpg', 'libre.jpg'])
    assert.equal(g.naissance.date, '1700-02-03'); assert.equal(g.naissance.lieu, 'Rennes'); assert.equal(g.deces.date, '1754-02-28'); assert.deepEqual(g.aVerifier, ['décès : 1754-02-28 (graphe x/a.jpg), 1757-08-15 (graphe x/b.jpg)'])
    const U = E.graphe.unions.filter(u => u.conjoints.includes('garde')); assert.equal(U.length, 1); assert.deepEqual([U[0].id, U[0].enfants, U[0].statut, U[0].mariage], ['v1', ['enfant'], 'marié', { date: '1720' }]); assert.equal(E.personnes.enfant.bapteme.participants[0].personne, 'garde')
  } finally { fs.rmSync(d, { recursive: true }); fs.rmSync(base, { recursive: true, force: true }) }
})
test('suppression : refusée tant que la fiche est liée, puis fiche, dossier et identifications disparaissent', () => {
  const { d, brut } = plat(), s = `suppr-${process.pid}`, base = dossier(s), qui = { auteur: 'Test' }
  try {
    installer(brut, d, s); const u = { id: 'v1', conjoints: ['b', 'c'], enfants: ['a'], statut: 'union' }; enregistrer(s, [{ type: 'union', valeur: u }], {}, qui)
    const D = charger(s), op = { type: 'personne-supprimer', id: 'a', avant: D.personnes.a }, U = D.graphe.unions[0], detacher = { type: 'union', avant: U, valeur: { ...U, enfants: [] } }
    assert.throws(() => enregistrer(s, [op], {}, qui), /enfant dans l’union v1/); assert.throws(() => enregistrer(s, [detacher, { ...op, avant: P('a') }], {}, qui), /a changé/); assert.throws(() => enregistrer(s, [{ ...op, id: 'zz' }], {}, qui), /introuvable/); assert.throws(() => enregistrer(s, [{ ...op, id: '../commun' }], {}, qui), /introuvable/)
    assert.throws(() => enregistrer(s, [detacher, op, { type: 'personne', valeur: P('a') }], {}, qui), /recréée/); assert.ok(fs.existsSync(path.join(base, 'personnes/a/fiche.json'))); assert.equal(charger(s).graphe.unions[0].enfants.length, 1)
    enregistrer(s, [detacher, op], {}, qui); verifier(s); const E = charger(s), J = fs.readFileSync(lieu(s).commun('journal'), 'utf8').trim().split('\n').map(x => JSON.parse(x)).at(-1).operations[1]
    assert.ok(!E.personnes.a && !fs.existsSync(path.join(base, 'personnes/a'))); assert.deepEqual(E.photos[0].photos[0].personnes, []); assert.ok(fs.existsSync(path.join(base, 'commun/albums/fete/a-1.jpg'))); assert.ok(fs.existsSync(path.join(base, 'personnes/b/documents/acte-1.jpg')))
    assert.equal(J.avant.id, 'a'); assert.equal(J.apres, null); assert.deepEqual(J.albums, [{ album: 'fete', fichier: 'a-1.jpg' }]); assert.equal(rattraper(lieu(s).commun('journal'), E), null)
  } finally { fs.rmSync(d, { recursive: true }); fs.rmSync(base, { recursive: true, force: true }) }
})
