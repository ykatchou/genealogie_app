// Format des fichiers : GEDCOM X, le standard JSON de la généalogie (http://gedcomx.org/json/v1). Partagé entre le site et les scripts.
// Le reste du code manie des fiches et des unions en français ; seul ce module connaît le format écrit.
// Une date n'est écrite qu'à un endroit : sur le fait de la personne (naissance, décès…) ou du couple (mariage, divorce).
// Un évènement (témoins, parrain, annonce) renvoie à ce fait par « fact », sans recopier la date. Ajouts au standard : voir README, « Format des données ».
const G = 'http://gedcomx.org/', perso = t => 'data:,' + encodeURIComponent(t), ref = i => ({ resource: '#' + i }), id = r => r.resource.replace(/^#/, ''), si = (c, o) => c ? o : {}
export const FAITS = ['naissance', 'bapteme', 'deces', 'sepulture']
const TYPES = { naissance: G + 'Birth', bapteme: G + 'Baptism', deces: G + 'Death', sepulture: G + 'Burial', mariage: G + 'Marriage', divorce: G + 'Divorce', fete: perso('Fête'), souvenir: perso('Souvenir') }
const ALLIANCES = { marié: G + 'Marriage', pacsé: G + 'CivilUnion', union: G + 'DomesticPartnership' }, FINS = { séparé: G + 'Separation', divorcé: G + 'Divorce', veuvage: perso('Veuvage') }
const cleDe = (T, v) => Object.keys(T).find(k => T[k] === v), LISTES = { professions: G + 'Occupation', diplomes: G + 'Education', decorations: G + 'Award' }
const NOTES = { aVerifier: 'À vérifier', archives: 'Archives' }, MIME = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp3: 'audio/mpeg' }, mime = f => MIME[f.split('.').pop()]
export const ROLES = ['témoin', 'parrain', 'marraine', 'officiant']

// ---------- dates : « vers 1650 » => A+1650, « avant 14/12/1745 » => /+1745-12-14, « après 1938 » => +1938/
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
function borne(t) {
  const m = t.match(/^(avant|après)(?: le)? (?:(?:(\d{1,2})(?:er)?[/ ])?(\d{1,2}|[a-zûé]+)[/ ])?(\d{4})$/); if (!m) return null
  const mois = !m[3] ? 0 : +m[3] || MOIS.indexOf(m[3]) + 1; if (m[3] && !(mois >= 1 && mois <= 12)) return null
  const d = '+' + [m[4], mois && String(mois).padStart(2, '0'), m[2] && m[2].padStart(2, '0')].filter(Boolean).join('-'); return m[1] === 'avant' ? '/' + d : d + '/'
}
function versDate({ date, precision }) {
  if (date) return precision === 'vers' ? { original: `vers ${date.split('-').reverse().join('/')}`, formal: 'A+' + date } : { ...si(precision, { original: precision }), formal: '+' + date }
  const formal = precision && borne(precision); return precision ? { original: precision, ...si(formal, { formal }) } : null
}
function lireDate(x) {
  const m = x?.formal?.match(/^(A?)\+(\d{4}(?:-\d\d){0,2})$/); if (!m) return si(x?.original, { precision: x?.original })
  const precision = m[1] ? 'vers' : x.original; return { date: m[2], ...si(precision, { precision }) }
}
const fait = (type, x, i) => { const date = versDate(x); return { ...si(i, { id: i }), type, ...si(date, { date }), ...si(x.lieu, { place: { original: x.lieu } }), ...si(x.paroisse, { value: x.paroisse }) } }
const lireFait = (f, T) => { const lieu = f.place?.original, gps = T && lieu && Object.hasOwn(T, lieu) && T[lieu]; return { ...lireDate(f.date), ...si(lieu, { lieu }), ...si(gps, { gps }), ...si(f.value, { paroisse: f.value }) } }

// ---------- une personne : un document GEDCOM X complet (personne, coordonnées, sources, photos et actes)
export function versFiche(p) {
  const prenoms = p.prenoms?.length ? p.prenoms : [p.prenom], usuel = prenoms.indexOf(p.prenom), S = [], refs = (L, genre, f) => (L || []).map((x, i) => { S.push({ id: `${genre}-${i + 1}`, ...f(x) }); return { description: `#${genre}-${i + 1}` } })
  const fichier = d => x => ({ resourceType: G + 'DigitalArtifact', mediaType: mime(x.fichier), about: `${d}/${x.fichier}`, ...si(x.legende, { titles: [{ value: x.legende }] }), citations: [{ value: x.legende || x.fichier }] })
  const parts = [...usuel < 0 ? [{ type: G + 'Given', value: p.prenom, qualifiers: [{ name: G + 'Familiar' }] }] : [], ...prenoms.map((value, i) => ({ type: G + 'Given', value, ...si(i === usuel && prenoms.length > 1, { qualifiers: [{ name: G + 'Primary' }] }) })), { type: G + 'Surname', value: p.nom }]
  const facts = [...FAITS.filter(k => p[k]).map(k => fait(TYPES[k], p[k], `${k}-${p.id}`)), ...Object.keys(LISTES).flatMap(k => (p[k] || []).map(value => ({ type: LISTES[k], value }))), ...p.celibataire ? [{ type: G + 'MaritalStatus', value: 'Célibataire' }] : [], ...(p.residences || []).map(x => fait(G + 'Residence', x))]
  const notes = [...(p.notes || []).map(text => ({ text })), ...Object.keys(NOTES).flatMap(k => (p[k] || []).map(text => ({ subject: NOTES[k], text })))]
  const media = [...refs(p.photos, 'photo', fichier('photos')), ...refs(p.documents, 'document', fichier('documents'))], sources = refs(p.sources, 'source', x => ({ citations: [{ value: x }] })), modified = Date.parse(p.maj)
  const c = p.contact || {}, plus = x => ({ ...si(x.type, { usage: x.type }), ...si(x.source, { provenance: x.source }) }), A = { addresses: (c.adresses || []).map(x => ({ value: x.valeur, ...plus(x) })), phones: (c.telephones || []).map(x => ({ resource: 'tel:' + x.valeur.replace(/[^\d+]/g, ''), label: x.valeur, ...plus(x) })), emails: (c.courriels || []).map(x => ({ resource: 'mailto:' + x.valeur, ...plus(x) })), accounts: (c.liens || []).map(x => ({ serviceHomepage: { resource: x.valeur.match(/^https?:\/\/[^/]*/i)?.[0] }, accountName: x.valeur, ...plus(x) })) }
  for (const k in A) if (!A[k].length) delete A[k]
  return { persons: [{ id: p.id, ...si(p.sexe, { gender: { type: G + (p.sexe === 'F' ? 'Female' : 'Male') } }), names: [{ nameForms: [{ fullText: `${p.prenom} ${p.nom}`, parts }] }], ...si(facts.length, { facts }), ...si(notes.length, { notes }), ...si(sources.length, { sources }), ...si(media.length, { media }), ...si(modified, { attribution: { modified } }) }], ...si(Object.keys(A).length, { agents: [{ id: 'coordonnees', person: ref(p.id), ...A }] }), ...si(S.length, { sourceDescriptions: S }) }
}
export function lireFiche(doc, T) {
  const x = doc.persons[0], parts = x.names[0].nameForms[0].parts, D = parts.filter(y => y.type === G + 'Given'), a = (y, q) => y.qualifiers?.some(z => z.name === G + q), F = x.facts || [], N = x.notes || [], A = doc.agents?.[0] || {}, S = new Map((doc.sourceDescriptions || []).map(s => ['#' + s.id, s]))
  const p = { id: x.id, nom: parts.find(y => y.type === G + 'Surname').value, prenom: (D.find(y => a(y, 'Familiar')) || D.find(y => a(y, 'Primary')) || D[0]).value, prenoms: D.filter(y => !a(y, 'Familiar')).map(y => y.value) }
  if (x.gender) p.sexe = x.gender.type === G + 'Female' ? 'F' : 'M'
  for (const k of FAITS) { const f = F.find(y => y.type === TYPES[k]); if (f) p[k] = lireFait(f, T) }
  const de = t => F.filter(y => y.type === t).map(y => y.value), plus = y => ({ ...si(y.provenance, { source: y.provenance }) }), c = (L, v) => (L || []).map(y => ({ ...si(y.usage, { type: y.usage }), valeur: v(y), ...plus(y) }))
  p.professions = de(LISTES.professions)
  p.contact = { adresses: c(A.addresses, y => y.value).map(y => ({ ...y, ...si(T && Object.hasOwn(T, y.valeur) && T[y.valeur], { gps: T?.[y.valeur] }) })), telephones: c(A.phones, y => y.label || y.resource.replace(/^tel:/, '')), courriels: c(A.emails, y => y.resource.replace(/^mailto:/, '')), liens: c(A.accounts, y => y.accountName) }
  p.notes = N.filter(y => !y.subject).map(y => y.text); const fichiers = d => (x.media || []).map(y => S.get(y.description)).filter(y => y.about.startsWith(d + '/')).map(y => ({ fichier: y.about.slice(d.length + 1), ...si(y.titles, { legende: y.titles?.[0].value }) }))
  p.photos = fichiers('photos'); p.sources = (x.sources || []).map(y => S.get(y.description).citations[0].value)
  const poser = (k, L) => { if (L.length) p[k] = L }
  for (const k in NOTES) poser(k, N.filter(y => y.subject === NOTES[k]).map(y => y.text)); for (const k of ['diplomes', 'decorations']) poser(k, de(LISTES[k])); poser('documents', fichiers('documents')); poser('residences', F.filter(y => y.type === G + 'Residence').map(y => lireFait(y, T)))
  if (F.some(y => y.type === G + 'MaritalStatus' && y.value === 'Célibataire')) p.celibataire = true
  if (x.attribution?.modified) p.maj = new Date(x.attribution.modified).toISOString().slice(0, 10); return p
}

// ---------- unions : un « Couple », puis un « ParentChild » par parent et par enfant, rattaché au couple par « couple »
// Conjoint inconnu : le standard demande deux personnes ; la seconde est « #_<union> », qui ne désigne aucune fiche.
export const versRelations = U => ({ relationships: U.flatMap(u => {
  const fin = FINS[u.statut], facts = [...u.mariage || (!fin && u.statut !== 'union') ? [fait(ALLIANCES[u.statut] || ALLIANCES.marié, u.mariage || {}, `mariage-${u.id}`)] : [], ...fin ? [fait(fin, u.divorce || {}, `divorce-${u.id}`)] : []]
  return [{ id: u.id, type: G + 'Couple', person1: ref(u.conjoints[0]), person2: ref(u.conjoints[1] ?? '_' + u.id), ...si(facts.length, { facts }), ...si(u.notes?.length, { notes: u.notes?.map(text => ({ text })) }) }, ...u.enfants.flatMap(e => u.conjoints.map(c => ({ type: G + 'ParentChild', person1: ref(c), person2: ref(e), couple: ref(u.id) })))]
}) })
export function lireRelations(doc, T) {
  const U = new Map(), plein = o => Object.keys(o).length ? o : null
  for (const r of doc.relationships) if (r.type === G + 'Couple') {
    const F = r.facts || [], alliance = F.find(f => cleDe(ALLIANCES, f.type)), fin = F.find(f => cleDe(FINS, f.type)), u = { id: r.id, conjoints: [r.person1, r.person2].map(id).filter(i => i !== '_' + r.id), statut: fin ? cleDe(FINS, fin.type) : alliance ? cleDe(ALLIANCES, alliance.type) : 'union' }
    const m = alliance && plein(lireFait(alliance, T)), d = fin && plein(lireFait(fin, T)); if (m) u.mariage = m; if (d) u.divorce = d; u.enfants = []; if (r.notes) u.notes = r.notes.map(n => n.text); U.set(r.id, u)
  }
  for (const r of doc.relationships) if (r.type === G + 'ParentChild') { const u = r.couple && U.get(id(r.couple)); if (!u) throw new Error(`Filiation sans union : ${id(r.person1)}, ${id(r.person2)}`); if (!u.enfants.includes(id(r.person2))) u.enfants.push(id(r.person2)) }
  return [...U.values()]
}

// ---------- évènements : qui était présent, et les annonces de l'ancien site
const role = ({ personne, role }) => ({ type: G + ({ témoin: 'Witness', officiant: 'Official' }[role] || 'Participant'), person: ref(personne), ...si(role !== 'témoin' && role !== 'officiant', { details: role }) }), principal = i => ({ type: G + 'Principal', person: ref(i) })
export function versEvenements(d) {
  const E = [], noter = (k, i, gens, x) => { if (x?.participants?.length) E.push({ id: `evenement-${k}-${i}`, type: TYPES[k], fact: ref(`${k}-${i}`), roles: [...gens.map(principal), ...x.participants.map(role)] }) }
  for (const i of Object.keys(d.personnes).sort()) for (const k of FAITS) noter(k, i, [i], d.personnes[i][k]); for (const u of d.graphe.unions) for (const k of ['mariage', 'divorce']) noter(k, u.id, u.conjoints, u[k])
  return { events: [...E, ...d.evenements.map(e => ({ id: e.id, type: TYPES[e.type], ...e.fait ? { fact: ref(e.fait) } : { date: { formal: '+' + e.date } }, notes: [{ subject: e.titre, text: e.texte }], roles: (e.personnes || []).map(principal) }))] }
}
// remet les participants sur les fiches et les unions, et rend les annonces
export function lireEvenements(doc, d) {
  const U = new Map(d.graphe.unions.map(u => [u.id, u])), annonces = []
  for (const e of doc.events) {
    if (e.notes) { annonces.push({ id: e.id, type: cleDe(TYPES, e.type), ...e.fact ? { fait: id(e.fact) } : { date: lireDate(e.date).date }, titre: e.notes[0].subject, texte: e.notes[0].text, personnes: e.roles.map(r => id(r.person)) }); continue }
    const [, k, i] = id(e.fact).match(/^([a-z]+)-(.+)$/), x = k === 'mariage' || k === 'divorce' ? U.get(i) : d.personnes[i]; if (!x) throw new Error(`Évènement sans fait : ${id(e.fact)}`)
    x[k] = { ...x[k], participants: e.roles.filter(r => r.type !== G + 'Principal').map(r => ({ personne: id(r.person), role: r.details || (r.type === G + 'Official' ? 'officiant' : 'témoin') })) }
  }
  return annonces
}

// ---------- lieux : position GPS de chaque libellé (null : introuvable), écrite une seule fois pour toutes les fiches
export const versLieux = T => ({ places: Object.keys(T).sort().map(t => ({ names: [{ value: t }], ...T[t] && { latitude: T[t].lat, longitude: T[t].lon, precision: T[t].precision, commune: T[t].ville } })) })
export const lireLieux = doc => Object.fromEntries(doc.places.map(x => [x.names[0].value, x.latitude === undefined ? null : { lat: x.latitude, lon: x.longitude, precision: x.precision, ville: x.commune }]))
export function lieuxDe(d) {
  const T = {}, noter = (x, k = 'lieu') => { if (x?.[k] && x.gps) T[x[k]] = x.gps }
  for (const p of Object.values(d.personnes)) { FAITS.forEach(k => noter(p[k])); p.residences?.forEach(x => noter(x)); p.contact?.adresses?.forEach(x => noter(x, 'valeur')) } for (const u of d.graphe.unions) { noter(u.mariage); noter(u.divorce) } return T
}

// ---------- fichiers d'une famille, tels qu'ils sont rangés sur le disque et dans les exports ; les listes ont une ligne par élément
export const enTexte = o => { const k = ['relationships', 'events', 'places'].find(k => o[k]); return k ? `{"${k}": [\n${o[k].map(x => JSON.stringify(x)).join(',\n')}\n]}\n` : JSON.stringify(o, null, 2) + '\n' }
export const fichiers = (d, T = lieuxDe(d)) => [...Object.values(d.personnes).map(p => [`personnes/${p.id}/fiche.json`, versFiche(p)]), ['commun/relations.json', versRelations(d.graphe.unions)], ['commun/evenements.json', versEvenements(d)], ['commun/lieux.json', versLieux(T)], ['commun/arbres.json', d.graphe.arbres], ['commun/albums.json', d.photos || []], ['commun/souvenirs.json', d.memoires], ['commun/questions.json', d.questions || []], ['commun/sources.json', d.site?.sources || {}]]

// Toute la famille en un seul document GEDCOM X, sans dépendance : pour un logiciel, chaque évènement porte ici sa date
export function documentUnique(d) {
  const R = { persons: [], relationships: versRelations(d.graphe.unions).relationships, events: [], sourceDescriptions: [], agents: [], places: [], documents: [] }, P = versLieux(lieuxDe(d)).places, lieux = new Map(P.map((x, i) => [x.names[0].value, `lieu-${i + 1}`])), faits = new Map(), citees = new Map()
  R.places = P.map((x, i) => ({ id: `lieu-${i + 1}`, ...x }))
  const situer = F => { for (const f of F || []) { if (f.place && lieux.has(f.place.original)) f.place.description = '#' + lieux.get(f.place.original); if (f.id) faits.set(f.id, f) } }
  for (const p of Object.values(d.personnes)) {
    const { persons: [x], agents = [], sourceDescriptions = [] } = versFiche(p), nouveau = new Map()
    for (const s of sourceDescriptions) {
      const cle = s.about ? null : s.citations[0].value; if (cle && citees.has(cle)) { nouveau.set('#' + s.id, citees.get(cle)); continue }
      const i = cle ? `source-${citees.size + 1}` : `${s.id}-${p.id}`; if (cle) citees.set(cle, i); nouveau.set('#' + s.id, i); R.sourceDescriptions.push({ ...s, id: i, ...si(s.about, { about: `personnes/${p.id}/${s.about}` }) })
    }
    for (const k of ['sources', 'media']) x[k]?.forEach(r => r.description = '#' + nouveau.get(r.description)); situer(x.facts); R.persons.push(x); for (const a of agents) R.agents.push({ ...a, id: `coordonnees-${p.id}`, names: [{ value: `${p.prenom} ${p.nom}` }] })
  }
  for (const r of R.relationships) situer(r.facts)
  for (const u of d.graphe.unions) if (u.conjoints.length < 2) R.persons.push({ id: '_' + u.id, notes: [{ text: 'Conjoint inconnu' }] })
  R.events = versEvenements(d).events.map(e => { const f = e.fact && faits.get(id(e.fact)); return { ...e, ...si(f?.date, { date: f?.date }), ...si(f?.place, { place: f?.place }) } })
  R.documents = d.memoires.map(m => ({ id: `souvenir-${m.id}`, type: G + 'Transcription', textType: 'plain', text: [m.titre, m.resume, ...m.texte || []].filter(Boolean).join('\n') })); return R
}
