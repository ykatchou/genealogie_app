// Fichiers à télécharger : arbres en SVG, fiches en Excel. Partagé entre le site et scripts/exporter.mjs
import { nomComplet, annees, annee, dateCourte } from './outils.js'
import { PICTOS, PALE } from './sexe.js'
import { evenementsDe, participantsDe } from './evenements.js'
import { melanger } from './pierre.js'

const ech = t => String(t).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export function enregistrer(blob, nom) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1e4) }

// ---------- SVG : le style et les polices sont dans le fichier, qui s'ouvre donc partout
export const styleSvg = (style, polices) => style.split('\n').find(l => l.includes('.noeud .nom')).match(/\.(?:liens|anneau|noeud|zone)[^{}]*\{[^{}]*\}/g).filter(r => !/hover|cursor|choisi|focus/.test(r)).join('') + 'text{font-family:Ysabeau,Helvetica,Arial,sans-serif}.titre{font-family:Garamond,Georgia,serif}' + polices
const jour = () => new Date().toLocaleDateString('fr-FR')
export function svgArbre({ boite: [x, y, w, h], contenu, titre, total, generations, css, version }) {
  const T = Math.max(24, w / 60), haut = T * 2.4, W = Math.ceil(w), H = Math.ceil(h + haut)
  return { W, H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x} ${y - haut} ${w} ${h + haut}"><style>${css}</style><rect x="${x}" y="${y - haut}" width="${w}" height="${h + haut}" fill="#f7f9fa"/><text class="titre" x="${x + T}" y="${y - haut + T * 1.4}" font-size="${T}" fill="#1d2b4a">${ech(titre)}<tspan font-size="${T * .5}" fill="#53617a">  ${total} personnes, ${generations} générations, ${version ? version + ', ' : ''}au ${jour()}</tspan></text>${contenu}</svg>` }
}
// La carte complète, comme sur le site : les noms à la verticale sous chaque point. Les personnes écartées par un filtre restent en pâle, sans nom.
export function svgTout(M, boite, css, version) {
  const [x, y, w, h] = boite.map(Math.round), v = n => Math.round(n * 10) / 10, W = w + 120, H = h + 300, X = x - 120, Y = y - 300, coupe = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t
  const personne = n => {
    const a = annees(n.p), d = n.sx ? 19 : 8, picto = n.sx && !n.hors ? `<path d="${PICTOS[n.sx.sexe].trace}" fill="${PICTOS[n.sx.sexe].couleur}"${n.sx.sur ? '' : ` opacity="${PALE}"`} transform="translate(8 -6) scale(.75)"/>` : ''
    return `<g class="noeud" transform="translate(${v(n.x)} ${v(n.y)}) rotate(90)"${n.hors ? ' opacity=".15"' : ''}><circle r="4" fill="${n.p.deces ? '#f7f9fa' : n.c}" stroke="${n.c}" stroke-width="2"/>${picto}${n.hors ? '' : `<text class="nom" x="${d}" y="4" fill="#1d2b4a">${ech(coupe(nomComplet(n.p), Math.floor((180 - d - a.length * 5.4) / 6.5)))} <tspan class="dates">${ech(a)}${n.caches ? ` (+${n.caches})` : ''}</tspan></text>`}</g>`
  }
  return { W, H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${X} ${Y} ${W} ${H}"><style>${css}</style><rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="#f7f9fa"/><text class="titre" x="${X + 60}" y="${Y + 160}" font-size="130" fill="#1d2b4a">Toute la famille<tspan font-size="65" fill="#53617a">  ${M.noeuds.filter(n => !n.hors).length} personnes${M.masques.length ? ` (${M.masques.length} masquées)` : ''}, ${version ? version + ', ' : ''}au ${jour()}</tspan></text>${M.xPart === null ? '' : `<text class="titre" x="${v(M.xPart)}" y="${v(M.yPart)}" font-size="60" fill="#53617a">Sans ${M.masques.length ? 'lien visible' : 'parenté connue'} avec les autres</text>`}${M.lignes.map(l => `<path d="M${X} ${l.y}H${X + W}" stroke="#e3e9ed"/><text x="${X + 15}" y="${l.y - 8}" font-size="26" fill="#53617a">vers ${Math.round(l.an / 10) * 10}</text>`).join('')}${M.liens.filter(l => !l.cache).map(l => `<path d="M${l.pts.map(v).join(' ')}" fill="none" stroke="${l.proche ? '#53617a' : melanger(l.enfant ? l.b.c : l.a.c, l.hors ? .85 : .4)}" stroke-width="1.4"${l.proche ? ' stroke-dasharray="6 6" opacity=".5"' : ''}/>`).join('')}${M.noeuds.filter(n => !n.cache).map(personne).join('')}</svg>` }
}

// ---------- Excel
// Excel ne connaît pas les dates d'avant 1900 : dates en texte, et l'année à part, en nombre, pour trier
const jourDe = x => x ? [x.precision, dateCourte(x.date)].filter(Boolean).join(' ') : '', an = x => +annee(x) || '', liste = (L, f = x => x) => (L || []).map(f).filter(Boolean).join(' ; ')
const pos = x => x?.gps && x.gps.precision !== 'pays' ? `${x.gps.lat}, ${x.gps.lon}` : ''
export function feuilles(d, ids) {
  const P = d.personnes, garde = new Set(ids || Object.keys(P)), nom = i => P[i] ? nomComplet(P[i]) + (annees(P[i]) ? ` (${annees(P[i])})` : '') : i, val = x => x.valeur + ([x.type, x.source].some(Boolean) ? ` (${[x.type, x.source && 'source : ' + x.source].filter(Boolean).join(', ')})` : ''), fich = f => f.fichier + (f.legende ? ` : ${f.legende}` : '')
  const U = new Map(), nes = new Map(); for (const u of d.graphe.unions) { for (const i of u.conjoints) (U.get(i) || U.set(i, []).get(i)).push(u); for (const e of u.enfants) if (!nes.has(e)) nes.set(e, u) }
  const pers = [...garde].map(i => P[i]).filter(Boolean).sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr') || (an(a.naissance) || 9999) - (an(b.naissance) || 9999))
  const present = e => `${e.role}${e.fait ? ` (${{ naissance: 'naissance', bapteme: 'baptême', deces: 'décès', sepulture: 'sépulture' }[e.fait]})` : ''} : ${nom(e.personne)}`, col = [['Nom', 20, p => p.nom], ['Prénom', 20, p => p.prenom], ['Tous les prénoms', 26, p => (p.prenoms || []).join(' ')], ['Sexe', 7, p => p.sexe], ['Naissance', 14, p => jourDe(p.naissance)], ['Année de naissance', 12, p => an(p.naissance)], ['Lieu de naissance', 24, p => p.naissance?.lieu], ['Décès', 14, p => jourDe(p.deces)], ['Année de décès', 12, p => an(p.deces)], ['Lieu de décès', 24, p => p.deces?.lieu],
    ['Parents', 44, p => liste(nes.get(p.id)?.conjoints, nom)], ['Conjoints', 40, p => liste(U.get(p.id)?.flatMap(u => u.conjoints).filter(i => i !== p.id), nom)], ['Enfants', 44, p => liste(U.get(p.id)?.flatMap(u => u.enfants), nom)], ['Métiers', 30, p => liste(p.professions)],
    ['Adresses', 40, p => liste(p.contact?.adresses, val)], ['Téléphones', 24, p => liste(p.contact?.telephones, val)], ['Courriels', 28, p => liste(p.contact?.courriels, val)], ['Liens', 24, p => liste(p.contact?.liens, val)],
    ['GPS de naissance', 20, p => pos(p.naissance)], ['GPS des adresses', 26, p => liste(p.contact?.adresses, pos)], ['Baptême', 26, p => p.bapteme && [jourDe(p.bapteme), p.bapteme.paroisse, p.bapteme.lieu].filter(Boolean).join(', ')], ['Sépulture', 26, p => p.sepulture && [jourDe(p.sepulture), p.sepulture.lieu].filter(Boolean).join(', ')], ['Célibataire', 11, p => p.celibataire ? 'oui' : ''], ['Résidences', 30, p => liste(p.residences, r => [dateCourte(r.date), r.lieu].filter(Boolean).join(' : '))], ['Diplômes', 22, p => liste(p.diplomes)], ['Décorations', 22, p => liste(p.decorations)], ['Entourage', 26, p => liste(participantsDe(p), present)], ['Notes', 44, p => liste(p.notes)], ['À vérifier', 34, p => liste(p.aVerifier)], ['Sources', 36, p => liste(p.sources)], ['Archives', 30, p => liste(p.archives)], ['Photos', 36, p => liste(p.photos, fich)], ['Actes et documents', 40, p => liste(p.documents, fich)], ['Mise à jour', 12, p => dateCourte(p.maj)], ['Identifiant', 28, p => p.id]]
  const unions = d.graphe.unions.filter(u => u.conjoints.some(i => garde.has(i)) && (!ids || [...u.conjoints, ...u.enfants].filter(i => garde.has(i)).length > 1))
  const colU = [['Conjoint 1', 36, u => nom(u.conjoints[0])], ['Conjoint 2', 36, u => u.conjoints[1] && nom(u.conjoints[1])], ['Statut', 12, u => u.statut], ['Mariage', 14, u => jourDe(u.mariage)], ['Année du mariage', 12, u => an(u.mariage)], ['Lieu du mariage', 26, u => u.mariage?.lieu], ['Témoins du mariage', 30, u => liste(u.mariage?.participants, present)], ['Divorce', 14, u => jourDe(u.divorce)], ['Nombre d’enfants', 12, u => u.enfants.length], ['Enfants', 60, u => liste(u.enfants, nom)], ['Notes', 40, u => liste(u.notes)], ['Identifiant 1', 26, u => u.conjoints[0]], ['Identifiant 2', 26, u => u.conjoints[1]], ['Identifiants des enfants', 40, u => liste(u.enfants)]]
  const F = (nom, C, L) => ({ nom, largeurs: C.map(c => c[1]), lignes: [C.map(c => c[0]), ...L.map(x => C.map(c => c[2](x) ?? ''))] }), R = [F('Personnes', col, pers), F('Unions', colU, unions)]
  if (!ids) R.push(F('Évènements', [['Date', 14, e => dateCourte(e.date)], ['Année', 10, e => +e.date.slice(0, 4)], ['Type', 12, e => e.type], ['Titre', 50, e => e.titre], ['Texte', 60, e => e.texte], ['Personnes', 50, e => liste(e.personnes, nom)]], evenementsDe(d)))
  return R
}
const lettre = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s }
const feuille = f => {
  const fin = lettre(f.lignes[0].length - 1)
  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${f.largeurs.map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`).join('')}</cols><sheetData>${f.lignes.map((L, y) => `<row r="${y + 1}">${L.map((v, x) => v === '' || v === null || v === undefined ? '' : typeof v === 'number' ? `<c r="${lettre(x)}${y + 1}"><v>${v}</v></c>` : `<c r="${lettre(x)}${y + 1}" t="inlineStr"${y ? '' : ' s="1"'}><is><t xml:space="preserve">${ech(String(v).slice(0, 32000))}</t></is></c>`).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${fin}${f.lignes.length}"/></worksheet>`
}
// Un fichier .xlsx est un zip de fichiers XML
export async function excel(F) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', O = 'http://schemas.openxmlformats.org/', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${O}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${F.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${O}package/2006/relationships"><Relationship Id="rId1" Type="${O}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${O}spreadsheetml/2006/main" xmlns:r="${O}officeDocument/2006/relationships"><sheets>${F.map((f, i) => `<sheet name="${ech(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${O}package/2006/relationships">${F.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${F.length + 1}" Type="${O}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${O}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF1D2B4A"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDFE6EA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...F.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, X + feuille(f)])
  ])
}
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n })
export async function zip(fichiers, type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
  const morceaux = [], table = []; let pos = 0, tabl = 0
  for (const [nom, texte] of fichiers) {
    const n = new TextEncoder().encode(nom), b = typeof texte === 'string' ? new TextEncoder().encode(texte) : texte; let crc = -1; for (const o of b) crc = CRC[(crc ^ o) & 255] ^ crc >>> 8
    let c = b, methode = 0; if (typeof texte === 'string') try { c = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); methode = 8 } catch { c = b } // vieux navigateur : sans compression
    const commun = [[2, 20], [2, 0], [2, methode], [2, 0], [2, 0x21], [4, ~crc >>> 0], [4, c.length], [4, b.length], [2, n.length], [2, 0]]
    const tete = octets([[4, 0x04034b50], ...commun]), central = octets([[4, 0x02014b50], [2, 20], ...commun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]])
    morceaux.push(tete, n, c); table.push(central, n); pos += tete.length + n.length + c.length; tabl += central.length + n.length
  }
  return new Blob([...morceaux, ...table, octets([[4, 0x06054b50], [2, 0], [2, 0], [2, fichiers.length], [2, fichiers.length], [4, tabl], [4, pos], [2, 0]])], { type })
}
const octets = L => { const o = []; for (let [t, v] of L) for (; t--; v = Math.floor(v / 256)) o.push(v & 255); return Uint8Array.from(o) }
