// Sauvegardes : un zip de tout le dossier d'une famille, sauf reglages/, .git et les images que « just export » refait
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
const EXCLUS = ['reglages', 'exports'], exiger = (c, m) => { if (!c) throw new Error(m) }
const arbre = (base, x = '') => fs.readdirSync(path.join(base, x), { withFileTypes: true }).flatMap(e => e.name.startsWith('.') || e.name.endsWith('.tmp') || (!x && EXCLUS.includes(e.name)) ? [] : e.isDirectory() ? arbre(base, path.posix.join(x, e.name)) : e.isFile() ? [path.posix.join(x, e.name)] : [])
const octets = L => { const b = Buffer.alloc(L.reduce((n, [t]) => n + t, 0)); let p = 0; for (const [t, v] of L) { b.writeUIntLE(v, p, t); p += t } return b }

// Écrit le zip dans un flux, fichier par fichier : la mémoire ne dépend pas de la taille des photos
export async function sauvegarder(base, flux) {
  const noms = arbre(base), table = []; let pos = 0; exiger(noms.length < 65535, 'Trop de fichiers pour un zip')
  // les textes sont lus ensemble, avant tout envoi : une modification faite pendant le téléchargement ne les dépareille pas
  const textes = new Map(noms.filter(n => /\.(json|jsonl|md|txt)$/.test(n)).map(n => [n, fs.readFileSync(path.join(base, n))]))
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
export function deplier(zip, vers) {
  const b = fs.readFileSync(zip), fin = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); exiger(fin >= 0, 'Ce fichier n’est pas un zip complet'); let n = 0
  for (let p = b.readUInt32LE(fin + 16), k = b.readUInt16LE(fin + 10); k--;) {
    exiger(b.readUInt32LE(p) === 0x02014b50, 'Zip abîmé'); const methode = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), taille = b.readUInt32LE(p + 20), entiere = b.readUInt32LE(p + 24), l = b.readUInt16LE(p + 28), o = b.readUInt32LE(p + 42), nom = b.toString('utf8', p + 46, p + 46 + l); p += 46 + l + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); if (nom.endsWith('/')) continue
    exiger(!nom.includes('\\') && !path.posix.isAbsolute(nom) && nom.split('/').every(x => x && !x.startsWith('.')) && !EXCLUS.includes(nom.split('/')[0]), `Chemin refusé dans l’archive : ${nom}`); exiger(entiere < 500e6, `${nom} : trop gros`)
    const debut = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), x = b.subarray(debut, debut + taille), c = methode ? zlib.inflateRawSync(x, { maxOutputLength: entiere || 1 }) : x; exiger(zlib.crc32(c) === crc, `${nom} : contenu abîmé`)
    const f = path.join(vers, nom); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c, { flag: 'wx' }); n++
  }
  return n
}
export const nomSauvegarde = (s, version) => `${s}_v${version?.numero ?? 0}_${new Date().toLocaleDateString('sv-SE')}.zip`
