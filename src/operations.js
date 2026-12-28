// Modifications des données. Partagé entre le navigateur et les scripts.
import { FAITS, ROLES } from './gedcomx.js'
export const STATUTS = ['marié', 'pacsé', 'union', 'séparé', 'divorcé', 'veuvage']
export const TYPES_EVENEMENT = ['mariage', 'naissance', 'bapteme', 'deces', 'fete', 'souvenir']
// longueurs bornées : un identifiant devient un nom de dossier
const ID = /^[a-z0-9][a-z0-9-]{0,119}$/, DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/, FICHIER = /^[a-z0-9][a-z0-9-]{0,179}\.(jpg|png|gif|webp)$/

export const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export function nouvelId(base, pris) { const b = slug(base).slice(0, 80).replace(/-$/, '') || 'fiche'; let id = b, n = 2; while (pris(id)) id = `${b}-${n++}`; return id }

const exiger = (c, m) => { if (!c) throw new Error(m) }
const texte = (v, q, max = 5000) => exiger(v === undefined || v === null || (typeof v === 'string' && v.length <= max), `${q} : texte invalide`)
// « constructor » et compagnie existent sur tout objet : seules les vraies fiches comptent
const connue = (d, i) => typeof i === 'string' && Object.hasOwn(d.personnes, i)
const champs = (o, permis, q) => { for (const k of Object.keys(o)) exiger(permis.includes(k), `${q} : champ inconnu « ${k.slice(0, 40)} »`) }
const objet = (v, q) => exiger(v && typeof v === 'object' && !Array.isArray(v), `${q} : invalide`)
const liste = (v, q, max = 300) => { if (v === undefined) return []; exiger(Array.isArray(v) && v.length <= max, `${q} : doit être une liste de ${max} éléments au plus`); return v }
const textes = (v, q) => { for (const x of liste(v, q)) { exiger(typeof x === 'string', `${q} : texte attendu`); texte(x, q) } }
// Position d'un lieu, calculée par scripts/geocoder.mjs
function gps(g, q) { if (g === undefined || g === null) return; champs(g, ['lat', 'lon', 'ville', 'precision'], q); exiger(Number.isFinite(g.lat) && Math.abs(g.lat) <= 90 && Number.isFinite(g.lon) && Math.abs(g.lon) <= 180, `${q} : coordonnées GPS invalides`); texte(g.ville, q, 200); texte(g.precision, q, 20) }
function quand(v, q) { if (v === undefined || v === null) return; objet(v, q); champs(v, ['date', 'lieu', 'precision', 'gps', 'paroisse', 'participants'], q); for (const x of liste(v.participants, `${q}, participants`, 50)) { objet(x, `${q}, participants`); champs(x, ['personne', 'role'], q); exiger(ID.test(x.personne) && ROLES.includes(x.role), `${q} : participant invalide`) } texte(v.paroisse, q, 500); exiger(!v.date || (typeof v.date === 'string' && DATE.test(v.date)), `${q} : date attendue au format AAAA, AAAA-MM ou AAAA-MM-JJ`); texte(v.lieu, q); texte(v.precision, q, 200); gps(v.gps, q) }

const PERSONNE = ['id', 'nom', 'prenom', 'prenoms', 'sexe', 'naissance', 'deces', 'professions', 'contact', 'notes', 'photos', 'sources', 'aVerifier', 'maj', 'celibataire', 'residences', 'documents', 'decorations', 'bapteme', 'archives', 'diplomes', 'sepulture']
export function validerPersonne(p) {
  exiger(p && ID.test(p.id), 'Identifiant de fiche invalide')
  const q = p.id; champs(p, PERSONNE, q); texte(p.nom, q, 200); texte(p.prenom, q, 200); texte(p.maj, q, 40); exiger(typeof p.nom === 'string' && p.nom.trim(), `${q} : le nom est obligatoire`); exiger(typeof p.prenom === 'string' && p.prenom.trim(), `${q} : le prénom est obligatoire`)
  exiger(!p.sexe || ['F', 'M'].includes(p.sexe), `${q} : sexe invalide`); quand(p.naissance, `${q}, naissance`); quand(p.deces, `${q}, décès`)
  for (const k of ['prenoms', 'professions', 'notes', 'sources', 'aVerifier', 'decorations', 'archives', 'diplomes']) textes(p[k], `${q}, ${k}`)
  exiger(p.celibataire === undefined || typeof p.celibataire === 'boolean', `${q} : célibataire invalide`)
  const T = ['adresses', 'telephones', 'courriels', 'liens']; if (p.contact !== undefined) { objet(p.contact, `${q}, contact`); champs(p.contact, T, q) }
  for (const t of T) for (const c of liste(p.contact?.[t], `${q}, ${t}`, 50)) { objet(c, `${q}, ${t}`); champs(c, ['type', 'valeur', 'source', 'gps'], q); texte(c.type, q, 50); texte(c.source, q, 500); exiger(typeof c.valeur === 'string' && c.valeur, `${q} : ${t} incomplet`); texte(c.valeur, q, 500); gps(c.gps, q) }
  for (const x of [p.bapteme, p.sepulture]) quand(x, q)
  for (const x of liste(p.residences, `${q}, domiciles`)) { objet(x, `${q}, domiciles`); quand(x, q) }
  for (const l of p.contact?.liens || []) exiger(/^https?:\/\//i.test(l.valeur), `${q} : un lien doit commencer par http:// ou https://`)
  for (const f of liste(p.photos, `${q}, photos`)) { objet(f, q); champs(f, ['fichier', 'legende'], q); exiger(FICHIER.test(f.fichier), `${q} : nom de photo invalide`); texte(f.legende, q, 500) }
  for (const f of liste(p.documents, `${q}, documents`)) { objet(f, q); champs(f, ['fichier', 'legende'], q); exiger(FICHIER.test(f.fichier), `${q} : nom de document invalide`); texte(f.legende, q, 500) }
}
export function validerUnion(u, d) {
  exiger(u && ID.test(u.id), 'Identifiant d’union invalide')
  champs(u, ['id', 'conjoints', 'enfants', 'statut', 'mariage', 'divorce', 'notes'], u.id); textes(u.notes, `${u.id}, notes`)
  exiger(Array.isArray(u.conjoints) && u.conjoints.length >= 1 && u.conjoints.length <= 2, `${u.id} : une union compte une ou deux personnes`)
  exiger(new Set(u.conjoints).size === u.conjoints.length, `${u.id} : conjoint en double`)
  exiger(STATUTS.includes(u.statut), `${u.id} : statut inconnu`); quand(u.mariage, `${u.id}, mariage`); quand(u.divorce, `${u.id}, divorce`); exiger(!u.divorce || u.statut === 'divorcé', `${u.id} : une date de divorce demande le statut « divorcé »`)
  exiger(Array.isArray(u.enfants) && u.enfants.length <= 60 && new Set(u.enfants).size === u.enfants.length, `${u.id} : enfants invalides`)
  for (const i of [...u.conjoints, ...u.enfants]) exiger(connue(d, i), `${u.id} : fiche inconnue « ${i} »`)
  exiger(!u.enfants.some(e => u.conjoints.includes(e)), `${u.id} : une personne ne peut pas être son propre parent`)
}
export function validerEvenement(e, d) {
  exiger(e && ID.test(e.id), 'Identifiant d’évènement invalide'); exiger(TYPES_EVENEMENT.includes(e.type), `${e.id} : type inconnu`)
  champs(e, ['id', 'type', 'date', 'fait', 'titre', 'texte', 'personnes'], e.id); texte(e.titre, e.id, 300)
  exiger(e.fait ? typeof e.fait === 'string' && !e.date : typeof e.date === 'string' && DATE.test(e.date), `${e.id} : date invalide`); exiger(typeof e.titre === 'string' && e.titre.trim(), `${e.id} : titre obligatoire`); texte(e.texte, e.id, 20000)
  for (const i of liste(e.personnes, e.id, 2000)) exiger(connue(d, i), `${e.id} : fiche inconnue « ${i} »`)
}
export function validerAlbum(a, d) {
  exiger(a && ID.test(a.id), 'Identifiant d’album invalide'); exiger(typeof a.titre === 'string' && a.titre.trim(), `${a.id} : titre obligatoire`); texte(a.titre, a.id, 300); texte(a.groupe, a.id, 300); texte(a.texte, a.id)
  champs(a, ['id', 'titre', 'groupe', 'texte', 'photos'], a.id); exiger(Array.isArray(a.photos) && a.photos.length <= 1000, `${a.id} : photos invalides`)
  for (const f of a.photos) { objet(f, a.id); champs(f, ['fichier', 'legende', 'date', 'personnes'], a.id); exiger(FICHIER.test(f.fichier), `${a.id} : nom de photo invalide`); texte(f.legende, a.id); exiger(!f.date || DATE.test(f.date), `${a.id} : date de photo invalide`); exiger(Array.isArray(f.personnes), `${a.id} : personnes invalides`); for (const i of f.personnes) exiger(connue(d, i), `${a.id} : fiche inconnue « ${i} »`) }
}
export function validerTout(d) {
  for (const [id, p] of Object.entries(d.personnes)) { validerPersonne(p); exiger(p.id === id, `${id} : le nom du fichier et l’identifiant diffèrent`) }
  const vus = new Set()
  for (const u of d.graphe.unions) { validerUnion(u, d); exiger(!vus.has(u.id), `${u.id} : union en double`); vus.add(u.id) }
  const n = d.graphe.noeuds; exiger(n.length === Object.keys(d.personnes).length && n.every(i => connue(d, i)), 'Les nœuds du graphe ne correspondent pas aux fiches')
  for (const a of d.graphe.arbres) exiger(connue(d, a.racine), `Arbre « ${a.titre} » : racine inconnue`)
  const present = x => { for (const y of x?.participants || []) exiger(connue(d, y.personne), `Participant inconnu « ${y.personne} »`) }; for (const p of Object.values(d.personnes)) for (const k of FAITS) present(p[k]); for (const u of d.graphe.unions) { present(u.mariage); present(u.divorce) }
  // personne ne peut descendre de soi-même
  const enfants = new Map(); for (const u of d.graphe.unions) for (const c of u.conjoints) enfants.set(c, [...(enfants.get(c) || []), ...u.enfants])
  const etat = new Map(); const voir = i => { exiger(etat.get(i) !== 1, `Boucle dans la filiation autour de « ${i} »`); if (etat.get(i)) return; etat.set(i, 1); (enfants.get(i) || []).forEach(voir); etat.set(i, 2) }; n.forEach(voir)
  d.evenements.forEach(e => validerEvenement(e, d)); (d.photos || []).forEach(a => validerAlbum(a, d))
  exiger(new Set((d.photos || []).map(a => a.id)).size === (d.photos || []).length, 'Deux albums ont le même identifiant')
}

// Deux fiches d'une même personne => la fiche à garder. Rien ne se perd : ce que la fiche retirée dit d'autre va dans les notes ou « à préciser ».
export function reunir(retiree, gardee) {
  const a = structuredClone(retiree), b = structuredClone(gardee), cle = x => JSON.stringify(x, (k, v) => k === 'gps' ? undefined : v), joindre = (x = [], y = []) => [...x, ...y.filter(v => !x.some(w => cle(w) === cle(v)))], doutes = []
  for (const k of ['naissance', 'deces', 'bapteme', 'sepulture']) if (a[k]) {
    const x = a[k], y = b[k]; if (!y) { b[k] = x; continue }
    if (x.date && y.date && !x.date.startsWith(y.date) && !y.date.startsWith(x.date)) { if (k === 'naissance' || k === 'deces') doutes.push(...(a.sources?.length ? a.sources : ['fiche réunie']).map(s => `${k === 'deces' ? 'décès' : k} : ${y.date} (${b.sources?.[0] || 'fiche'}), ${x.date} (${s})`)); else b.notes = joindre(b.notes, [`${k === 'bapteme' ? 'Baptême' : 'Sépulture'} : ${x.date} sur l’autre fiche.`]) }
    else if (x.date && (!y.date || (x.date.length > y.date.length && !x.precision))) { b[k] = { ...y, date: x.date }; delete b[k].precision; if (x.precision) b[k].precision = x.precision }
    if (x.participants) b[k] = { ...b[k], participants: joindre(b[k].participants, x.participants) }
    if (x.lieu && !y.lieu) b[k] = { ...b[k], lieu: x.lieu, ...(x.gps && { gps: x.gps }) }
    else if (x.lieu && slug(x.lieu) !== slug(y.lieu)) b.notes = joindre(b.notes, [`${{ naissance: 'Lieu de naissance', deces: 'Lieu de décès', bapteme: 'Lieu de baptême', sepulture: 'Lieu de sépulture' }[k]} : ${x.lieu} sur l’autre fiche.`])
  }
  for (const k of ['professions', 'notes', 'photos', 'documents', 'sources', 'aVerifier', 'residences', 'decorations', 'archives', 'diplomes']) if (a[k]?.length) b[k] = joindre(b[k], a[k])
  for (const [k, v] of Object.entries(a.contact || {})) if (v?.length) b.contact = { ...b.contact, [k]: joindre(b.contact?.[k], v) }
  if (`${a.prenom} ${a.nom}` !== `${b.prenom} ${b.nom}`) b.notes = joindre(b.notes, [`Écrit aussi « ${a.prenom} ${a.nom} ».`])
  if (!b.sexe && a.sexe) b.sexe = a.sexe; if (doutes.length) b.aVerifier = joindre(b.aVerifier, doutes); return b
}
// Remplace une personne par une autre dans tous les liens ; deux unions du même couple n'en font plus qu'une
function relier(d, de, vers) {
  const r = l => l?.includes(de) ? [...new Set(l.map(i => i === de ? vers : i))] : l, dans = o => o.personnes?.includes(de) ? { ...o, personnes: r(o.personnes) } : o, U = [], renommes = new Map(FAITS.map(k => [`${k}-${de}`, `${k}-${vers}`]))
  for (const x of d.graphe.unions) {
    exiger(!(x.conjoints.includes(de) && x.conjoints.includes(vers)), 'Ces deux personnes sont mariées ensemble'); exiger(![de, vers].some(i => x.conjoints.includes(i) && x.enfants.includes(i === de ? vers : de)), 'L’une de ces personnes est l’enfant de l’autre')
    const u = { ...x, conjoints: r(x.conjoints), enfants: r(x.enfants) }, i = U.findIndex(v => (x.conjoints.includes(de) || v.touche) && v.u.conjoints.length === u.conjoints.length && u.conjoints.every(c => v.u.conjoints.includes(c)))
    if (i < 0) { U.push({ u, touche: x.conjoints.includes(de) }); continue }
    const v = U[i].u, dates = [v.mariage?.date, u.mariage?.date], gens = [...(v.mariage?.participants || []), ...(u.mariage?.participants || [])]; exiger(!dates[0] || !dates[1] || dates[0].startsWith(dates[1]) || dates[1].startsWith(dates[0]), 'Les deux fiches donnent des dates de mariage différentes : corriger d’abord')
    const notes = [...new Set([...(v.notes || []), ...(u.notes || [])])], m = (dates[1] || '').length > (dates[0] || '').length ? { ...v.mariage, ...u.mariage } : { ...u.mariage, ...v.mariage }; if (gens.length) m.participants = gens; renommes.set(`mariage-${u.id}`, `mariage-${v.id}`); renommes.set(`divorce-${u.id}`, `divorce-${v.id}`)
    U[i] = { touche: true, u: { ...v, enfants: [...new Set([...v.enfants, ...u.enfants])], statut: v.divorce || u.divorce ? 'divorcé' : v.statut === 'union' ? u.statut : v.statut, ...(Object.keys(m).length && { mariage: m }), ...((v.divorce || u.divorce) && { divorce: v.divorce || u.divorce }), ...(notes.length && { notes }) } }
  }
  // témoin ou parrain : la même personne, à la même place, une seule fois ; personne n'est témoin de son propre évènement
  const presents = (o, cles, exclus) => { let n = o; for (const k of cles) if (o[k]?.participants?.some(x => x.personne === de || exclus.includes(x.personne))) { const vus = new Set(), { participants, ...reste } = o[k], L = participants.map(x => x.personne === de ? { ...x, personne: vers } : x).filter(x => !exclus.includes(x.personne) && !vus.has(x.personne + x.role) && vus.add(x.personne + x.role)); n = { ...n, [k]: L.length ? { ...reste, participants: L } : reste } } return n }
  const touchees = []; for (const p of Object.values(d.personnes)) { const n = presents(p, FAITS, [p.id]); if (n !== p) { d.personnes[p.id] = n; touchees.push(p.id) } }
  const albums = (d.photos || []).filter(a => a.photos.some(f => f.personnes.includes(de))).map(a => a.id)
  d.graphe = { ...d.graphe, noeuds: d.graphe.noeuds.filter(i => i !== de), unions: U.map(x => presents(x.u, ['mariage', 'divorce'], x.u.conjoints)), arbres: d.graphe.arbres.map(a => a.racine === de ? { ...a, racine: vers } : a) }
  d.evenements = d.evenements.map(dans).map(e => renommes.has(e.fait) ? { ...e, fait: renommes.get(e.fait) } : e); for (const k of ['memoires', 'questions']) if (d[k]) d[k] = d[k].map(dans); if (d.photos) d.photos = d.photos.map(a => albums.includes(a.id) ? { ...a, photos: a.photos.map(dans) } : a)
  return { touchees, albums }
}

// Texte de comparaison : l'ordre des champs, les listes vides et les coordonnées GPS (calculées à part) ne font pas une différence
export const canon = x => JSON.stringify(x ?? null, (k, v) => k === 'gps' || (Array.isArray(v) && !v.length) ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v)
const pareil = (a, b) => canon(a) === canon(b)
export const albumsDe = (d, id) => (d.photos || []).filter(a => a.photos.some(f => f.personnes.includes(id))).map(a => a.id)
// Tout ce qui perdrait son sens sans cette fiche, en clair
function liensDe(d, id) {
  const L = [], present = (x, ou) => { if (x?.participants?.some(y => y.personne === id)) L.push(ou) }
  if (d.site?.pierre === id) L.push('racine du site'); for (const a of d.graphe.arbres) if (a.racine === id) L.push(`racine de l’arbre « ${a.titre} »`)
  for (const u of d.graphe.unions) { if (u.conjoints.includes(id)) L.push(`conjoint dans l’union ${u.id}`); if (u.enfants.includes(id)) L.push(`enfant dans l’union ${u.id}`); for (const k of ['mariage', 'divorce']) present(u[k], `présent au ${k} de l’union ${u.id}`) }
  for (const p of Object.values(d.personnes)) if (p.id !== id) for (const k of FAITS) present(p[k], `présent chez ${p.id} (${k})`)
  for (const [k, nom] of [['evenements', 'évènement'], ['memoires', 'souvenir'], ['questions', 'question']]) for (const x of d[k] || []) if (x.personnes?.includes(id)) L.push(`${nom} « ${x.titre || x.id} »`)
  return L
}
// Applique une opération à d. op.avant = état connu de l’auteur : s’il a changé depuis, on refuse plutôt que d’écraser.
export function appliquer(d, op, { ecraser = false } = {}) {
  const verif = (actuel, quoi) => exiger(ecraser || pareil(actuel, op.avant), `« ${quoi} » a changé depuis cette modification : à reprendre à la main`)
  if (op.type === 'personne') {
    const p = op.valeur; validerPersonne(p); verif(d.personnes[p.id], p.id)
    if (!d.personnes[p.id]) d.graphe.noeuds = [...d.graphe.noeuds, p.id].sort()
    d.personnes[p.id] = p; return { personnes: [p.id] }
  }
  // deux fiches de la même personne : op.id est retirée, op.valeur (voir reunir) remplace celle qui reste
  if (op.type === 'fusion') {
    const p = op.valeur; validerPersonne(p); exiger(connue(d, op.id) && connue(d, p.id) && op.id !== p.id, 'Fusion : il faut deux fiches existantes'); exiger(d.site?.pierre !== op.id, 'Cette personne est à la racine du site : garder sa fiche')
    verif(d.personnes[p.id], p.id); exiger(ecraser || pareil(d.personnes[op.id], op.retiree), `« ${op.id} » a changé depuis cette modification : à reprendre à la main`)
    const essai = { ...d, personnes: { ...d.personnes, [p.id]: p } }; delete essai.personnes[op.id]; const { touchees, albums } = relier(essai, op.id, p.id); validerTout(essai); Object.assign(d, essai)
    return { personnes: [...new Set([p.id, ...touchees])], albums, retirees: [op.id], questions: true, memoires: true }
  }
  // suppression d'une fiche, réservée aux administrateurs : refusée tant qu'un lien en dépend, sauf l'identification sur les photos d'album, retirée avec elle
  if (op.type === 'personne-supprimer') {
    const id = op.id; exiger(typeof id === 'string' && connue(d, id), 'Fiche introuvable'); verif(d.personnes[id], id)
    const liens = liensDe(d, id); exiger(!liens.length, `« ${id} » ne peut pas être supprimée, il faut d’abord la détacher : ${liens.join(' ; ')}`)
    const albums = albumsDe(d, id); d.photos = d.photos?.map(a => albums.includes(a.id) ? { ...a, photos: a.photos.map(f => ({ ...f, personnes: f.personnes.filter(i => i !== id) })) } : a)
    d.personnes = { ...d.personnes }; delete d.personnes[id]; d.graphe = { ...d.graphe, noeuds: d.graphe.noeuds.filter(i => i !== id) }
    return { albums, supprimees: [id] }
  }
  if (op.type === 'union') {
    const u = op.valeur; validerUnion(u, d); const i = d.graphe.unions.findIndex(x => x.id === u.id); verif(d.graphe.unions[i], u.id)
    const avant = [...d.graphe.unions]; i < 0 ? d.graphe.unions.push(u) : d.graphe.unions[i] = u
    try { validerTout(d) } catch (e) { d.graphe.unions = avant; throw e }
    return {}
  }
  if (op.type === 'evenement') {
    const e = op.valeur; validerEvenement(e, d); const i = d.evenements.findIndex(x => x.id === e.id); verif(d.evenements[i], e.titre)
    i < 0 ? d.evenements.push(e) : d.evenements[i] = e; d.evenements.sort((a, b) => (a.date || '').localeCompare(b.date || '')); return {}
  }
  // un point « à préciser » est réglé : il disparaît de la page
  if (op.type === 'question-supprimer') { const L = d.questions || [], i = L.findIndex(x => x.id === op.id); exiger(i >= 0, 'Question introuvable'); verif(L[i], 'Cette question'); d.questions = L.filter((_, k) => k !== i); return { questions: true } }
  if (op.type === 'evenement-supprimer') { const i = d.evenements.findIndex(x => x.id === op.id); exiger(i >= 0, 'Évènement introuvable'); verif(d.evenements[i], d.evenements[i].titre); d.evenements.splice(i, 1); return {} }
  if (op.type === 'album') {
    const a = op.valeur; validerAlbum(a, d); d.photos ??= []; const i = d.photos.findIndex(x => x.id === a.id); verif(d.photos[i], a.titre)
    i < 0 ? d.photos.push(a) : d.photos[i] = a; return { albums: [a.id] }
  }
  if (op.type === 'photo') {
    exiger(FICHIER.test(op.fichier || ''), 'Nom de photo invalide'); exiger(typeof op.base64 === 'string' && op.base64.length < 12e6, 'Photo trop lourde')
    return { photo: { fichier: op.fichier, base64: op.base64 } }
  }
  throw new Error(`Opération inconnue : ${op.type}`)
}
