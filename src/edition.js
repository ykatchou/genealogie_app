import { h, nomComplet, annees, norm, age } from './outils.js'
import { logoSexe } from './sexe.js'
import { nouvelId, STATUTS } from './operations.js'
import { saisie, choix, champ, bascule, bouge, champDate, champLieu, champPersonne, champPhotos, etiquettes } from './champs.js'

const aujourdhui = () => new Date().toISOString().slice(0, 10), textes = t => t.value.split('\n').map(s => s.trim()).filter(Boolean)
// sections : [[titre, contenu], …] ; avec plus de deux, un sommaire à gauche. L'en-tête et les boutons restent visibles.
function fenetre(ctx, titre, sections, enregistrer, { autre, image, fermer } = {}) {
  let change = false, sur = false; const err = h('p.erreur', { role: 'alert' }), ok = h('button.principal', { type: 'submit' }, ctx.propose ? 'Proposer' : 'Enregistrer'), etat = h('span.etat', {})
  const garde = h('div.garde', { role: 'alertdialog', 'aria-label': 'Modifications non enregistrées', hidden: true }, h('span', {}, 'Vos modifications ne sont pas enregistrées.'), h('button', { type: 'button', onclick: () => { garde.hidden = true; ok.focus() } }, 'Continuer la saisie'), h('button', { type: 'button', onclick: () => { sur = true; d.close() } }, 'Abandonner'))
  const quitter = () => { if (!change || sur) return d.close(); garde.hidden = false; garde.querySelector('button').focus() }
  const S = sections.filter(Boolean).map(([t, ...e]) => h('section', { id: 'partie-' + norm(t).replaceAll(' ', '-') }, t && h('h3', {}, t), e)), zone = h('div.parties', {}, S)
  const liens = S.map(s => h('button', { type: 'button', onclick: () => { zone.scrollTo({ top: zone.scrollTop + s.getBoundingClientRect().top - zone.getBoundingClientRect().top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); s.querySelector('input:not([type=file]),select,textarea')?.focus({ preventScroll: true }) } }, s.querySelector('h3')?.textContent))
  const suivre = () => { if (S.length < 3) return; const y = zone.getBoundingClientRect().top + 90, bas = zone.scrollTop + zone.clientHeight >= zone.scrollHeight - 4, i = bas ? S.length - 1 : Math.max(0, S.findLastIndex(s => s.getBoundingClientRect().top <= y)); liens.forEach((l, k) => k === i ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')) }
  const form = h('form', { noValidate: true, onsubmit: async e => {
    e.preventDefault(); if (ok.disabled) return; err.textContent = ''; const vide = [...form.querySelectorAll('input,select,textarea')].find(x => !x.checkValidity())
    if (vide) { vide.focus(); vide.scrollIntoView({ block: 'center' }); err.textContent = vide.validity.valueMissing ? `${form.querySelector(`label[for="${vide.id}"]`)?.textContent || 'Ce champ'} : à remplir.` : vide.validationMessage; return }
    ok.disabled = true; etat.textContent = 'Enregistrement…'; try { await enregistrer(); sur = true; d.close(); if (!ctx.propose) annoncer('Modifications enregistrées') } catch (x) { err.textContent = x.message; etat.textContent = '' } ok.disabled = false
  } }, h('header', {}, image, h('h2', {}, titre), h('button.fermer', { type: 'button', 'aria-label': 'Fermer', onclick: quitter }, '×')), h('div.corps', {}, S.length > 2 && h('nav', { 'aria-label': 'Parties de la fiche' }, liens), zone), garde, h('footer', {}, err, h('div.actions', {}, ok, h('button', { type: 'button', onclick: quitter }, 'Annuler'), autre, etat)))
  const d = h('dialog.edition' + (S.length > 2 ? '.large' : ''), { 'aria-label': titre, oncancel: e => { if (e.target === d) { e.preventDefault(); quitter() } }, onclose: () => { d.remove(); fermer?.() } }, form)
  for (const t of ['input', 'change']) form.addEventListener(t, () => { change = true; etat.textContent = 'Modifications non enregistrées' })
  d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); if (garde.hidden) quitter(); else garde.querySelector('button').click() } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit() } else if (e.key === 'Enter' && e.target.matches('input:not([type=file])')) e.preventDefault() })
  zone.addEventListener('scroll', suivre, { passive: true }); document.body.append(d); d.showModal(); suivre(); return d
}
function annoncer(t) { const a = h('div.annonce', { role: 'status' }, t); document.body.append(a); setTimeout(() => a.remove(), 3500) }
// une ligne par coordonnée, avec son type
function lignes(valeurs, types, ajout, faire) {
  const z = h('div', {}), L = new Set(), aj = (x = {}) => {
    const t = types && choix(x.type || types[0][0], types.some(([k]) => k === (x.type || types[0][0])) ? types : [...types, [x.type, x.type]], { 'aria-label': 'Type' }), v = faire(x), l = h('div.coordonnee', {}, t, v.el || v, h('button.discret', { type: 'button', 'aria-label': 'Retirer cette ligne', onclick: () => { L.delete(o); bouge(z); l.remove() } }, 'Retirer'))
    const o = { lire: () => { const s = (v.entree || v).value.trim(); return s && { ...(t && { type: t.value }), valeur: s, ...(x.source && s === x.valeur && { source: x.source }), ...(x.gps && s === x.valeur && { gps: x.gps }) } } }; L.add(o); z.append(l); return v.entree || v
  }
  valeurs?.forEach(aj); return { el: h('div.groupe', {}, z, h('button.ajout', { type: 'button', onclick: () => aj().focus() }, ajout)), lire: () => [...L].map(o => o.lire()).filter(Boolean) }
}
// date et lieu d'un évènement ; ce qui n'a pas de champ (précision, paroisse) est gardé
const quand = (ctx, x, change) => { const d = champDate(x, change), l = champLieu(ctx, x?.lieu, x?.gps); return { d, l, lire: () => { const date = d.lire(), lieu = l.lire(), v = { ...(x?.precision && date === (x.date || '') && { precision: x.precision }), ...(date && { date }), ...(lieu && { lieu }), ...(x?.gps && lieu === x.lieu && { gps: x.gps }), ...(x?.paroisse && { paroisse: x.paroisse }) }; return Object.keys(v).length ? v : null } } }

// Réduit la photo et retire ses métadonnées (dont la position GPS)
async function reduire(f) {
  let im; try { im = await createImageBitmap(f, { imageOrientation: 'from-image' }) } catch { throw new Error(`« ${f.name} » ne peut pas être lue. Choisissez une photo JPEG ou PNG.`) }
  const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = h('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .85).split(',')[1]
}
export function formulairePersonne(ctx, p) {
  const D = ctx.D, n = p || {}, c = n.contact || {}, seul = p ? [p.id] : [], tN = presents(ctx, n.naissance, ['témoin'], seul), tB = presents(ctx, n.bapteme, ['parrain', 'marraine'], seul), tD = presents(ctx, n.deces, ['témoin'], seul)
  const prenom = saisie(n.prenom, { required: true }), nom = saisie(n.nom, { required: true }), prenoms = saisie((n.prenoms || []).join(', ')), sexe = bascule('Sexe', n.sexe || '', [['F', 'Femme'], ['M', 'Homme'], ['', 'Non précisé']]), alerte = h('p.alerte', { role: 'status' }), double = h('p.alerte', { role: 'status' })
  const naiss = quand(ctx, n.naissance, () => coherence()), deces = quand(ctx, n.deces, () => coherence()), bapt = quand(ctx, n.bapteme), fin = h('div.deroule', { hidden: !n.deces }, h('div.cote', {}, champ('Décédé(e) le', deces.d), champ('À', deces.l)), tD.el)
  const note = h('p.note', { hidden: !n.deces }, 'Les adresses d’une personne décédée ne sont pas montrées sur la carte.'), vie = bascule('Situation', n.deces ? 'non' : 'oui', [['oui', 'En vie, ou non connu'], ['non', 'Décédé(e)']], v => { fin.hidden = note.hidden = v === 'oui'; coherence() })
  function coherence() { if (!deces || !vie) return; let a, b; try { a = naiss.d.lire(); b = vie.lire() === 'non' ? deces.d.lire() : '' } catch { return } const futur = [a, b].some(x => x > aujourdhui()), k = Math.min(a?.length, b?.length), ans = a && b && age(a, b); alerte.textContent = futur ? 'Cette date est dans le futur.' : a && b && b.slice(0, k) < a.slice(0, k) ? 'Le décès est avant la naissance : une des deux dates est à revoir.' : ans > 115 ? `${ans} ans à son décès : une des deux dates est peut-être à revoir.` : '' }
  const doublon = () => { const q = norm(prenom.value), m = norm(nom.value), L = q && m ? Object.values(D.personnes).filter(x => x.id !== p?.id && norm(x.nom) === m && norm(x.prenom) === q) : []; double.replaceChildren(...L.length && !p ? ['Une fiche porte déjà ce nom : ', ...L.slice(0, 4).flatMap((x, i) => [i ? ', ' : '', h('a', { href: '#/p/' + x.id, target: '_blank' }, `${nomComplet(x)}${annees(x) ? ` (${annees(x)})` : ''}`)])] : []) }; nom.addEventListener('blur', doublon); prenom.addEventListener('blur', doublon)
  const metiers = [...new Set(Object.values(D.personnes).flatMap(x => x.professions || []))].sort((a, b) => a.length - b.length), prof = etiquettes(n.professions, metiers, 'Ajouter un métier, puis Entrée'), notes = h('textarea', { rows: 4, value: (n.notes || []).join('\n') })
  const simple = a => x => saisie(x.valeur, a), adr = lignes(c.adresses, [['domicile', 'Domicile'], ['vacances', 'Vacances'], ['travail', 'Travail']], 'Ajouter une adresse', x => champLieu(ctx, x.valeur, x.gps, { rue: true, 'aria-label': 'Adresse' })), tel = lignes(c.telephones, [['mobile', 'Mobile'], ['domicile', 'Domicile'], ['travail', 'Travail'], ['autre', 'Autre']], 'Ajouter un téléphone', simple({ type: 'tel', 'aria-label': 'Téléphone' })), mail = lignes(c.courriels, null, 'Ajouter un e-mail', simple({ type: 'email', 'aria-label': 'E-mail' })), liens = lignes(c.liens, [['linkedin', 'LinkedIn'], ['site', 'Site internet'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['autre', 'Autre']], 'Ajouter un lien', simple({ type: 'url', placeholder: 'https://', 'aria-label': 'Lien' }))
  const verif = p?.aVerifier?.length ? h('input', { type: 'checkbox' }) : null, photos = champPhotos(ctx, n.photos), autres = [n.bapteme, n.naissance?.participants?.length].some(Boolean); coherence()
  fenetre(ctx, p ? nomComplet(p) : 'Nouvelle fiche', [
    ['Identité', h('div.cote', {}, champ('Prénom', prenom, 'Celui qui est utilisé'), champ('Nom de naissance', nom)), double, champ('Tous les prénoms', prenoms, 'Dans l’ordre, séparés par des virgules'), h('div.champ', {}, h('span', {}, 'Sexe'), sexe.el), champ('Métiers', prof)],
    ['Naissance et décès', h('div.cote', {}, champ('Né(e) le', naiss.d), champ('À', naiss.l)), h('div.champ', {}, h('span', {}, 'Situation'), vie.el), fin, alerte, h('details', { open: autres }, h('summary', {}, 'Baptême et témoins'), h('div.cote', {}, champ('Baptisé(e) le', bapt.d), champ('À', bapt.l)), tB.el, h('p.sous-titre', {}, 'Déclaration de naissance'), tN.el)],
    ['Coordonnées', note, adr.el, tel.el, mail.el, liens.el], ['Photos', photos.el], ['Notes', champ('Notes', notes, 'Une note par ligne'), verif && h('label.case', {}, verif, ' Les points « à vérifier » de cette fiche sont réglés')]],
  async () => {
    const x = p ? structuredClone(p) : {}, poser = (k, v) => { if (v === null || v === undefined || v === '') delete x[k]; else x[k] = v }, ops = [], pris = new Set(), na = tN.poser(naiss.lire(), pris, ops); x.id = p?.id || nouvelId(`${nom.value}-${prenom.value}${na?.date ? '-' + na.date.slice(0, 4) : ''}`, i => D.personnes[i])
    x.nom = nom.value.trim(); x.prenom = prenom.value.trim(); const pr = prenoms.value.split(',').map(s => s.trim()).filter(Boolean); x.prenoms = pr.length ? pr : [x.prenom]
    poser('sexe', sexe.lire()); poser('naissance', na); poser('bapteme', tB.poser(bapt.lire(), pris, ops)); poser('deces', vie.lire() === 'non' ? tD.poser(deces.lire(), pris, ops) || {} : null); x.professions = prof.lire(); x.notes = textes(notes)
    x.contact = { adresses: adr.lire(), telephones: tel.lire(), courriels: mail.lire(), liens: liens.lire().map(l => ({ ...l, valeur: /^https?:\/\//i.test(l.valeur) ? l.valeur : 'https://' + l.valeur })) }; if (verif?.checked) delete x.aVerifier
    x.photos = []; for (const { f, source, legende } of photos.lire()) { let fichier = f?.fichier; if (source) { fichier = `${x.id}-${Date.now().toString(36)}${ops.length}.jpg`; ops.push({ type: 'photo', fichier, base64: await reduire(source) }) } const { legende: _, ...g } = f || {}; x.photos.push({ ...g, fichier, ...(legende.trim() && { legende: legende.trim() }) }) }
    x.maj = aujourdhui(); await ctx.modifier([...ops, { type: 'personne', avant: p || null, valeur: x }]); if (!p) ctx.aller('#/p/' + x.id)
  }, { image: p && ctx.portrait(p), fermer: photos.fermer })
}
const personne = (ctx, titre, exclus = [], plus) => champPersonne(ctx, titre, { exclus, ...plus, nouvelle: (prenom, nom, date, pris) => {
  const i = nouvelId(`${nom}-${prenom}${date ? '-' + date.slice(0, 4) : ''}`, i => ctx.D.personnes[i] || pris.has(i)); pris.add(i)
  return { id: i, op: { type: 'personne', avant: null, valeur: { id: i, nom, prenom, prenoms: [prenom], ...(date && { naissance: { date } }), professions: [], contact: { adresses: [], telephones: [], courriels: [], liens: [] }, notes: [], photos: [], sources: [], maj: aujourdhui() } } }
} })
// fiches déjà liées, que l'on peut retirer, et fiches à ajouter. boutons : [[texte, titre du champ, valeur gardée], …]
function liees(ctx, ids, boutons, { exclus = [], verbe = 'Retirer', dire = () => '', nom } = {}) {
  let gardes = [...ids]; const nv = [], ul = h('ul.liees', {}), id = x => x.personne || x
  const dessiner = () => ul.replaceChildren(...gardes.map(x => { const p = ctx.D.personnes[id(x)]; return h('li', {}, ctx.portrait(p), h('div', {}, dire(x) && h('small', {}, dire(x)), logoSexe(p, ctx.D.personnes), nomComplet(p), h('small', {}, annees(p))), h('button.discret', { type: 'button', onclick: () => { gardes = gardes.filter(y => y !== x); bouge(ul); dessiner() } }, verbe)) })); dessiner()
  const z = h('div', {}), ajouter = (titre, v) => { const o = { v }; o.e = personne(ctx, titre, [...exclus, ...gardes.map(id)], { nom, retirer: () => { nv.splice(nv.indexOf(o), 1); o.e.el.remove() } }); nv.push(o); z.append(o.e.el); o.e.focus() }
  return { el: h('div.groupe', {}, ul, z, h('div.ajouts', {}, boutons.map(([t, titre, v]) => h('button.ajout', { type: 'button', onclick: () => ajouter(titre, v) }, t)))), lire: (pris, ops) => [...gardes, ...nv.map(({ e, v }) => { const r = e.lire(pris); r?.op && ops.push(r.op); return r && (v ? { personne: r.id, role: v } : r.id) }).filter(Boolean)] }
}
// Témoins, parrain, marraine d'un évènement : notés sur l'évènement, qui garde sa seule date
function presents(ctx, x, roles, exclus) {
  const maj = r => r[0].toUpperCase() + r.slice(1), L = liees(ctx, x?.participants || [], roles.map(r => [r === 'marraine' ? 'Ajouter une marraine' : `Ajouter un ${r}`, maj(r), r]), { exclus: exclus.filter(Boolean), dire: y => maj(y.role) })
  return { el: L.el, poser: (v, pris, ops) => { const P = L.lire(pris, ops); return P.length ? { ...v, participants: P } : v } }
}
export function formulaireUnion(ctx, id, u) {
  const D = ctx.D, p = D.personnes[id], autre = u?.conjoints.find(i => i !== id), conj = autre ? null : personne(ctx, 'Conjoint(e)', [id]), dv = quand(ctx, u?.divorce), fin = h('div.deroule', { hidden: u?.statut !== 'divorcé' }, h('div.cote', {}, champ('Divorcés le', dv.d), champ('À', dv.l)))
  const statut = choix(u?.statut || 'marié', STATUTS.map(s => [s, { 'marié': 'Mariés', 'pacsé': 'Pacsés', union: 'En union', 'séparé': 'Séparés', 'divorcé': 'Divorcés', veuvage: 'Veuvage' }[s]]), { onchange: () => { fin.hidden = statut.value !== 'divorcé' } }), m = quand(ctx, u?.mariage), tM = presents(ctx, u?.mariage, ['témoin', 'officiant'], [id, autre]), notes = h('textarea', { rows: 2, value: (u?.notes || []).join('\n') })
  const enfants = liees(ctx, u?.enfants || [], [['Ajouter un enfant', 'Enfant']], { exclus: [id, autre].filter(Boolean), verbe: 'Détacher', nom: u?.enfants.length ? D.personnes[u.enfants[0]].nom : p.nom })
  fenetre(ctx, autre ? `${nomComplet(p)} et ${nomComplet(D.personnes[autre])}` : `Nouvelle union de ${nomComplet(p)}`, [conj && ['Conjoint', conj.el], ['Mariage ou union', champ('Situation', statut), h('div.cote', {}, champ('Mariage ou pacs le', m.d), champ('À', m.l)), fin, tM.el], ['Enfants', enfants.el], ['Notes', champ('Notes', notes, 'Une note par ligne')]],
  async () => {
    const pris = new Set(), ops = [], x = u ? structuredClone(u) : { id: nouvelId('u' + (Math.max(0, ...D.graphe.unions.map(v => +v.id.slice(1) || 0)) + 1), i => D.graphe.unions.some(v => v.id === i)), conjoints: [id], enfants: [] }
    const c = conj?.lire(pris); if (c) { x.conjoints = [...x.conjoints, c.id]; c.op && ops.push(c.op) }
    x.statut = statut.value; for (const [k, v] of [['mariage', tM.poser(m.lire(), pris, ops)], ['divorce', statut.value === 'divorcé' ? dv.lire() : null]]) v ? x[k] = v : delete x[k]
    const t = textes(notes); t.length ? x.notes = t : delete x.notes; x.enfants = enfants.lire(pris, ops)
    if (!u && x.conjoints.length === 1 && !x.enfants.length) throw new Error('Indiquez un conjoint ou au moins un enfant.')
    x.enfants.sort((a, b) => { const f = i => D.personnes[i]?.naissance?.date || ops.find(o => o.valeur?.id === i)?.valeur.naissance?.date || '9'; return f(a).localeCompare(f(b)) })
    await ctx.modifier([...ops, { type: 'union', avant: u || null, valeur: x }])
  })
}
export function formulaireAlbum(ctx, a) {
  const D = ctx.D, titre = saisie(a?.titre, { required: true }), groupes = [...new Set((D.photos || []).map(x => x.groupe).filter(Boolean))], groupe = saisie(a?.groupe), texte = h('textarea', { rows: 2, value: a?.texte || '' }), photos = champPhotos(ctx, [], false)
  const dl = h('datalist', { id: 'groupes' }, groupes.map(g => h('option', { value: g }))); groupe.setAttribute('list', 'groupes')
  fenetre(ctx, a ? `Album « ${a.titre} »` : 'Nouvel album', [['', champ('Titre', titre), champ('Rubrique', groupe, 'Par exemple : Photos anciennes'), dl, champ('Présentation', texte), h('p.sous-titre', {}, 'Photos à ajouter'), photos.el, h('p.note', {}, 'Les personnes présentes se règlent ensuite, photo par photo.')]], async () => {
    const id = a?.id || nouvelId(titre.value, i => (D.photos || []).some(x => x.id === i)), base = 'album-' + id.slice(0, 40).replace(/-$/, ''), ops = [], nv = []; if (!a && !photos.lire().length) throw new Error('Ajoutez au moins une photo.')
    for (const { source, legende } of photos.lire()) { const fichier = `${base}-${Date.now().toString(36)}${ops.length}.jpg`; ops.push({ type: 'photo', fichier, base64: await reduire(source) }); nv.push({ fichier, ...(legende.trim() && { legende: legende.trim() }), personnes: [] }) }
    const x = { ...(a || {}), id, titre: titre.value.trim(), photos: [...(a?.photos || []), ...nv] }; for (const [k, v] of [['groupe', groupe.value.trim()], ['texte', texte.value.trim()]]) v ? x[k] = v : delete x[k]
    await ctx.modifier([...ops, { type: 'album', avant: a || null, valeur: x }]); ctx.aller('#/photos/' + id)
  }, { fermer: photos.fermer })
}
export function formulairePhoto(ctx, a, f) {
  const leg = h('textarea', { rows: 2, value: f.legende || '' }), date = champDate(f), gens = liees(ctx, f.personnes, [['Ajouter une personne', 'Personne']]), enregistrer = async photos => ctx.modifier([{ type: 'album', avant: a, valeur: { ...a, photos } }])
  const d = fenetre(ctx, 'Modifier la photo', [['', champ('Légende', leg), champ('Date', date), h('p.sous-titre', {}, 'Personnes sur la photo'), gens.el]], async () => {
    const ops = [], ids = gens.lire(new Set(), ops), jour = date.lire(), g = { fichier: f.fichier, ...(leg.value.trim() && { legende: leg.value.trim() }), personnes: [...new Set(ids)], ...(jour && { date: jour }) }
    await ctx.modifier([...ops, { type: 'album', avant: a, valeur: { ...a, photos: a.photos.map(x => x === f ? g : x) } }])
  }, { autre: h('button.discret', { type: 'button', onclick: async () => { if (confirm('Retirer cette photo de l’album ?')) try { await enregistrer(a.photos.filter(x => x !== f)); d.close() } catch (e) { alert(e.message) } } }, 'Retirer de l’album') })
}
