import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { sauver, titre } from '../scripts/lib/depot.mjs'
const op = { type: 'personne', id: 'a', avant: null, apres: { prenom: 'Ana', nom: 'B' } }
test('titre du commit : qui, quoi, validé par qui', () => {
  assert.equal(titre({ version: 3, auteur: 'Yo', operations: [op, op] }), 'v3 : fiche de Ana B, modification de Yo')
  assert.equal(titre({ version: 4, auteur: 'Paul\n\nfaux', valide_par: 'Yo', operations: [op] }), 'v4 : fiche de Ana B, proposition de Paul faux validée par Yo')
  assert.equal(titre({ version: 5, auteur: 'Yo', operations: [], origine: 'fichiers modifiés hors du site' }), 'v5 : fichiers modifiés hors du site, modification de Yo')
})
test('sauver : seulement les données, un commit par version, reprise après un échec', async () => {
  const R = fs.mkdtempSync(path.join(os.tmpdir(), 'depot-')), g = (...a) => execFileSync('git', ['-C', R, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), ecrire = (f, t) => { const c = path.join(R, f); fs.mkdirSync(path.dirname(c), { recursive: true }); fs.writeFileSync(c, t) }
  const version = (n, auteur) => fs.appendFileSync(path.join(R, 'sites/x/commun/journal.jsonl'), JSON.stringify({ version: n, auteur, operations: [op] }) + '\n')
  try {
    ecrire('sites/x/commun/journal.jsonl', ''); ecrire('sites/x/personnes/a/fiche.json', '1'); ecrire('code.js', '1')
    assert.equal(await sauver(R, 'sites/x'), null, 'sans dépôt git, rien')
    g('init', '-q', '-b', 'main'); g('config', 'user.name', 'T'); g('config', 'user.email', 't@example.invalid'); g('config', 'commit.gpgsign', 'false'); g('add', '-A'); g('commit', '-q', '-m', 'début')
    assert.equal(await sauver(R, 'sites/x'), null)
    ecrire('code.js', '2'); g('add', 'code.js'); ecrire('sites/x/site.json', '{}'); ecrire('sites/x/personnes/a/photos/p.jpg', 'p'); version(1, 'Yo')
    await Promise.all([sauver(R, 'sites/x'), sauver(R, 'sites/x')]) // simultanés : un seul commit
    assert.equal(g('log', '--format=%s'), 'v1 : fiche de Ana B, modification de Yo\ndébut'); assert.deepEqual(g('show', '--name-only', '--format=').split('\n'), ['sites/x/commun/journal.jsonl', 'sites/x/personnes/a/photos/p.jpg'])
    assert.equal(g('diff', '--cached', '--name-only'), 'code.js', 'ce qui était préparé le reste')
    fs.writeFileSync(path.join(R, '.git/index.lock'), ''); version(2, 'Yo'); await assert.rejects(sauver(R, 'sites/x')); fs.rmSync(path.join(R, '.git/index.lock')); version(3, 'Zoé')
    assert.match(await sauver(R, 'sites/x'), /^2 versions du journal\n\nv2 : .*Yo\nv3 : .*Zoé$/); assert.equal(g('status', '--porcelain', '--', 'sites/x/personnes', 'sites/x/commun'), '')
  } finally { fs.rmSync(R, { recursive: true, force: true }) }
})
