// Page « À préciser » : les points où l'on manque de preuves, et la façon d'y répondre.
import { h, norm, nomComplet, annee, dateCourte } from './outils.js'
import { controler, personnesDe } from './incoherences.js'
const maj = t => t[0].toUpperCase() + t.slice(1), enClair = t => t.replace(/\b(\d{4}-\d\d(?:-\d\d)?)\b/g, d => dateCourte(d))
const origine = s => s === 'fiche' ? 'la fiche' : s === 'fiche d’origine' ? 'la fiche d’origine' : s.startsWith('fiches ') ? 'les ' + s : s.replace(/^graphe (?:.*\/)?/, 'l’arbre ').replace(/^répertoire (?:.*\/)?/, 'le répertoire ').replace(/\.(jpe?g|gif|html?|png)$/i, '')
// « naissance : 1970-02-28 (fiche), 1970-02-23 (graphe x/y.gif) » => « Naissance : 28/02/1970 d'après la fiche, 23/02/1970 d'après l'arbre y »
export function clair(t) {
  const d = t.match(/^Lecture ou information douteuse \((.+?)\) : (.+)$/s); if (d) return `${maj(enClair(d[2]))} (d’après ${origine(d[1])})`
  const c = t.match(/^(.+?) : (\S+) (?:\((.+?)\)|dans la fiche), (\S+) (?:\((.+)\)|dans (.+))$/); if (!c) return maj(enClair(t))
  return `${maj(c[1])} : ${enClair(c[2])} d’après ${origine(c[3] || 'fiche')}, ${enClair(c[4])} d’après ${origine(c[5] || (/^(la|le) /.test(c[6]) ? c[6] : 'graphe ' + c[6]))}`
}
// ---------- désaccords : les textes d'une fiche qui opposent deux dates, réunis par naissance, décès ou mariage
const CONTRE = /^(naissance|décès|mariage avec (.+?))(?:, date)? : (\S+) (?:\((.+?)\)|dans la fiche), (\S+) (?:\((.+)\)|dans (.+))$/
const memo = new WeakMap()
// { cle, personnes, titre, versions: Map(date => Set(source)), textes: Map(fiche => textes) } ; cle : « id naissance », « id décès » ou l'identifiant de l'union
export function desaccords(D) {
  if (memo.has(D)) return memo.get(D); const G = new Map(), unions = new Map(); for (const u of D.graphe.unions) for (const c of u.conjoints) unions.set(c, [...(unions.get(c) || []), u])
  for (const p of Object.values(D.personnes)) for (const t of p.aVerifier || []) {
    const m = t.match(CONTRE); if (!m) continue; let cle = `${p.id} ${m[1]}`, personnes = [p.id], titre = maj(m[1])
    if (m[2]) { // le doute vaut pour les deux conjoints
      const U = (unions.get(p.id) || []).filter(u => u.conjoints.length === 2), autre = u => D.personnes[u.conjoints.find(i => i !== p.id)], V = U.filter(u => norm(`${autre(u).prenom} ${autre(u).nom}`) === norm(m[2])), u = V.length === 1 ? V[0] : U.length === 1 ? U[0] : null
      if (u) { cle = u.id; personnes = u.conjoints; titre = 'Mariage' }
    }
    const g = G.get(cle) || G.set(cle, { cle, personnes, titre, versions: new Map(), textes: new Map() }).get(cle), noter = (v, s) => (g.versions.get(v) || g.versions.set(v, new Set()).get(v)).add(s)
    noter(m[3], m[4] || 'fiche'); noter(m[5], m[6] || (/^(la|le) /.test(m[7]) ? m[7] : 'graphe ' + m[7])); g.textes.set(p.id, [...(g.textes.get(p.id) || []), t])
  }
  memo.set(D, [...G.values()]); return memo.get(D)
}
// Ce qui est contesté sur une fiche : « naissance », « décès », ou l'identifiant d'une union
export const contestees = (D, id) => new Set(desaccords(D).filter(g => g.personnes.includes(id)).map(g => g.cle.startsWith(id + ' ') ? g.cle.slice(id.length + 1) : g.cle))
// Année d'une source (site.json, « sources »). Pour une fiche, celle de la base d'où elle vient.
const anneeSource = (D, s, p) => { const S = D.site?.sources || {}; if (!s.startsWith('fiche') || s.startsWith('fiches ')) return S[s.replace(/^(graphe|répertoire) /, '').replace(/.*\//, '').replace(/\.(jpe?g|gif|html?|png)$/i, '')]; return S[p.sources?.map(x => x.split('/')[0]).find(x => S[x])] }
export function resumer(D, g) {
  const p = D.personnes[[...g.textes.keys()][0]]
  return `${g.titre} : ` + [...g.versions].map(([v, S]) => {
    const L = [...S].map(s => ({ nom: origine(s), an: anneeSource(D, s, p) })), ans = L.map(x => x.an).filter(Boolean).sort()
    return `${enClair(v)} d’après ` + (L.length < 3 ? L.map(x => x.nom + (x.an ? ` (${x.an})` : '')).join(' et ') : `${L.length} sources${ans.length ? `, la plus récente de ${ans.at(-1)}` : ''} (${L.map(x => x.nom).join(', ')})`)
  }).join(' ; ')
}
const GENRES = [
  ['question', 'Questions prioritaires', 'Relevées en comparant les anciens arbres un par un.'],
  ['date', 'Dates et âges impossibles', 'Une date est fausse, ou quelqu’un est rattaché à la mauvaise génération.'],
  ['doublon', 'Une ou deux personnes ?', 'Deux fiches qui décrivent peut-être la même personne.'],
  ['source', 'Sources qui se contredisent', 'La fiche garde une version ; un arbre ou un répertoire en donne une autre.'],
  ['lecture', 'Lectures incertaines', 'Écriture difficile à lire ou doute noté sur un arbre.'],
  ['ile', 'Quel lien avec la famille ?', 'Aucune parenté connue avec le reste de l’arbre.']
]
// { genre, texte, prefixe, personnes, regler } ; prefixe : les noms en tête du texte, inutiles sur leur propre fiche ; regler : l'opération, ou la liste d'opérations, qui retire le point, quand il ne disparaît pas de lui-même une fois la fiche corrigée
const lus = new WeakMap()
export function points(D) {
  if (lus.has(D)) return lus.get(D); const C = controler(D), L = [], poser = (genre, texte, personnes = personnesDe(texte), regler, prefixe = '') => L.push({ genre, texte: prefixe + texte, prefixe, personnes: personnes.filter(i => D.personnes[i]), regler })
  for (const q of D.questions || []) poser('question', q.texte, q.personnes, () => ({ type: 'question-supprimer', id: q.id, avant: q }))
  for (const t of [...C.dates, ...C.ages, ...C.unions, ...C.fratries]) poser('date', t)
  for (const [, , t] of C.doublons) poser('doublon', t)
  const retirer = (id, textes) => { const { aVerifier, ...x } = D.personnes[id], reste = aVerifier.filter(y => !textes.includes(y)); return { type: 'personne', avant: D.personnes[id], valeur: reste.length ? { ...x, aVerifier: reste } : x } }
  const G = desaccords(D), reunis = new Set(G.flatMap(g => [...g.textes].flatMap(([i, T]) => T.map(t => i + ' ' + t))))
  for (const g of G) poser('source', resumer(D, g), g.personnes, () => { const O = [...g.textes].map(([i, T]) => retirer(i, T)); return O.length > 1 ? O : O[0] }, g.personnes.map(i => `[[${i}]]`).join(' et ') + ' : ')
  for (const p of Object.values(D.personnes)) for (const t of p.aVerifier || []) if (!reunis.has(p.id + ' ' + t)) poser(t.startsWith('Lecture ou') ? 'lecture' : 'source', clair(t), [p.id], () => retirer(p.id, [t]), `[[${p.id}]] : `)
  for (const t of C.iles) poser('ile', t)
  // les plus récents d'abord : ce sont ceux dont quelqu'un se souvient
  const an = x => Math.max(0, ...x.personnes.map(i => +(annee(D.personnes[i].naissance) || 0))); L.forEach(x => { x.an = an(x) }); lus.set(D, L); return L
}
const envoyer = async x => { const r = await fetch('/api/suggestions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }); if (!r.ok) throw new Error((await r.json()).erreur) }
const sansMarques = (D, t) => t.replace(/\[\[([a-z0-9-]+)\]\]/g, (_, i) => D.personnes[i] ? nomComplet(D.personnes[i]) : i)

// La réponse devient une note sur la fiche : directement pour un éditeur, sinon après validation
function repondre({ ctx, moi, edite, rafraichir }, x) {
  const D = ctx.D, perso = moi && moi.id !== 'famille', err = h('p.erreur', { role: 'alert' }), b = h('button.principal', { type: 'submit' }, edite ? 'Ajouter à la fiche' : 'Envoyer')
  const nom = h('input', { type: 'text', required: true, maxLength: 100, autocomplete: 'name', value: perso ? moi.nom : localStorage.getItem('signature') || '', disabled: !!perso }), mot = h('textarea', { rows: 5, required: true, maxLength: 1900, placeholder: 'Ce que vous savez, et d’où vous le tenez : acte, faire-part, souvenir…' })
  const qui = h('select', {}, x.personnes.map(i => h('option', { value: i }, nomComplet(D.personnes[i]))))
  const d = h('dialog.formulaire', { 'aria-label': 'Apporter une précision', onclose: () => d.remove() }, h('form', { onsubmit: async e => {
    e.preventDefault(); b.disabled = true; err.textContent = ''
    try {
      const p = D.personnes[qui.value], note = `Précision de ${nom.value.trim()}, le ${new Date().toLocaleDateString('fr-FR')} : ${mot.value.trim()}`, op = { type: 'personne', avant: p, valeur: { ...p, notes: [...(p.notes || []), note] } }
      if (!perso) localStorage.setItem('signature', nom.value.trim())
      if (moi && !edite) { await envoyer({ auteur: nom.value.trim(), message: 'Réponse à : ' + sansMarques(D, x.texte).slice(0, 1900), operations: [op] }); d.close(); await rafraichir() } else { d.close(); await ctx.modifier([op]) }
    } catch (z) { if (!d.isConnected) return alert(z.message); err.textContent = z.message; b.disabled = false }
  } }, h('h2', {}, 'Apporter une précision'), h('blockquote', {}, sansMarques(D, x.texte)), x.personnes.length > 1 && h('label.champ', {}, h('span', {}, 'Sur la fiche de'), qui), h('label.champ', {}, h('span', {}, 'Votre précision'), mot), h('label.champ', {}, h('span', {}, 'Votre prénom et nom'), nom),
    h('p.note', {}, edite ? 'Elle sera ajoutée aux notes de la fiche.' : 'Elle sera ajoutée aux notes de la fiche une fois validée.'), err, h('div.actions', {}, b, h('button', { type: 'button', onclick: () => d.close() }, 'Annuler'))))
  document.body.append(d); d.showModal(); (nom.value ? mot : nom).focus()
}
function ligne(o, x, ici) {
  const D = o.ctx.D, morceaux = x.texte.split(/(\[\[[a-z0-9-]+\]\])/).map(m => { const i = m.match(/^\[\[(.+)\]\]$/)?.[1]; return i ? D.personnes[i] ? o.lienP(i, true) : i : m }), cites = personnesDe(x.texte), autres = x.personnes.filter(i => !cites.includes(i) && i !== ici)
  const regler = async e => { if (!confirm('Marquer ce point comme réglé ? Il disparaîtra de la liste. Corrigez d’abord la fiche si besoin.')) return; e.target.disabled = true; try { await o.ctx.modifier([x.regler()].flat()) } catch (z) { alert(z.message); e.target.disabled = false } }
  return h('li', {}, h('p', {}, morceaux), autres.length ? h('p.note', {}, autres.length > 1 ? 'Fiches : ' : 'Fiche : ', autres.map((i, k) => [k ? ', ' : '', o.lienP(i, true)])) : null,
    h('div.actions', {}, x.personnes.length ? h('button.discret', { onclick: () => repondre(o, x) }, 'J’ai une précision') : D.site.contact && h('a', { href: `mailto:${D.site.contact}?subject=${encodeURIComponent('Précision : ' + x.texte.slice(0, 80))}` }, 'Écrire au responsable du site'), o.edite && x.regler ? h('button.discret', { onclick: regler }, 'Réglé') : null))
}
// encadré d'une fiche : ses points « à vérifier », puis les contrôles, calculés juste après l'affichage
export function encart(o, id) {
  const zone = h('div', {}), dessiner = () => { const L = points(o.ctx.D).filter(x => x.personnes.includes(id) && x.genre !== 'ile'); zone.replaceChildren(...(L.length ? [h('details.verifier.points', {}, h('summary', {}, L.length > 1 ? `${L.length} points à préciser` : 'Un point à préciser'), h('ul.precisions', {}, L.map(x => ligne(o, { ...x, texte: x.prefixe ? x.texte.slice(x.prefixe.length) : x.texte.replace(`[[${id}]] : `, '') }, id))))] : [])) }
  lus.has(o.ctx.D) ? dessiner() : setTimeout(dessiner); return zone
}
const etat = { q: '', famille: '' }, PAS = 25
export function pagePrecisions(o) {
  const D = o.ctx.D, L = points(D), zone = h('div', {}), compte = h('p.compte', { role: 'status' }), F = [...new Set(Object.keys(D.site.familles || {}))]
  const texte = new Map(L.map(x => [x, norm(sansMarques(D, x.texte) + ' ' + x.personnes.map(i => nomComplet(D.personnes[i])).join(' '))])), famille = new Map(L.map(x => [x, new Set(x.personnes.map(i => o.familleDe(i)?.nom))]))
  const maj = () => {
    const m = norm(etat.q).split(' ').filter(Boolean), V = L.filter(x => m.every(k => texte.get(x).includes(k)) && (!etat.famille || famille.get(x).has(etat.famille))); compte.textContent = `${V.length} point${V.length > 1 ? 's' : ''} à préciser`
    zone.replaceChildren(...GENRES.flatMap(([g, titre, aide]) => {
      const G = V.filter(x => x.genre === g); if (g !== 'question') G.sort((a, b) => b.an - a.an); if (!G.length) return []
      const ul = h('ul.precisions', {}), poser = de => { ul.append(...G.slice(de, de + PAS).map(x => ligne(o, x))); suite.hidden = G.length <= de + PAS; suite.onclick = () => poser(de + PAS); suite.textContent = `Afficher la suite (${G.length - de - PAS})` }, suite = h('button', {}); poser(0)
      return [h('section', {}, h('h2', {}, `${titre} (${G.length})`), h('p.note', {}, aide), ul, suite)]
    }), ...(V.length ? [] : [h('p', {}, 'Aucun point ne correspond.')]))
  }
  const q = h('input', { type: 'search', value: etat.q, placeholder: 'Un nom, un lieu…', 'aria-label': 'Chercher un point à préciser', oninput: () => { etat.q = q.value; maj() } }), f = h('select', { 'aria-label': 'Famille', onchange: () => { etat.famille = f.value; maj() } }, h('option', { value: '' }, 'Toutes les familles'), F.map(n => h('option', { value: n, selected: n === etat.famille }, n))); maj()
  return h('main.page-precisions', {}, h('h1', {}, 'À préciser'), h('p.chapeau', {}, 'Ici, les sources se contredisent ou une preuve manque. Un acte, un faire-part, un souvenir : tout ce que vous savez nous aide.'), h('div.filtres', {}, q, f), compte, zone)
}
