// Sauvegardes : un zip de tout le dossier d'une famille, sauf reglages/, les fichiers cachés et les images que « just export » refait.
// Configuration : un second zip, à part, avec ce que le serveur lit dans reglages/. Sans le journal des accès, ni MOT_DE_PASSE, en clair et inutile au serveur.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { parseEnv } from 'node:util'
const EXCLUS = ['reglages', 'exports'], exiger = (c, m) => { if (!c) throw new Error(m) }
const arbre = (base, x = '') => fs.readdirSync(path.join(base, x), { withFileTypes: true }).flatMap(e => e.name.startsWith('.') || e.name.endsWith('.tmp') || (!x && EXCLUS.includes(e.name)) ? [] : e.isDirectory() ? arbre(base, path.posix.join(x, e.name)) : e.isFile() ? [path.posix.join(x, e.name)] : [])
const octets = L => { const b = Buffer.alloc(L.reduce((n, [t]) => n + t, 0)); let p = 0; for (const [t, v] of L) { b.writeUIntLE(v, p, t); p += t } return b }

// Écrit le zip dans un flux, fichier par fichier : la mémoire ne dépend pas de la taille des photos
// textes : contenu déjà prêt, { nom => octets }, à la place du dossier
// sans : dossiers à laisser de côté
export async function sauvegarder(base, flux, textes = null, sans = []) {
  const noms = textes ? [...textes.keys()] : arbre(base).filter(f => !sans.includes(f.split('/')[0])), table = []; let pos = 0; exiger(noms.length < 65535, 'Trop de fichiers pour un zip')
  // les textes sont lus ensemble, avant tout envoi : une modification faite pendant le téléchargement ne les dépareille pas
  textes ??= new Map(noms.filter(n => /\.(json|jsonl|md|txt)$/.test(n)).map(n => [n, fs.readFileSync(path.join(base, n))]))
  const ecrire = async b => { exiger(!flux.destroyed, 'Téléchargement interrompu'); pos += b.length; if (!flux.write(b)) await new Promise(ok => { const f = () => { flux.off('drain', f).off('close', f); ok() }; flux.on('drain', f).on('close', f) }) }
  for (const nom of noms) {
    let brut = textes.get(nom); if (!brut) try { brut = await fs.promises.readFile(path.join(base, nom)) } catch (e) { if (e.code === 'ENOENT') continue; throw e } // photo retirée entre-temps
    const texte = textes.has(nom), b = texte ? zlib.deflateRawSync(brut) : brut, n = Buffer.from(nom), commun = [[2, 20], [2, 0x800], [2, texte ? 8 : 0], [2, 0], [2, 0x21], [4, zlib.crc32(brut)], [4, b.length], [4, brut.length], [2, n.length], [2, 0]], debut = pos
    exiger(pos + b.length < 0xffffffff, 'Sauvegarde de plus de 4 Go : copier le dossier à la place'); await ecrire(Buffer.concat([octets([[4, 0x04034b50], ...commun]), n])); await ecrire(b)
    table.push(octets([[4, 0x02014b50], [2, 20], ...commun, [2, 0], [2, 0], [2, 0], [4, 0], [4, debut]]), n)
  }
  const t = Buffer.concat(table), debut = pos; await ecrire(t); await ecrire(octets([[4, 0x06054b50], [2, 0], [2, 0], [2, table.length / 2], [2, table.length / 2], [4, t.length], [4, debut], [2, 0]]))
}
// Déplie une sauvegarde dans un dossier vide. Seuls les chemins simples sont acceptés : une archive piégée ne peut pas écrire ailleurs.
export function deplier(zip, vers, { config = false } = {}) {
  const fd = fs.openSync(zip, 'r'); try { return deplierDe(fd, vers, config) } finally { fs.closeSync(fd) }
}
// fichier par fichier : la taille de l'archive ne compte pas
function deplierDe(fd, vers, config) {
  const total = fs.fstatSync(fd).size, lire = (pos, t) => { exiger(pos + t <= total, 'Zip abîmé'); const x = Buffer.alloc(t); for (let o = 0; o < t;) { const lus = fs.readSync(fd, x, o, t - o, pos + o); exiger(lus, 'Zip abîmé'); o += lus } return x }
  const queue = lire(Math.max(0, total - 65558), Math.min(total, 65558)), fin = queue.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); exiger(fin >= 0 && fin + 22 <= queue.length, 'Ce fichier n’est pas un zip complet')
  const b = lire(queue.readUInt32LE(fin + 16), queue.readUInt32LE(fin + 12)); let n = 0
  for (let p = 0, k = queue.readUInt16LE(fin + 10); k--;) {
    exiger(p + 46 <= b.length && b.readUInt32LE(p) === 0x02014b50, 'Zip abîmé'); const methode = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), taille = b.readUInt32LE(p + 20), entiere = b.readUInt32LE(p + 24), l = b.readUInt16LE(p + 28), o = b.readUInt32LE(p + 42), nom = b.toString('utf8', p + 46, p + 46 + l); p += 46 + l + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); if (nom.endsWith('/')) continue
    if (config) exiger(DE_CONFIG.test(nom), `Fichier inattendu dans la configuration : ${nom}`)
    else exiger(!nom.includes('\\') && !path.posix.isAbsolute(nom) && nom.split('/').every(x => x && !x.startsWith('.')) && !EXCLUS.includes(nom.split('/')[0]), `Chemin refusé dans l’archive : ${nom}`); exiger(entiere < 500e6 && taille < 500e6, `${nom} : trop gros`)
    const h = lire(o, 30), x = lire(o + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), taille), c = methode ? zlib.inflateRawSync(x, { maxOutputLength: entiere || 1 }) : x; exiger(zlib.crc32(c) === crc, `${nom} : contenu abîmé`)
    const f = path.join(vers, nom); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c, { flag: 'wx', ...config && { mode: 0o600 } }); n++
  }
  return n
}
export const nomSauvegarde = (s, version) => `${s}_v${version?.numero ?? 0}_${new Date().toLocaleDateString('sv-SE')}.zip`

const DE_CONFIG = /^(site\.json|comptes\.json|poivre\.txt|suggestions\/[0-9a-f-]{36}\.json)$/, POIVRE = /^[\w+/=-]{32,200}$/
// Ce qu'il faut pour que les mêmes comptes et mots de passe marchent ailleurs. dir : le dossier reglages/
export function configuration(dir) {
  const lire = f => { const c = path.join(dir, f); return fs.existsSync(c) ? fs.readFileSync(c) : null }, m = new Map(), poivre = parseEnv(String(lire('.env') ?? '')).POIVRE
  for (const f of ['site.json', 'comptes.json']) if (lire(f)) m.set(f, lire(f)); if (poivre) m.set('poivre.txt', Buffer.from(poivre))
  if (fs.existsSync(path.join(dir, 'suggestions'))) for (const f of fs.readdirSync(path.join(dir, 'suggestions'))) if (DE_CONFIG.test('suggestions/' + f)) m.set('suggestions/' + f, lire('suggestions/' + f))
  exiger(m.has('comptes.json') && m.has('poivre.txt'), 'Aucun compte à emporter : lancer d’abord « just compte »'); return m
}
// Pose une configuration dans reglages/, seulement s'il n'y a encore ni compte ni poivre. Tout est contrôlé avant la première écriture.
export function poserConfiguration(zip, dir) {
  exiger(!['comptes.json', '.env'].some(f => fs.existsSync(path.join(dir, f))), `${dir} contient déjà des comptes : le renommer d’abord, puis relancer`)
  const T = dir + '.tmp'; fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true, mode: 0o700 })
  try {
    deplier(zip, T, { config: true }); const f = n => path.join(T, n), objet = n => { try { return JSON.parse(fs.readFileSync(f(n), 'utf8')) } catch { throw new Error(`${n} : absent ou illisible`) } }
    const C = objet('comptes.json'), poivre = fs.existsSync(f('poivre.txt')) ? fs.readFileSync(f('poivre.txt'), 'utf8').trim() : ''; exiger(POIVRE.test(poivre), 'poivre.txt : absent ou invalide'); exiger(Array.isArray(C) && C.some(c => c?.role === 'admin' && c.actif && c.mdp?.hash), 'comptes.json : aucun administrateur actif')
    if (fs.existsSync(f('site.json'))) { const x = objet('site.json'); exiger(x && typeof x === 'object' && !Array.isArray(x), 'site.json : format inattendu') }
    const S = fs.existsSync(f('suggestions')) ? fs.readdirSync(f('suggestions')) : []; for (const n of S) objet('suggestions/' + n)
    fs.writeFileSync(f('.env'), `POIVRE=${poivre}\n`, { mode: 0o600 }); fs.rmSync(f('poivre.txt')); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); for (const n of fs.readdirSync(T)) fs.renameSync(f(n), path.join(dir, n))
    return { comptes: C.length, suggestions: S.length }
  } finally { fs.rmSync(T, { recursive: true, force: true }) }
}
export const nomConfiguration = s => `${s}_config_${new Date().toLocaleDateString('sv-SE')}.zip`
