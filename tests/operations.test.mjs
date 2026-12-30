import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { appliquer, validerTout, nouvelId } from '../src/operations.js'
const P = (id, nom = 'Test') => ({ id, nom, prenom: id })
const base = () => ({ personnes: { a: P('a'), b: P('b'), c: P('c') }, graphe: { arbres: [], noeuds: ['a', 'b', 'c'], unions: [{ id: 'u1', conjoints: ['a', 'b'], statut: 'marié', enfants: ['c'] }] }, evenements: [], memoires: [] })

test('ajoute une fiche et son nœud', () => { const d = base(); appliquer(d, { type: 'personne', avant: null, valeur: P('d') }); assert.ok(d.graphe.noeuds.includes('d')); validerTout(d) })
test('refuse d’écraser une fiche modifiée entre-temps', () => { const d = base(); assert.throws(() => appliquer(d, { type: 'personne', avant: P('a', 'Ancien'), valeur: P('a', 'Nouveau') }), /changé/); assert.equal(d.personnes.a.nom, 'Test') })
test('divorce', () => { const d = base(), u = d.graphe.unions[0]; appliquer(d, { type: 'union', avant: u, valeur: { ...u, statut: 'divorcé', divorce: { date: '2020' } } }); assert.equal(d.graphe.unions[0].statut, 'divorcé') })
test('refuse une boucle de filiation et laisse les données intactes', () => { const d = base(); assert.throws(() => appliquer(d, { type: 'union', valeur: { id: 'u2', conjoints: ['c'], statut: 'union', enfants: ['a'] } }), /Boucle/); assert.equal(d.graphe.unions.length, 1) })
test('refuse liens javascript, chemins et identifiants piégés', () => {
  const d = base(), ap = v => () => appliquer(d, { type: 'personne', valeur: v })
  assert.throws(ap({ ...P('x'), contact: { liens: [{ valeur: 'javascript:alert(1)' }] } })); assert.throws(ap(P('../x'))); assert.throws(ap(P('__proto__'))); assert.throws(() => appliquer(d, { type: 'photo', fichier: '../a.jpg', base64: '' }))
})
test('identifiants uniques', () => assert.equal(nouvelId('L’Exemple-Zoé', i => i === 'l-exemple-zoe'), 'l-exemple-zoe-2'))
test('albums : ajoute, protège d’un écrasement, refuse une personne inconnue', () => {
  const d = base(), a = { id: 'noel', titre: 'Noël', photos: [{ fichier: 'noel-1.jpg', personnes: ['a'] }] }
  assert.deepEqual(appliquer(d, { type: 'album', avant: null, valeur: a }).albums, ['noel']); validerTout(d)
  assert.throws(() => appliquer(d, { type: 'album', avant: { ...a, titre: 'Autre' }, valeur: a }), /changé/)
  assert.throws(() => appliquer(d, { type: 'album', avant: a, valeur: { ...a, photos: [{ fichier: 'x.jpg', personnes: ['z'] }] } }), /inconnue/)
  assert.throws(() => appliquer(d, { type: 'album', valeur: { ...a, id: 'b', photos: [{ fichier: '../x.jpg', personnes: [] }] } }))
})
test('refuse un document au nom piégé', () => assert.throws(() => appliquer(base(), { type: 'personne', valeur: { ...P('x'), documents: [{ fichier: '../../etc.jpg' }] } })))
test('flèches : parent, enfant et même génération dans les lignes ; direction à l’écran dans le cercle', async () => {
  const { voisin } = await import('../src/arbre.js'), n = (x, y, prof, parent) => ({ x, y, prof, parent, enfants: [] })
  const r = n(0, 0, 0), a = n(100, -50, 1, r), b = n(100, 50, 1, r), c = n(200, 50, 2, b); r.enfants = [a, b]; b.enfants = [c]; const N = [r, a, b, c]
  assert.equal(voisin(N, c, 'ArrowLeft', 'lignes'), b); assert.equal(voisin(N, b, 'ArrowRight', 'lignes'), c); assert.equal(voisin(N, b, 'ArrowUp', 'lignes'), a); assert.equal(voisin(N, a, 'ArrowUp', 'lignes'), undefined)
  assert.equal(voisin(N, a, 'ArrowDown', 'cercle'), b); assert.equal(voisin(N, c, 'ArrowLeft', 'cercle'), b); assert.equal(voisin(N, r, 'ArrowLeft', 'cercle'), undefined)
})

test('carte complète : enfants sous leurs parents, personne au même endroit, filtre', async () => {
  const { preparer, filtrer, voisinTout } = await import('../src/tout.js'), an = { a: 1800, a2: 1802, b: 1830, b2: 1832, pb2: 1801, c: 1860, c2: 1862, c3: 1864, d: 1990, seul: 1850 }
  const d = { site: {}, personnes: Object.fromEntries(Object.entries(an).map(([id, x]) => [id, { id, nom: 'N', prenom: id, naissance: { date: String(x) } }])), graphe: { unions: [{ id: 'u1', conjoints: ['a', 'a2'], enfants: ['b'] }, { id: 'u0', conjoints: ['pb2'], enfants: ['b2'] }, { id: 'u2', conjoints: ['b', 'b2'], enfants: ['c', 'c2', 'c3'] }, { id: 'u3', conjoints: ['c'], enfants: ['d'] }] } }
  const M = preparer(d, () => null), n = Object.fromEntries(M.noeuds.map(n => [n.id, n]))
  assert.equal(M.noeuds.length, 10); assert.ok(M.noeuds.every(n => Number.isFinite(n.x + n.y)))
  for (const u of d.graphe.unions) { for (const e of u.enfants) assert.ok(n[u.conjoints[0]].y < n[e].y); if (u.conjoints[1]) assert.equal(n[u.conjoints[0]].y, n[u.conjoints[1]].y) }
  for (const a of M.noeuds) for (const b of M.noeuds) assert.ok(a === b || a.y !== b.y || Math.abs(a.x - b.x) > 14, `${a.id} ${b.id}`)
  assert.ok(n.c.x < n.c2.x && n.c2.x < n.c3.x); assert.equal(voisinTout(M.noeuds, n.c, 'ArrowRight'), n.c2); assert.equal(voisinTout(M.noeuds, n.d, 'ArrowUp'), n.c)
  assert.equal(n.d.vie, 'vivant'); assert.equal(n.a.vie, 'mort'); filtrer(M, x => x.vie === 'vivant'); assert.deepEqual(M.noeuds.filter(x => !x.hors).map(x => x.id), ['d'])
})

test('métiers : une même profession écrite de plusieurs façons ; périodes et personnes en vie', async () => {
  const { metier, metiers, naissances, enVie } = await import('../src/chiffres.js')
  for (const [t, m] of [['Notaire à Exempleville', 'notaire'], ['principal clerc de notaire', 'clerc de notaire'], ['Pharmacienne à Exempleville', 'pharmacien'], ['medecin', 'médecin'], ['Expert comptable commissaire aux comptes', 'comptable'], ['maire des Essarts (1874)', 'maire'], ['Vigneron à Jouy', 'vigneron'], ['Tonnelier', 'tonnelier'], ['Adresse vacances : 3 rue X', null], ['SNCF', null]]) assert.equal(metier(t), m, t)
  assert.equal(metiers({ a: { professions: ['notaire royal, notaire'] } }).get('notaire').length, 1)
  const L = [{ naissance: { date: '1700-01-02' }, deces: { date: '1710' } }, { naissance: { date: '1724' } }, { naissance: { date: '1725' } }, {}]
  assert.deepEqual([...naissances(L)], [[1700, 2], [1725, 1]]); assert.deepEqual([1705, 1711, 1730, 1784, 1786].map(a => enVie(L, a)), [1, 0, 2, 2, 0])
})

test('excel : un zip lisible, les bonnes lignes, le texte protégé', async () => {
  const { feuilles, excel } = await import('../src/telecharger.js'), zlib = await import('node:zlib')
  const p = (id, prenom, plus) => ({ id, nom: 'A & <B>', prenom, ...plus }), d = { personnes: { a: p('a', 'Zoé', { naissance: { date: '1720-03-01', precision: 'vers' } }), b: p('b', 'Luc'), c: p('c', '=1+1') }, graphe: { unions: [{ id: 'u1', conjoints: ['a', 'b'], statut: 'marié', enfants: ['c'] }] }, evenements: [] }
  const F = feuilles(d); assert.deepEqual(F.map(f => f.lignes.length), [4, 2, 1]); assert.equal(feuilles(d, ['a'])[0].lignes.length, 2)
  const z = F[0].lignes.find(l => l[1] === 'Zoé'); assert.equal(z[4], 'vers 01/03/1720'); assert.equal(z[5], 1720); assert.match(F[0].lignes.find(l => l[1] === '=1+1')[10], /Zoé.*Luc/)
  const b = Buffer.from(await (await excel(F)).arrayBuffer()); let i = 0, texte = ''; while (b.readUInt32LE(i) === 0x04034b50) { const m = b.readUInt16LE(i + 8), t = b.readUInt32LE(i + 18), deb = i + 30 + b.readUInt16LE(i + 26); texte += m ? zlib.inflateRawSync(b.subarray(deb, deb + t)) : b.subarray(deb, deb + t); i = deb + t }
  assert.equal(b.readUInt32LE(i), 0x02014b50); assert.ok(texte.includes('A &amp; &lt;B&gt;')); assert.ok(!texte.includes('<f>'))
})
test('sexe : la fiche d’abord, sinon le prénom quand il est sans équivoque', async () => {
  const { sexeDe } = await import('../src/sexe.js'), L = [['Anne', 'F'], ['Anne', 'F'], ['Anne'], ['Camille', 'F'], ['Camille', 'M'], ['Camille'], ['Zoé', 'F'], ['Zoé'], ['Anne', 'M']].map(([prenom, sexe], i) => ({ id: 'p' + i, prenom, nom: 'Test', sexe }))
  const D = Object.fromEntries(L.slice(0, 8).map(p => [p.id, p]))
  assert.deepEqual(sexeDe(L[0], D), { sexe: 'F', sur: true }); assert.deepEqual(sexeDe(L[2], D), { sexe: 'F', sur: false })
  assert.equal(sexeDe(L[5], D), null); assert.equal(sexeDe(L[7], D), null); assert.deepEqual(sexeDe(L[8], D), { sexe: 'M', sur: true })
})
test('arbres : aucun nom n’en recouvre un autre de la même génération', async () => {
  class N { setAttribute() {} append() {} addEventListener() {} }
  globalThis.document = { createElementNS: () => new N() }; const { dessiner } = await import('../src/arbre.js')
  const personnes = {}, unions = []; let k = 0
  const creer = prof => { const id = 'p' + k++; personnes[id] = { id, prenom: 'Prénom' + id, nom: 'Nom' }; if (prof < 5) { const enfants = [...Array(k * 7 % 5)].map(() => creer(prof + 1)); if (enfants.length || !prof) unions.push({ id: 'u' + id, conjoints: [id], enfants: enfants.length ? enfants : [creer(1), creer(1), creer(1)] }) } return id }
  creer(0); const racine = 'p0'
  for (const vue of ['cercle', 'lignes']) {
    const { noeuds } = dessiner({ personnes, graphe: { unions } }, racine, vue, () => {})
    for (const a of noeuds) for (const b of noeuds) if (a !== b && a.prof && a.prof === b.prof) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > (a.haut + b.haut) / 2 * .95, `${vue} ${a.id} ${b.id}`)
    assert.ok(noeuds.length > 20)
  }
  delete globalThis.document
})
test('journal : versions, avant et après, altération et modification à la main repérées', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), J = await import('../scripts/lib/journal.mjs'), { differences } = await import('../src/journal.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-')), f = path.join(dir, 'j.jsonl'), d = { ...base(), photos: [] }
  try {
    assert.equal(J.rattraper(f, d).version, 1); assert.equal(J.rattraper(f, d), null)
    const op = { type: 'personne', avant: { nom: 'mensonge' }, valeur: P('a', 'Neuf') }, det = J.decrire(d, op); appliquer(d, op, { ecraser: true }); assert.equal(det.avant.nom, 'Test')
    J.ajouter(f, { auteur: 'Zoé', origine: 'test', operations: [det], etat: J.empreinte(d) }); assert.equal(J.rattraper(f, d), null)
    assert.deepEqual(differences(det.avant, det.apres), [['Nom', 'Test', 'Neuf']])
    d.personnes.b.nom = 'Main'; const main = J.rattraper(f, d); assert.equal(main.origine, 'fichiers modifiés hors du site'); assert.deepEqual(main.operations.map(o => [o.type, o.id, o.avant.nom, o.apres.nom]), [['personne', 'b', 'Test', 'Main']]); const L = J.lire(f); assert.deepEqual(L.map(e => e.version), [1, 2, 3]); J.verifierJournal(L)
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('Zoé', 'Luc')); assert.throws(() => J.ajouter(f, {}), /altéré à la ligne 2/)
  } finally { fs.rmSync(dir, { recursive: true }) }
})
test('journal : fiche retirée et position corrigée à la main notées avec leur contenu ; sans copie de l’état, notées sans détail', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), J = await import('../scripts/lib/journal.mjs'), { ecrireLieux } = await import('../scripts/lib/lieux.mjs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-')), f = path.join(dir, 'j.jsonl'), T = path.join(dir, 'lieux.json'), d = { ...base(), photos: [] }, g = lat => ({ lat, lon: 2, precision: 'commune', ville: 'X' })
  try {
    ecrireLieux(T, { X: g(48) }); J.rattraper(f, d); ecrireLieux(T, { X: g(48), Perdu: null }); assert.equal(J.rattraper(f, d), null, 'un lieu introuvable ne change rien')
    ecrireLieux(T, { X: g(47) }); assert.deepEqual(J.rattraper(f, d).operations, [{ type: 'lieu', id: 'X', avant: g(48), apres: g(47) }]); assert.equal(J.rattraper(f, d), null)
    const b = d.personnes.b; delete d.personnes.b; const [o] = J.rattraper(f, d).operations.filter(o => o.type === 'personne-supprimer'); assert.equal(o.avant.nom, b.nom); assert.equal(o.apres, null)
    fs.rmSync(path.join(dir, '.etat.json.gz')); d.personnes.a.nom = 'Main'; const e = J.rattraper(f, d); assert.match(e.origine, /sans détail/); assert.deepEqual(e.operations, []); J.verifierJournal(J.lire(f))
  } finally { fs.rmSync(dir, { recursive: true }) }
})
test('export complet : version et date dans le nom et les documents, contacts des vivants', async () => {
  const { exportComplet, classeur } = await import('../src/export.js'), d = { ...base(), version: { numero: 12, date: '2026-12-28T10:00:00Z' }, site: { id: 'fam', titre: 'Famille' }, photos: [] }, tel = { telephones: [{ valeur: '01' }] }
  d.personnes.a.contact = tel; d.personnes.b.contact = tel; d.personnes.b.deces = { date: '2000' }
  const F = classeur(d); assert.deepEqual(F.map(f => f.nom), ['À propos', 'Personnes', 'Contacts', 'Unions', 'Évènements', 'Souvenirs', 'Photos']); assert.equal(F[2].lignes.length, 2); assert.equal(F[0].lignes[1][1], 'version 12')
  d.photos = [{ id: 'al', titre: 'Album', groupe: 'G', photos: [{ fichier: 'x.jpg', personnes: ['a'] }] }]; d.memoires = [{ id: 'm', titre: 'Récit', personnes: ['a'], fichiers: [], texte: ['a'.repeat(70000), 'fin'] }]
  const S = classeur(d).find(f => f.nom === 'Souvenirs').lignes.slice(1); assert.equal(S.map(l => l[5]).join('').replaceAll('\n', '').length, 70003); assert.ok(S.every(l => l[5].length < 32000))
  const { nom, blob } = await exportComplet(d, async () => Uint8Array.of(255, 216, 255), 0); assert.match(nom, /^fam_v12_\d{4}-\d\d-\d\d\.zip$/); const t = Buffer.from(await blob.arrayBuffer()).toString('latin1'); for (const x of ['LISEZMOI.txt', '/famille_v12_', 'personnes/a/fiche.json', 'commun/relations.json', '.gedcomx.json', '.ged', 'commun/albums/al/x.jpg']) assert.ok(t.includes(x), x)
  await assert.rejects(exportComplet(d, async () => { throw new Error('absente') }, 0), /absente/)
})
test('comptes : sel, poivre, rôles, compte famille, dernier administrateur', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { ouvrirComptes } = await import('../scripts/lib/comptes.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'comptes-')), f = path.join(dir, 'c.json')
  try {
    assert.throws(() => ouvrirComptes(f, ''), /POIVRE/); const C = ouvrirComptes(f, 'p'.repeat(40)), [a, b] = [await C.creer({ id: 'zoe', nom: 'Zoé', role: 'admin' }), await C.creer({ id: 'luc', nom: 'Luc', role: 'lecteur' })]
    const x = await C.connecter('zoe', a); assert.equal(x.role, 'admin'); assert.ok(x.aChanger); assert.equal(await C.connecter('zoe', b), null); assert.equal(await C.connecter('personne', a), null)
    assert.equal(await ouvrirComptes(f, 'q'.repeat(40)).connecter('zoe', a), null) // sans le bon poivre, rien
    await assert.rejects(C.changerMdp('zoe', a, 'court'), /12/); await C.changerMdp('zoe', a, 'une longue phrase'); assert.equal(await C.connecter('zoe', a), null); assert.equal(C.actif('zoe', x.epoque), null); assert.ok(await C.connecter('zoe', 'une longue phrase'))
    assert.throws(() => C.modifier('zoe', { role: 'lecteur' }), /administrateur/); assert.throws(() => C.supprimer('zoe'), /administrateur/)
    await C.motDePasseFamille('le mot commun'); assert.equal((await C.connecter('famille', 'le mot commun')).role, 'lecteur'); await assert.rejects(C.changerMdp('famille', 'le mot commun', 'autre mot de passe'), /partagé/); assert.throws(() => C.modifier('famille', { role: 'admin' }), /partagé/)
    const t = fs.readFileSync(f, 'utf8'); for (const m of [a, b, 'une longue phrase', 'le mot commun']) assert.ok(!t.includes(m)); assert.equal(new Set(JSON.parse(t).map(c => c.mdp.sel)).size, 3); assert.equal(fs.statSync(f).mode & 0o777, 0o600); assert.ok(C.liste().every(c => !c.mdp && !c.epoque))
  } finally { fs.rmSync(dir, { recursive: true }) }
})
test('suggestions : rien ne change avant validation, conflit repéré, refus motivé', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { ouvrirSuggestions } = await import('../scripts/lib/suggestions.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suggestions-'))
  try {
    const S = ouvrirSuggestions(path.join(dir, 's')), d = { ...base(), photos: [] }, op = n => ({ type: 'personne', avant: P('a'), valeur: P('a', n) }), prop = (n, x) => S.proposer(d, { auteur: 'Zoé', compte: 'famille', operations: [op(n)], ...x })
    assert.throws(() => prop('X', { auteur: ' ' }), /prénom/); assert.throws(() => prop('Test'), /Rien/); assert.throws(() => prop('X', { operations: [{ type: 'personne', avant: null, valeur: P('../x') }] }))
    const un = prop('Un'), deux = prop('Deux'); assert.equal(d.personnes.a.nom, 'Test'); assert.equal(S.liste(d).length, 2)
    S.accepter(un, d, 'Luc', x => x.operations.forEach(o => appliquer(d, o))); assert.equal(d.personnes.a.nom, 'Un'); assert.throws(() => S.accepter(un, d, 'Luc', () => {}), /déjà/)
    assert.match(S.liste(d).find(x => x.id === deux).conflit, /changé/); assert.throws(() => S.accepter(deux, d, 'Luc', () => assert.fail()), /changé/); S.refuser(deux, d, 'Luc', 'déjà fait'); const L = S.liste(d); assert.deepEqual(L.map(x => x.etat).sort(), ['acceptee', 'refusee']); assert.equal(L.find(x => x.id === un).details[0].avant.nom, 'Test')
    assert.throws(() => S.refuser('../../x', d, 'Luc', ''), /introuvable/)
  } finally { fs.rmSync(dir, { recursive: true }) }
})
test('suggestions successives sur une même fiche : elles s’ajoutent, sauf sur la même information', async () => {
  const { reprendre } = await import('../scripts/lib/reprise.mjs'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { ouvrirSuggestions } = await import('../scripts/lib/suggestions.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suggestions-'))
  try {
    const S = ouvrirSuggestions(path.join(dir, 's')), d = { ...base(), photos: [] }; d.personnes.a = { ...P('a'), naissance: { date: '1900' }, notes: ['n1', 'n2'], maj: '2026-01-01' }; const o = d.personnes.a
    const prop = x => S.proposer(d, { auteur: 'Zoé', compte: 'famille', operations: [{ type: 'personne', avant: o, valeur: { ...o, ...x } }] }), ok = id => S.accepter(id, d, 'Luc', x => x.operations.forEach(p => appliquer(d, p)))
    const ids = [prop({ nom: 'Un', maj: '2026-01-03' }), prop({ naissance: { date: '1900', lieu: 'Lyon' }, notes: ['n1 bis', 'n2'], maj: '2026-01-02' }), prop({ naissance: { date: '1900-05' }, notes: ['n1', 'n2', 'n3'] })], rival = prop({ nom: 'Deux' }), note = prop({ notes: ['n1 ter', 'n2'] })
    ids.forEach(ok); const a = d.personnes.a; assert.equal(a.nom, 'Un'); assert.deepEqual(a.naissance, { date: '1900-05', lieu: 'Lyon' }); assert.deepEqual(a.notes, ['n1 bis', 'n2', 'n3']); assert.equal(a.maj, '2026-01-03')
    const L = S.liste(d); assert.match(L.find(x => x.id === rival).conflit, /changé.*Nom/); assert.match(L.find(x => x.id === note).conflit, /Notes/); assert.throws(() => ok(rival), /changé/); assert.equal(L.find(x => x.id === ids[2]).details[0].avant.naissance.lieu, 'Lyon'); assert.ok(L.every(x => !x.operations))
    const u = d.graphe.unions[0], r = reprendre({ ...d, graphe: { ...d.graphe, unions: [{ ...u, enfants: [...u.enfants, 'x'] }] } }, { type: 'union', avant: u, valeur: { ...u, enfants: [...u.enfants, 'y'] } }); assert.deepEqual([...r.valeur.enfants].sort(), [...u.enfants, 'x', 'y'].sort())
    const f = { ...o, naissance: { date: '1900', precision: 'environ' } }; assert.throws(() => reprendre({ ...d, personnes: { a: { ...o, naissance: { date: '1901' } } } }, { type: 'personne', avant: o, valeur: f }), /Naissance/)
  } finally { fs.rmSync(dir, { recursive: true }) }
})
test('branches masquées : descendants et conjoints cachés, remariage et belle-famille respectés, exports complets', async () => {
  const { plieur } = await import('../src/plis.js'), U = (...c) => (...e) => ({ conjoints: c, enfants: e })
  const p = plieur({ graphe: { unions: [U('a', 'b')('c', 'd'), U('c', 'x')('e'), U('y', 'z')('x'), U('e', 'w')('f'), U('d', 'v')('g')] } })
  assert.deepEqual([...p.caches(new Set(['a']))].sort(), ['c', 'd', 'e', 'f', 'g', 'v', 'w', 'x', 'y', 'z']); assert.deepEqual([...p.caches(new Set(['c']))].sort(), ['e', 'f', 'w']); assert.equal(p.nombre('c'), 3)
  assert.equal(p.caches(new Set()).size, 0); assert.equal(p.nombre('f'), 0); assert.deepEqual(p.coupables(new Set(['c', 'd']), 'f'), ['c'])
})
test('carte : masquer les personnes filtrées resserre les autres sans les superposer, et tout revient ensuite', async () => {
  const { preparer, filtrer, boiteDe } = await import('../src/tout.js'), personnes = {}, unions = []; const p = (id, an) => { personnes[id] = { id, prenom: id, nom: 'T', naissance: { date: String(an) } } }
  p('r', 1850); p('s', 1852); const E = []; for (let i = 0; i < 12; i++) { p('e' + i, 1880 + i); p('c' + i, 1881 + i); E.push('e' + i); const F = []; for (let j = 0; j < 4; j++) { p(`f${i}x${j}`, 1910 + i); F.push(`f${i}x${j}`) } unions.push({ id: 'u' + i, conjoints: ['e' + i, 'c' + i], enfants: F }) } unions.push({ id: 'u', conjoints: ['r', 's'], enfants: E })
  const M = preparer({ personnes, graphe: { unions }, site: {} }, () => null), avant = M.noeuds.map(n => n.x), large = boiteDe(M)[2]
  filtrer(M, n => n.an < 1900, true); const V = M.noeuds.filter(n => !n.cache); assert.equal(V.length, 26); assert.ok(boiteDe(M)[2] < large)
  const L = V.filter(n => n.id[0] !== 'r' && n.id !== 's').map(n => n.x).sort((a, b) => a - b); for (let i = 1; i < L.length; i++) assert.ok(L[i] - L[i - 1] > 15.9)
  assert.ok(M.liens.filter(l => !l.cache).every(l => l.pts.every(Number.isFinite) && !l.b.cache)); filtrer(M, null, true); assert.deepEqual(M.noeuds.map(n => n.x), avant); assert.ok(M.liens.every(l => !l.cache))
})
test('GPS : posé d’après le libellé, retiré quand le lieu change, ligne à part dans le journal', async () => {
  const { completer, interpreter, libelles } = await import('../scripts/lib/lieux.mjs'), { differences } = await import('../src/journal.js'), R = { lat: 48.11, lon: -1.68, precision: 'commune', ville: 'Rennes' }, T = { Rennes: R, Nulle: null }
  const p = { ...P('a'), naissance: { date: '1900', lieu: 'Rennes' }, contact: { adresses: [{ type: 'domicile', valeur: 'Nulle', gps: R }, { type: 'domicile', valeur: 'Neuve' }] } }, v = completer(T, { type: 'personne', valeur: p }).valeur
  assert.deepEqual(v.naissance.gps, R); assert.equal(v.contact.adresses[0].gps, undefined); assert.equal(v.contact.adresses[1].gps, undefined); assert.equal(p.naissance.gps, undefined)
  assert.deepEqual(completer(T, { type: 'personne', valeur: { ...p, naissance: { lieu: 'Nulle', gps: R } } }).valeur.naissance, { lieu: 'Nulle' }); assert.deepEqual(completer(T, { type: 'union', valeur: { mariage: { lieu: 'Rennes' } } }).valeur.mariage.gps, R)
  const d = { personnes: { a: p }, graphe: { unions: [] } }; assert.deepEqual(libelles(d), ['Rennes', 'Nulle', 'Neuve'])
  assert.deepEqual(differences({ naissance: p.naissance }, { naissance: v.naissance }), [['Coordonnées GPS', '', 'Rennes (48.11, -1.68)']])
  const i = interpreter('12 bis, rue des Lilas 35000 Rennes'); assert.deepEqual([i.numero, i.voie, i.cp, i.ville], ['12 bis', 'rue des Lilas', '35000', 'Rennes']); assert.equal(interpreter('Passy(74)').dept, '74'); assert.throws(() => appliquer(base(), { type: 'personne', avant: P('a'), valeur: { ...P('a'), naissance: { gps: { lat: 'x', lon: 1 } } } }), /GPS/)
})
test('carte géographique : un point par lieu situé, adresses des seuls vivants, année estimée par les proches', async () => {
  const { lieuxDe, anneesDe, aUnLieu } = await import('../src/geo.js'), gps = { lat: 48, lon: 2, precision: 'commune', ville: 'X' }, d = { personnes: { a: { id: 'a', naissance: { date: '1800', lieu: 'X', gps }, deces: { date: '1870' }, contact: { adresses: [{ valeur: 'X', gps }] } }, b: { id: 'b' }, c: { id: 'c', contact: { adresses: [{ valeur: 'X', gps }] } } }, graphe: { unions: [{ conjoints: ['a', 'b'], enfants: ['c'], mariage: { lieu: 'X', gps } }] } }
  assert.equal(anneesDe(d).get('c'), 1828); const L = lieuxDe(d); assert.deepEqual(L.map(x => x.p.id + x.genre).sort(), ['amariage', 'anaissance', 'bmariage', 'cadresse']); assert.equal(aUnLieu(d, 'b'), true)
})

test('données piégées : identifiants d’objet, champs inconnus, types et longueurs refusés', () => {
  const d = base(), non = (op, m) => assert.throws(() => appliquer(base(), { avant: null, ...op }), m), pers = x => ({ type: 'personne', valeur: { ...P('x'), ...x } })
  non({ type: 'union', valeur: { id: 'u9', conjoints: ['constructor'], enfants: [], statut: 'marié' } }, /fiche inconnue/)
  for (const x of [{ id: 'z'.repeat(121) }, { nom: 'a'.repeat(201) }, { notes: [{ x: 1 }] }, { notes: 'texte' }, { professions: [null] }, { residences: [null] }, { contact: [] }, { contact: { liens: [{ valeur: 'javascript:alert(1)' }] } }, { bourrage: 'b' }, { naissance: { date: ['1900'] } }, { naissance: { participants: [{ personne: 'a', role: 'x' }] } }]) non(pers(x))
  appliquer(d, { avant: null, ...pers({ notes: ['une note'], residences: [{ lieu: 'Paris', date: '1900' }] }) }); assert.ok(d.personnes.x)
  assert.ok(nouvelId('Nom '.repeat(100), () => false).length <= 80)
})
test('à préciser : textes clairs, un point réglé disparaît', async () => {
  const { clair, points } = await import('../src/precisions.js')
  assert.equal(clair('naissance : 1901-02-03 (fiche), 1901-02-04 (graphe x/arbre_test.gif)'), 'Naissance : 03/02/1901 d’après la fiche, 04/02/1901 d’après l’arbre arbre_test')
  assert.equal(clair('mariage avec Zoé Test : 1902-03-04 (fiche), 1902-05-06 (répertoire rep_test.html)'), 'Mariage avec Zoé Test : 04/03/1902 d’après la fiche, 06/05/1902 d’après le répertoire rep_test')
  assert.equal(clair('Lecture ou information douteuse (graphe x/y.jpg) : nom écrit Tset'), 'Nom écrit Tset (d’après l’arbre y)')
  const q = { id: 'q', theme: 't', texte: 'Qui ?', personnes: [] }, d = { ...base(), questions: [q] }; d.personnes = { ...d.personnes, a: { ...d.personnes.a, aVerifier: ['un doute', 'un autre'] } }
  const L = points(d), fiche = L.find(x => x.texte.includes('Un doute')); assert.deepEqual(fiche.personnes, ['a']); const op = fiche.regler(); assert.deepEqual(op.valeur.aVerifier, ['un autre']); appliquer(d, op)
  assert.throws(() => appliquer(d, { type: 'question-supprimer', id: 'q', avant: { ...q, texte: 'autre' } })); appliquer(d, L.find(x => x.genre === 'question').regler()); assert.deepEqual(d.questions, [])
})
test('à préciser : un désaccord tient en une ligne, daté, et vaut pour les deux conjoints', async () => {
  const { points, contestees } = await import('../src/precisions.js')
  const d = base(); d.site = { sources: { fiches_x: 2007, cercle: 2016 } }
  d.personnes = { a: { ...P('a'), prenom: 'Anne', nom: 'A', sources: ['fiches_x/personnage&1.htm'], aVerifier: ['naissance : 1901-02-03 (fiche), 1901-02-04 (graphe x/cercle.gif)', 'naissance : 1901-02-03 dans la fiche, 1901-02-04 dans la page Évènements', 'mariage avec Bob B : 1990 (fiche), 1991 (graphe x/arbre.gif)'] }, b: { ...P('b'), prenom: 'Bob', nom: 'B', aVerifier: ['mariage avec Anne A : 1990 (fiche), 1991 (graphe x/cercle.gif)'] } }
  d.graphe = { ...d.graphe, noeuds: ['a', 'b'], unions: [{ id: 'u1', conjoints: ['a', 'b'], enfants: [], statut: 'marié' }] }; d.questions = []
  const L = points(d).filter(x => x.genre === 'source'); assert.equal(L.length, 2)
  assert.equal(L[0].texte, '[[a]] : Naissance : 03/02/1901 d’après la fiche (2007) ; 04/02/1901 d’après l’arbre cercle (2016) et la page Évènements')
  assert.equal(L[1].texte, '[[a]] et [[b]] : Mariage : 1990 d’après la fiche (2007) ; 1991 d’après l’arbre arbre et l’arbre cercle (2016)')
  assert.deepEqual([...contestees(d, 'a')], ['naissance', 'u1']); assert.deepEqual([...contestees(d, 'b')], ['u1'])
  assert.deepEqual(L[0].regler().valeur.aVerifier, d.personnes.a.aVerifier.slice(2)); const O = L[1].regler(); assert.equal(O.length, 2); assert.ok(!O[1].valeur.aVerifier)
})
test('carte : un point par ville, au centre de la commune ; homonymes éloignés et pays à part', async () => {
  const { villesDe } = await import('../src/geo.js'), pt = (ville, lat, lon, precision) => ({ gps: { ville, lat, lon, precision } }), L = [pt('Nantes', 47.23, -1.56, 'adresse'), pt('Nantes', 47.21, -1.55, 'commune'), pt('Saint-Denis', 48.9, 2.3, 'rue'), pt('Saint-Denis', 48.94, 2.4, 'rue'), pt('Saint-Denis', -20.9, 55.4, 'commune'), pt('Nantes', 47.2, -1.5, 'pays')], V = L.map(x => villesDe(L).get(x))
  assert.equal(V[0].cle, V[1].cle); assert.deepEqual([V[0].lat, V[0].lon], [47.21, -1.55]); assert.equal(V[2].cle, V[3].cle); assert.ok(Math.abs(V[2].lat - 48.92) < 1e-9); assert.equal(new Set(V.map(v => v.cle)).size, 4)
})
test('lien : le nom de chaque parenté, le chemin le plus court, et les deux quand un mariage l’abrège', async () => {
  const { chercherLien, parente, placer } = await import('../src/lien.js'), p = (id, sexe) => [id, { id, prenom: id, nom: 'T', sexe }], u = (id, conjoints, enfants, statut = 'marié') => ({ id, conjoints, enfants, statut })
  const d = { personnes: Object.fromEntries([p('Gp', 'M'), p('Gm', 'F'), p('Luc', 'M'), p('Zoe', 'F'), p('Max', 'M'), p('Lea', 'F'), p('Tom', 'M'), p('Eve', 'F'), p('Bru', 'F'), p('Demi', 'M'), p('Autre', 'F'), p('Seul', 'M'), p('Inconnu')]), graphe: { unions: [u('1', ['Gp', 'Gm'], ['Luc', 'Zoe']), u('2', ['Luc', 'Bru'], ['Tom', 'Inconnu']), u('3', ['Zoe', 'Max'], ['Eve']), u('4', ['Tom', 'Lea'], []), u('5', ['Gp', 'Autre'], ['Demi'], 'divorcé')] } }, dit = (a, b) => chercherLien(d, a, b)?.phrase
  for (const [a, b, t] of [['Gp', 'Luc', 'le père de Luc'], ['Tom', 'Gm', 'le petit-fils de Gm'], ['Luc', 'Zoe', 'le frère de Zoe'], ['Zoe', 'Tom', 'la tante de Tom'], ['Eve', 'Luc', 'la nièce de Luc'], ['Tom', 'Eve', 'le cousin germain d’Eve'], ['Demi', 'Luc', 'le demi-frère de Luc'], ['Max', 'Zoe', 'le mari de Zoe'], ['Autre', 'Gp', 'l’ex-femme de Gp'], ['Bru', 'Gp', 'la belle-fille de Gp'], ['Gm', 'Bru', 'la belle-mère de Bru'], ['Max', 'Luc', 'le beau-frère de Luc'], ['Max', 'Tom', 'l’oncle par alliance de Tom'], ['Lea', 'Eve', 'la cousine germaine par alliance d’Eve'], ['Max', 'Bru', 'le mari de la sœur du mari de Bru'], ['Inconnu', 'Bru', 'le fils ou la fille de Bru']]) assert.equal(dit(a, b), `${a} T est ${t} T.`)
  assert.equal(chercherLien(d, 'Seul', 'Luc'), null); assert.equal(chercherLien(d, 'Luc', 'Luc'), null); assert.equal(chercherLien(d, 'Luc', 'Zoe').pas[0].avec, 'Gm'); assert.equal(chercherLien(d, 'Demi', 'Luc').pas[0].avec, undefined)
  assert.deepEqual([parente(0, 4)[0], parente(3, 3)[1], parente(2, 3)[0], parente(1, 4)[1], parente(4, 1)[0]], ['arrière-arrière-grand-père', 'cousine issue de germain', 'cousin au 5ᵉ degré', 'arrière-grand-tante', 'arrière-petit-neveu'])
  // cousins germains mariés : le mariage d'abord, le sang ensuite
  const m = { ...d, graphe: { unions: [...d.graphe.unions, u('6', ['Tom', 'Eve'], [])] } }, r = chercherLien(m, 'Tom', 'Eve'); assert.equal(r.phrase, 'Tom T est le mari d’Eve T.'); assert.match(r.sang.phrase, /cousin germain/)
  const L = placer('Tom', chercherLien(d, 'Tom', 'Eve').pas); assert.deepEqual(L.map(x => [x.x, x.y]), [[0, 2], [0, 1], [.5, 0], [1, 1], [1, 2]])
})
test('prénoms et âges au décès : écritures réunies, inconnus écartés, dates incomplètes', async () => {
  const { prenoms, ageAuDeces, mediane } = await import('../src/demographie.js'), L = prenoms([{ prenom: 'Jean-Baptiste' }, { prenom: 'Jean Baptiste', prenoms: ['Jean Baptiste', 'Marie'] }, { prenom: 'Jean-Baptiste' }, { prenom: '?' }, { prenom: 'X' }])
  assert.deepEqual(L.map(x => [x.nom, x.gens.length]), [['Jean-Baptiste', 3], ['Marie', 1]])
  const a = (n, d, x) => ageAuDeces({ naissance: { date: n }, deces: { date: d, ...x } }); assert.deepEqual([a('1800-05-10', '1850-05-09'), a('1800', '1850-01-01'), a('1800', undefined), a('1850', '1800'), a('1800', '1850', { precision: 'avant' })], [49, 50, null, null, null]); assert.deepEqual([mediane([3, 1, 2]), mediane([1, 4]), mediane([])], [2, 3, null])
})
test('fratrie : demi-frères par parent commun, sans doublon ; un parent inconnu est signalé', async () => {
  const { fratrie } = await import('../src/lien.js'), ids = ['pa', 'ma', 'x', 'y', 'moi', 'frere', 'jumeau', 'dp', 'dm', 'flou', 'aine'], u = (id, conjoints, enfants) => ({ id, conjoints, enfants, statut: 'union' })
  const d = { personnes: Object.fromEntries(ids.map(i => [i, { id: i, prenom: i, nom: 'T', ...(i === 'aine' && { naissance: { date: '1900' } }), ...(i === 'dp' && { naissance: { date: '1910' } }) }])), graphe: { unions: [u('1', ['pa', 'ma'], ['moi', 'frere']), u('2', ['pa', 'x'], ['dp', 'aine']), u('3', ['ma', 'y'], ['dm']), u('4', ['pa'], ['flou']), u('5', ['ma', 'pa'], ['jumeau'])] } }, r = fratrie(d, 'moi')
  assert.deepEqual(r.entiers, ['frere', 'jumeau']); assert.deepEqual(r.demis.map(x => [x.id, x.par, x.sur]), [['aine', 'pa', true], ['dp', 'pa', true], ['flou', 'pa', false], ['dm', 'ma', true]]); assert.deepEqual(fratrie(d, 'pa'), { entiers: [], demis: [] })
})
test('sessions : gardées après un redémarrage, fermées par déconnexion, mot de passe changé ou durée passée', async () => {
  const { ouvrirSessions } = await import('../scripts/lib/sessions.mjs'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'sessions-')), f = path.join(d, 'sessions.json'), JOUR = 864e5; let epoque = 'e1'; const actif = (id, e) => e === epoque ? { id } : null
  try {
    const a = ouvrirSessions(f, JOUR), j = a.ouvrir('zoe', 'e1'), k = a.ouvrir('zoe', 'e1'); assert.ok(!fs.readFileSync(f, 'utf8').includes(j)); assert.equal(fs.statSync(f).mode & 0o777, 0o600)
    let b = ouvrirSessions(f, JOUR); assert.equal(b.compte(j, actif).id, 'zoe'); assert.equal(b.compte('faux', actif), null); assert.equal(b.compte(Object.keys(JSON.parse(fs.readFileSync(f)))[0], actif), null)
    b.fermer(k); b = ouvrirSessions(f, JOUR); assert.equal(b.compte(k, actif), null); assert.ok(b.compte(j, actif)); epoque = 'e2'; assert.equal(b.compte(j, actif), null); epoque = 'e1'; assert.equal(ouvrirSessions(f, JOUR).compte(j, actif), null)
    const v = ouvrirSessions(f, 1).ouvrir('zoe', 'e1'); await new Promise(r => setTimeout(r, 5)); assert.equal(ouvrirSessions(f, JOUR).compte(v, actif), null)
    fs.writeFileSync(f, '{abîmé'); assert.equal(ouvrirSessions(f, JOUR).compte(j, actif), null)
  } finally { fs.rmSync(d, { recursive: true }) }
})
test('mesure d’audience : seulement avec un identifiant valable, sans les noms des fiches', async () => {
  const { mesurer } = await import('../scripts/lib/mesure.mjs'), html = fs.readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), id = '00000000-0000-4000-8000-000000000000'
  for (const x of [undefined, null, '', 'x"><script>', 12]) assert.equal(mesurer(html, x), html)
  const m = mesurer(html, id); assert.ok(m.includes(`data-website-id="${id}" data-exclude-hash="true"`)); assert.ok(m.includes("script-src 'self' https://cloud.umami.is; connect-src 'self' https://gateway.umami.is;"))
})

test('carte, autour d’un lieu : distance à vol d’oiseau, cercle au bon rayon, ni pays seul ni la personne au centre', async () => {
  const { distance, cercle, autour } = await import('../src/geo.js'), paris = { lat: 48.8566, lon: 2.3522 }, lyon = { lat: 45.764, lon: 4.8357 }, pt = (id, gps) => ({ p: { id }, gps })
  assert.ok(Math.abs(distance(paris, lyon) - 392) < 2); assert.equal(distance(paris, paris), 0)
  for (const b of cercle(paris, 200)) assert.ok(Math.abs(distance(paris, b) - 200) < 1e-6)
  const L = [pt('a', paris), pt('b', { lat: 48.8, lon: 2.13 }), pt('c', lyon), pt('d', { ...paris, precision: 'pays' })]
  assert.deepEqual(autour(L, paris, 50).map(x => x.p.id), ['a', 'b']); assert.deepEqual(autour(L, { ...paris, id: 'a' }, 400).map(x => x.p.id), ['b', 'c'])
})
