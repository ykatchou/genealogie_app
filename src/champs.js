// Champs des formulaires : dates lues en toutes lettres, lieux vérifiés pour la carte, choix d'une fiche, étiquettes, photos
import { h, dateLongue, lireDate, dateCourte, nomComplet, annees, norm } from './outils.js'
import { DEPARTEMENTS, decoder } from './fondcarte.js'

let numero = 0
export const saisie = (v = '', a) => h('input', { type: 'text', value: v ?? '', autocomplete: 'off', ...a })
export const choix = (v, opts, a) => h('select', a, opts.map(([k, t]) => h('option', { value: k, selected: k === v }, t)))
export const bouge = e => e.dispatchEvent(new Event('change', { bubbles: true }))
// e : un champ, ou { el, entree } ; l'étiquette vise toujours la zone de saisie
export function champ(titre, e, aide) {
  const entree = e.entree || e; entree.id ||= 'champ' + ++numero; const a = aide && h('small', { id: entree.id + '-aide' }, aide); if (a) entree.setAttribute('aria-describedby', a.id)
  return h('div.champ', {}, h('label', { htmlFor: entree.id }, titre), e.el || e, a)
}
export const bascule = (nom, v, opts, change) => {
  const R = opts.map(([k, t]) => h('input', { type: 'radio', name: nom + ++numero, value: k, checked: k === v })); R.forEach(r => { r.name = R[0].name; r.onchange = () => change?.(r.value) })
  return { el: h('div.bascule', { role: 'radiogroup', 'aria-label': nom }, R.map((r, i) => h('label', {}, r, h('span', {}, opts[i][1])))), lire: () => R.find(r => r.checked)?.value || '' }
}

// Zone de saisie avec propositions. chercher(texte) => [{ titre, detail, image, valeur, faire }] ; choisir(proposition)
export function combo(entree, chercher, choisir, attente = 0) {
  const id = 'propositions' + ++numero, liste = h('ul.propositions', { id, role: 'listbox', hidden: true }); let L = [], rang = -1, tour = 0, minuterie
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id })) entree.setAttribute(k, v)
  const fermer = () => { tour++; clearTimeout(minuterie); liste.hidden = true; rang = -1; entree.setAttribute('aria-expanded', 'false'); entree.removeAttribute('aria-activedescendant') }
  const prendre = x => { fermer(); choisir(x) }
  const montrer = () => { [...liste.children].forEach((l, i) => l.setAttribute('aria-selected', i === rang)); const l = liste.children[rang]; if (l) { entree.setAttribute('aria-activedescendant', l.id); l.scrollIntoView({ block: 'nearest' }) } else entree.removeAttribute('aria-activedescendant') }
  const proposer = async () => {
    const moi = ++tour, r = await Promise.resolve(chercher(entree.value)).catch(() => []); if (moi !== tour || document.activeElement !== entree) return
    L = r; rang = -1; liste.replaceChildren(...L.map((x, i) => h('li', { role: 'option', id: `${id}-${i}`, 'aria-selected': 'false', onpointerdown: e => { e.preventDefault(); prendre(x) } }, x.image, h('div', {}, h('strong', {}, x.titre), x.detail && h('span', {}, x.detail)))))
    liste.hidden = !L.length; entree.setAttribute('aria-expanded', String(!!L.length)); if (L.length) liste.scrollIntoView({ block: 'nearest' })
  }
  entree.addEventListener('input', () => { clearTimeout(minuterie); minuterie = setTimeout(proposer, attente) }); entree.addEventListener('blur', fermer)
  entree.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !liste.hidden) { e.preventDefault(); e.stopPropagation(); return fermer() } if (liste.hidden) { if (e.key === 'ArrowDown') { e.preventDefault(); proposer() } return }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); rang = (rang + (e.key === 'ArrowDown' ? 1 : L.length + (rang < 0 ? 0 : -1))) % L.length; montrer() } else if (e.key === 'Enter' && rang >= 0) { e.preventDefault(); prendre(L[rang]) }
  })
  return h('div.combo', {}, entree, liste)
}

// ---------- date : « 28/09/1908 », « 28 septembre 1908 », « 1908 » ; relue en toutes lettres sous le champ
export function champDate(x, change) {
  const entree = saisie(dateCourte(x?.date), { placeholder: 'jj/mm/aaaa, mois ou année', inputMode: 'text' }), dit = h('small.relu', { 'aria-live': 'polite' })
  const lire = () => { try { const d = lireDate(entree.value); entree.setCustomValidity(''); return d } catch (e) { entree.setCustomValidity(e.message); throw e } }
  const relire = fin => {
    let d = ''; dit.className = 'relu'; try { d = lire(); dit.textContent = d ? dateLongue(d) : '' } catch (e) { dit.textContent = fin ? e.message : ''; if (fin) dit.className = 'relu faux' }
    if (d === (x?.date || '') && x?.precision) dit.textContent = `Précision gardée tant que la date ne change pas : ${x.precision}`; entree.setAttribute('aria-invalid', String(dit.className.includes('faux')))
  }
  entree.addEventListener('input', () => { relire(false); change?.() }); entree.addEventListener('blur', () => relire(true)); relire(false)
  return { el: h('div', {}, entree, dit), entree, lire }
}

// ---------- lieu : proposé et vérifié avec les mêmes bases que la carte
let contours
function reperer(gps) { // la France en petit, avec un point : une homonyme à l'autre bout du pays saute aux yeux
  const X = lon => (lon + 5.3) * 6.9, Y = lat => (51.3 - lat) * 10; contours ??= DEPARTEMENTS.flatMap(d => d.p).map(a => 'M' + decoder(a).filter((_, i, A) => i % 4 === 0 || A.length < 12).map(([a, b]) => `${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join('L') + 'z').join('')
  const s = (t, a, ...e) => { const x = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) x.setAttribute(k, a[k]); x.append(...e); return x }, x = X(gps.lon), y = Y(gps.lat); if (x < 0 || x > 106 || y < 0 || y > 101) return ''
  return s('svg', { viewBox: '0 0 106 101', class: 'reperage', 'aria-hidden': 'true' }, s('path', { d: contours }), s('circle', { cx: x, cy: y, r: 5 }))
}
const situer = (g, voie) => ({ adresse: [`Adresse exacte trouvée, ${g.ville}`, true], rue: [voie && /\d/.test(voie) ? `Rue trouvée, mais pas ce numéro : point au milieu de la rue, ${g.ville}` : `Rue trouvée, ${g.ville}`, !(voie && /\d/.test(voie))], 'lieu-dit': [`Lieu-dit trouvé, ${g.ville}`, true], commune: voie ? [`Rue non trouvée : point au centre de ${g.ville}`, false] : [`${g.ville}`, true], pays: [`Seul le pays est reconnu : ${g.ville}`, false] }[g.precision] || [g.ville, true])
const CONSEILS = [[/ambigu/, 'Plusieurs communes portent ce nom : choisissez dans la liste, ou ajoutez le département, par exemple « Saint-Denis (93) ».'], [/département/, 'Aucune commune de ce nom dans ce département.'], [/reconnu|introuvable|commune|pays/, 'Lieu non trouvé. Écrivez « 12 rue des Lilas, 35000 Rennes », « Rennes » ou « Londres, Angleterre ».']]
// ctx.chercherLieu(texte, rue) et ctx.situerLieu(texte) n'existent que si le site tourne sur un serveur
export function champLieu(ctx, texte, gps, { rue = false, ...attrs } = {}) {
  const entree = saisie(texte, { placeholder: rue ? '12 rue des Lilas, 35000 Rennes' : 'Commune, ou ville et pays', ...attrs }), etat = h('div.sur-carte', { 'aria-live': 'polite' }); let tour = 0, minuterie, dernier = null
  const afficher = (genre, t, g) => { etat.className = 'sur-carte ' + genre; etat.replaceChildren(...[g && reperer(g), t && h('span', {}, t)].filter(Boolean)) }
  // ce qui précède la ville : une rue attendue qu'on ne trouve pas doit se voir
  const voie = t => { const m = t.match(/^(.*?)[\s,]*\b\d{5}\b/) || t.match(/^(\s*(?:\d|(?:rue|avenue|av|boulevard|bd|place|pl|chemin|route|impasse|allée|quai|square|cours)\b).*),[^,]*$/i); return m?.[1].trim() || '' }
  const dire = r => { if (r.gps) { const [t, bon] = situer(r.gps, voie(entree.value)); afficher(bon ? 'bon' : 'moyen', (bon ? 'Sur la carte : ' : '') + t, r.gps) } else afficher('non', 'Ne sera pas sur la carte. ' + (CONSEILS.find(([x]) => x.test(r.raison || ''))?.[1] || CONSEILS[2][1])) }
  const verifier = async () => {
    clearTimeout(minuterie); const t = entree.value.trim(), moi = ++tour; if (!t) { dernier = t; return afficher('', '') } if (t === dernier) return
    const connu = t === texte?.trim() && gps ? gps : ctx.lieuxConnus().get(t); if (connu) { dernier = t; return dire({ gps: connu }) }
    if (!ctx.situerLieu) return afficher('', 'La position sera cherchée quand la modification sera reçue.')
    afficher('cours', 'Recherche sur la carte…'); try { const r = await ctx.situerLieu(t); if (moi === tour) { dernier = t; dire(r) } } catch { if (moi === tour) afficher('', 'Vérification impossible pour l’instant. La position sera cherchée après l’enregistrement.') }
  }
  const chercher = async t => {
    const q = norm(t); if (q.length < 2) return []; const connus = rue ? [] : [...ctx.lieuxConnus()].filter(([l]) => norm(l).startsWith(q)).sort((a, b) => a[0].length - b[0].length).slice(0, 4).map(([l, g]) => ({ titre: l, detail: 'déjà dans les fiches', valeur: l }))
    if (!ctx.chercherLieu) return connus; const r = await ctx.chercherLieu(t, rue); if (r.aide && t.trim() === entree.value.trim()) { clearTimeout(minuterie); tour++; afficher('moyen', r.aide) }
    return [...connus, ...r.propositions.filter(x => !connus.some(c => c.valeur === x.valeur)).map(x => ({ titre: x.valeur, detail: x.detail, valeur: x.valeur }))].slice(0, 9)
  }
  const boite = combo(entree, chercher, x => { entree.value = x.valeur; bouge(entree); verifier() }, 160)
  entree.addEventListener('input', () => { dernier = null; tour++; afficher('', ''); clearTimeout(minuterie); minuterie = setTimeout(verifier, 1200) }); entree.addEventListener('blur', verifier); if (texte) verifier()
  return { el: h('div', {}, boite, etat), entree, lire: () => entree.value.trim() }
}

// ---------- étiquettes (métiers) : Entrée ajoute, une croix retire
export function etiquettes(valeurs = [], connues = [], placeholder) {
  let L = [...valeurs]; const z = h('div.etiquettes', {}), entree = saisie('', { placeholder })
  const dessiner = () => z.replaceChildren(...L.map((v, i) => h('span', {}, v, h('button', { type: 'button', 'aria-label': `Retirer « ${v} »`, onclick: () => { L.splice(i, 1); dessiner(); bouge(entree); entree.focus() } }, '×'))))
  const ajouter = v => { v = v.trim(); if (v && !L.includes(v)) L.push(v); entree.value = ''; dessiner(); bouge(entree) }
  const boite = combo(entree, t => { const q = norm(t); return q.length < 2 ? [] : connues.filter(c => norm(c).includes(q) && !L.includes(c)).slice(0, 6).map(c => ({ titre: c, valeur: c })) }, x => ajouter(x.valeur))
  entree.addEventListener('keydown', e => { if (e.defaultPrevented) return; if (e.key === 'Enter' && entree.value.trim()) { e.preventDefault(); ajouter(entree.value) } else if (e.key === 'Backspace' && !entree.value && L.length) { entree.value = L.pop(); e.preventDefault(); dessiner(); bouge(entree) } })
  dessiner(); return { el: h('div', {}, z, boite), entree, lire: () => entree.value.trim() ? [...L, entree.value.trim()] : [...L] }
}

// ---------- choix d'une fiche : chercher, ou créer sans quitter le formulaire. lire(pris) => null ou { id, op }
export function champPersonne(ctx, titre, { exclus = [], nom = '', nouvelle, retirer } = {}) {
  const D = ctx.D, tous = Object.values(D.personnes).filter(p => !exclus.includes(p.id)), z = h('div.choix-fiche', {}); let choisie = null, neuve = null
  const chercher = t => {
    const q = norm(t).split(' ').filter(Boolean); if (!q.length) return []; const L = tous.filter(p => { const n = norm(`${p.prenom} ${(p.prenoms || []).join(' ')} ${p.nom} ${annees(p)}`); return q.every(m => n.includes(m)) })
    return [...L.sort((a, b) => a.prenom.length - b.prenom.length).slice(0, 8).map(p => ({ p, titre: nomComplet(p), detail: annees(p) || 'dates inconnues', image: ctx.portrait(p) })), { neuf: t, titre: `Créer une fiche pour « ${t.trim()} »`, detail: 'si la personne n’est pas dans la liste' }]
  }
  const vider = () => { choisie = neuve = null; const e = saisie('', { placeholder: 'Prénom, nom ou année', 'aria-label': titre }); z.replaceChildren(h('strong', {}, titre), combo(e, chercher, prendre), oter()); return e }
  const oter = () => retirer ? h('button.discret', { type: 'button', onclick: () => { retirer(); bouge(document.querySelector('dialog[open] form') || document.body) } }, 'Retirer') : null
  const prendre = x => {
    if (x.p) { choisie = x.p; z.replaceChildren(h('strong', {}, titre), h('div.fiche-choisie', {}, ctx.portrait(x.p), h('div', {}, nomComplet(x.p), h('small', {}, annees(x.p)))), h('button.discret', { type: 'button', onclick: () => vider().focus() }, 'Changer'), oter()) } else {
      const mots = x.neuf.replace(/\d{4}/g, '').trim().split(/\s+/), pr = saisie(mots[0] || '', {}), no = saisie(mots.slice(1).join(' ') || nom, {}), dn = champDate(null); neuve = { pr, no, dn }
      z.replaceChildren(h('strong', {}, `${titre} : nouvelle fiche`), h('div.cote', {}, champ('Prénom', pr), champ('Nom de naissance', no), champ('Né(e) le', dn)), h('button.discret', { type: 'button', onclick: () => vider().focus() }, 'Chercher plutôt une fiche existante'), oter()); (no.value ? dn.entree : no).focus()
    }
    bouge(z)
  }
  vider(); return { el: z, focus: () => z.querySelector('input')?.focus(), lire: pris => {
    if (choisie) return { id: choisie.id }; if (!neuve) { const t = z.querySelector('input').value.trim(); if (t) throw new Error(`« ${t} » : choisissez une fiche dans la liste, ou créez-la.`); return null }
    const p = neuve.pr.value.trim(), n = neuve.no.value.trim(); if (!p || !n) throw new Error(`${titre} : le prénom et le nom sont nécessaires.`); return nouvelle(p, n, neuve.dn.lire(), pris)
  } }
}

// ---------- photos : vignettes, dépôt, portrait. lire() => [{ fichier, legende } ou { source: File, legende }]
export function champPhotos(ctx, photos = [], portrait = true) {
  let L = photos.map(f => ({ f, legende: f.legende || '' })); const z = h('div.vignettes', {}), adresses = [], err = h('p.erreur', { role: 'alert' })
  const depot = h('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': 'Ajouter des photos', onchange: () => { ajouter(depot.files); depot.value = '' } }), zone = h('label.depot', {}, depot, h('strong', {}, 'Ajouter des photos'), h('span', {}, 'Cliquez, ou déposez-les ici'))
  const ajouter = F => { const I = [...F].filter(f => f.type.startsWith('image/')); err.textContent = I.length < F.length ? 'Seules les images peuvent être ajoutées.' : ''; for (const f of I) { const u = URL.createObjectURL(f); adresses.push(u); L.push({ source: f, u, legende: '' }) } dessiner(); bouge(z) }
  const dessiner = () => z.replaceChildren(...L.map((x, i) => {
    const leg = saisie(x.legende, { placeholder: 'Légende', 'aria-label': `Légende de la photo ${i + 1}`, oninput: () => { x.legende = leg.value } }), agir = f => () => { f(); dessiner(); bouge(z) }
    return h('figure', {}, h('div.apercu', {}, x.f ? ctx.image(x.f.fichier, x.legende || `Photo ${i + 1}`) : h('img', { src: x.u, alt: `Nouvelle photo ${i + 1}` }), portrait && i === 0 && h('span.badge', {}, 'Portrait'), x.source && h('span.badge.neuf', {}, 'Nouvelle')), leg, h('div', {}, portrait && i > 0 && h('button.discret', { type: 'button', onclick: agir(() => { L = [x, ...L.filter(y => y !== x)] }) }, 'En portrait'), h('button.discret', { type: 'button', onclick: agir(() => { L = L.filter(y => y !== x) }) }, 'Retirer')))
  }), zone)
  for (const t of ['dragenter', 'dragover', 'dragleave', 'drop']) z.addEventListener(t, e => { e.preventDefault(); zone.classList.toggle('survol', t.startsWith('drage') || t === 'dragover'); if (t === 'drop') ajouter(e.dataTransfer.files) })
  dessiner(); return { el: h('div', {}, z, err), lire: () => L, fermer: () => adresses.forEach(u => URL.revokeObjectURL(u)) }
}
