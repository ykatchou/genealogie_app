// Export de toute la famille en un seul zip. La version et la date sont dans le nom du fichier et dans chaque document.
import { nomComplet, annees, vivant, dateCourte } from './outils.js'
import { feuilles, excel, zip } from './telecharger.js'
import { slug } from './operations.js'
import { fichiers, documentUnique, enTexte } from './gedcomx.js'
import { gedcom } from './gedcom.js'
const jourISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function infosVersion(d, enAttente = 0) {
  const v = d.version, plus = enAttente ? ` + ${enAttente} modification${enAttente > 1 ? 's' : ''} non envoyée${enAttente > 1 ? 's' : ''}` : ''
  return { numero: v?.numero ?? 0, du: v?.date ? new Date(v.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'date inconnue', export: jourISO(), texte: `version ${v?.numero ?? '?'}${plus}`, enAttente }
}
// Le classeur Excel : « À propos » d'abord, puis les fiches, les contacts des vivants, les unions et les évènements
export function classeur(d, ids, enAttente) {
  const V = infosVersion(d, enAttente), F = feuilles(d, ids), garde = new Set(ids || Object.keys(d.personnes)), val = (p, k) => (p.contact?.[k] || []).map(x => x.valeur + (x.type ? ` (${x.type})` : '')).join(' ; ')
  const C = Object.values(d.personnes).filter(p => garde.has(p.id) && vivant(p) && ['adresses', 'telephones', 'courriels', 'liens'].some(k => p.contact?.[k]?.length)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
  const contacts = { nom: 'Contacts', largeurs: [20, 20, 14, 50, 30, 34, 34, 14], lignes: [['Nom', 'Prénom', 'Années', 'Adresses', 'Téléphones', 'Courriels', 'Liens', 'Mise à jour'], ...C.map(p => [p.nom, p.prenom, annees(p), val(p, 'adresses'), val(p, 'telephones'), val(p, 'courriels'), val(p, 'liens'), dateCourte(p.maj)])] }
  const apropos = { nom: 'À propos', largeurs: [28, 60], lignes: [['Export', d.site?.titre || ''], ['Version des données', V.texte], ['Version du', V.du], ['Exporté le', dateCourte(V.export)], ['Contenu', ids ? `Extrait : ${garde.size} personnes` : `Toute la famille : ${garde.size} personnes`], ['Contacts', C.length], ['Usage', 'Réservé à la famille : contient des données personnelles.']] }
  if (ids) return [apropos, F[0], contacts, ...F.slice(1)]
  const gens = L => (L || []).map(i => d.personnes[i] ? nomComplet(d.personnes[i]) : i).join(' ; ')
  // une cellule Excel est limitée à 32 767 caractères : un long récit se poursuit sur les lignes suivantes
  const parties = m => { const P = ['']; for (const t of m.texte || []) for (let i = 0; i < t.length || !i; i += 30000) { const x = t.slice(i, i + 30000); P.at(-1).length + x.length > 30000 ? P.push(x) : P[P.length - 1] += (P.at(-1) && '\n') + x } return P }
  const souvenirs = { nom: 'Souvenirs', largeurs: [40, 14, 50, 40, 8, 90, 50], lignes: [['Titre', 'Date', 'Résumé', 'Personnes', 'Partie', 'Texte', 'Fichiers'], ...(d.memoires || []).flatMap(m => parties(m).map((t, i) => [m.titre, dateCourte(m.date), i ? '' : m.resume, gens(m.personnes), i + 1, t, i ? '' : (m.fichiers || []).map(f => f.fichier + (f.legende ? ` : ${f.legende}` : '')).join(' ; ')]))] }
  const albums = { nom: 'Photos', largeurs: [40, 26, 30, 60, 14, 60, 50], lignes: [['Fichier', 'Groupe', 'Album', 'Légende', 'Date', 'Personnes', 'Texte de l’album'], ...(d.photos || []).flatMap(a => a.photos.map(f => [f.fichier, a.groupe, a.titre, f.legende, dateCourte(f.date), gens(f.personnes), a.texte])), ...Object.values(d.personnes).flatMap(p => (p.photos || []).map(f => [f.fichier, 'Photos des fiches', nomComplet(p), f.legende, dateCourte(f.date), nomComplet(p), '']))] }
  return [apropos, F[0], contacts, ...F.slice(1), souvenirs, albums]
}
// photo => tous les dossiers où elle va
export function photosDe(d) { const M = new Map(), noter = (L, ou) => { for (const f of L || []) (M.get(f.fichier) || M.set(f.fichier, []).get(f.fichier)).push(`${ou}/${f.fichier}`) }; for (const p of Object.values(d.personnes)) noter(p.photos, `personnes/${p.id}/photos`); for (const a of d.photos || []) noter(a.photos, `commun/albums/${a.id}`); return [...M].sort(([a], [b]) => a < b ? -1 : 1) }
// Un zip : l'Excel qui liste tout le monde, puis les JSON et les photos rangés comme sur le serveur : un dossier par personne.
// lirePhoto(fichier) rend ses octets ; une photo illisible fait échouer l'export plutôt que de le rendre incomplet sans le dire.
export async function exportComplet(d, lirePhoto, enAttente, avancer = () => {}) {
  const V = infosVersion(d, enAttente), { site, personnes, graphe } = d, base = `${site.id || slug(site.titre)}_v${V.numero}${enAttente ? '-modifie' : ''}_${V.export}`, xlsx = `famille_v${V.numero}_${V.export}.xlsx`, ged = xlsx.replace('.xlsx', '.ged'), gx = xlsx.replace('.xlsx', '.gedcomx.json')
  const photos = photosDe(d), images = [], json = o => JSON.stringify(o, null, 2) + '\n'; let suivante = 0, faites = 0
  await Promise.all([...Array(6)].map(async () => { while (suivante < photos.length) { const i = suivante++; const o = await lirePhoto(photos[i][0]); images[i] = photos[i][1].map(n => [n, o]); avancer(++faites, photos.length) } }))
  const lisez = `${site.titre}\n\nVersion des données : ${V.texte}, du ${V.du}\nExporté le : ${dateCourte(V.export)}\n\nCONTENU\n${xlsx}\n    tout le monde (${Object.keys(personnes).length} personnes), les contacts, ${graphe.unions.length} unions, les évènements, les souvenirs et la liste des photos\n${ged}\n    pour un logiciel de généalogie (Geneanet, Heredis, Gramps…), sans adresses ni téléphones\n${gx}\n    toutes les données en un fichier, au standard GEDCOM X\npersonnes/\n    un dossier par personne : sa fiche (fiche.json) et ses photos\ncommun/\n    ce qui relie plusieurs personnes : les unions et la filiation (relations.json), les évènements, les souvenirs, les albums et leurs photos\n\n${photos.length} photos en tout ; l'onglet Photos de l'Excel dit qui est dessus\n\nLes actes scannés et les autres documents ne sont pas dans cet export : l'Excel et les fiches donnent leur nom.\n\nCe fichier contient des données personnelles et n'est pas protégé par un mot de passe.\nGardez-le dans la famille.\n`
  const F = [['LISEZMOI.txt', '\ufeff' + lisez.replaceAll('\n', '\r\n')], [xlsx, new Uint8Array(await (await excel(classeur(d, null, enAttente))).arrayBuffer())],
    ['version.json', json({ ...d.version, modificationsNonEnvoyees: enAttente || 0, exporte: new Date().toISOString() })], [ged, gedcom(d)], [gx, json(documentUnique(d))], ...fichiers(d).map(([n, o]) => [n, enTexte(o)]), ...images.flat()]
  return { nom: base + '.zip', blob: await zip(F.map(([n, c]) => [`${base}/${n}`, c]), 'application/zip') }
}
