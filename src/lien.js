// « Quel est notre lien ? » : le chemin entre deux personnes, son nom, et son dessin
import { h, norm, annees, nomComplet } from './outils.js'
import { combo } from './champs.js'
import { sexeDe } from './sexe.js'

// ---------- qui touche qui
const INDEX = new WeakMap()
function indexer(d) {
  if (INDEX.has(d.graphe)) return INDEX.get(d.graphe); const I = { parents: new Map(), enfants: new Map(), conjoints: new Map() }, mettre = (M, a, b, u) => { const T = M.get(a) || M.set(a, new Map()).get(a); T.has(b) || T.set(b, u) }
  for (const u of d.graphe.unions) { for (const c of u.conjoints) { for (const e of u.enfants) { mettre(I.parents, e, c, u); mettre(I.enfants, c, e, u) } for (const x of u.conjoints) if (x !== c) mettre(I.conjoints, c, x, u) } }
  INDEX.set(d.graphe, I); return I
}
const cles = (M, i) => [...M.get(i)?.keys() || []]
// Un pas : M monte vers un parent, D descend vers un enfant, C passe au conjoint. Le chemin le plus court ; à égalité, celui qui compte le moins de mariages.
function court(I, a, b) {
  const vus = new Map([[a, { cout: 0 }]]); let rang = [a]
  while (rang.length && !vus.has(b)) {
    const N = new Map(); for (const x of rang) { const v = vus.get(x); for (const [pas, M] of [['M', I.parents], ['D', I.enfants], ['C', I.conjoints]]) for (const y of cles(M, x)) { if (vus.has(y)) continue; const cout = v.cout + (pas === 'C' || (pas === 'M' && v.pas === 'D') ? 1 : 0); if (!N.has(y) || cout < N.get(y).cout) N.set(y, { de: x, pas, cout }) } }
    for (const [i, v] of N) vus.set(i, v); rang = [...N.keys()]
  }
  if (!vus.has(b)) return null; const L = []; for (let i = b; i !== a; i = vus.get(i).de) L.unshift({ pas: vus.get(i).pas, id: i }); return L
}
// Le lien de sang le plus proche : on remonte des deux côtés jusqu'au premier ancêtre commun
function sang(I, a, b) {
  const monter = x => { const A = new Map([[x, { n: 0 }]]); let rang = [x]; for (let n = 1; rang.length; n++) { const S = []; for (const i of rang) for (const p of cles(I.parents, i)) if (!A.has(p)) { A.set(p, { n, par: i }); S.push(p) } rang = S } return A }, A = monter(a), B = monter(b)
  let c = null, min = Infinity; for (const [i, x] of A) if (B.has(i) && x.n + B.get(i).n < min) { min = x.n + B.get(i).n; c = i } if (!c) return null
  const L = []; for (let i = c; i !== a; i = A.get(i).par) L.unshift({ pas: 'M', id: i }); for (let i = c; i !== b;) { i = B.get(i).par; L.push({ pas: 'D', id: i }) } return L
}

// Frères et sœurs, et demi-frères et demi-sœurs avec leur parent commun ; sur : faux si un autre parent n'est pas connu, ils ont alors peut-être les deux en commun
export function fratrie(d, id) {
  const I = indexer(d), P = cles(I.parents, id), M = new Map(), entiers = new Set(d.graphe.unions.filter(u => u.enfants.includes(id)).flatMap(u => u.enfants)); entiers.delete(id)
  for (const par of P) for (const i of cles(I.enfants, par)) { if (i === id || entiers.has(i)) continue; const Q = cles(I.parents, i); if (P.filter(x => Q.includes(x)).length > 1) { entiers.add(i); M.delete(i) } else M.set(i, { id: i, par, sur: P.length > 1 && Q.length > 1 }) }
  const an = i => d.personnes[i].naissance?.date || '9999'; return { entiers: [...entiers], demis: [...M.values()].sort((a, b) => an(a.id).localeCompare(an(b.id))) }
}

// ---------- nommer
const eme = n => n === 1 ? '1ʳᵉ' : n + 'ᵉ', arr = n => 'arrière-'.repeat(n)
// Ce que X est pour Y quand on monte de m générations depuis X, puis qu'on descend de d jusqu'à Y : [masculin, féminin]
export function parente(m, d, demi) {
  if (!m) return d === 1 ? ['père', 'mère'] : d < 6 ? [arr(d - 2) + 'grand-père', arr(d - 2) + 'grand-mère'] : [`ancêtre à la ${eme(d)} génération`, `ancêtre à la ${eme(d)} génération`]
  if (!d) return m === 1 ? ['fils', 'fille'] : m < 6 ? [arr(m - 2) + 'petit-fils', arr(m - 2) + 'petite-fille'] : [`descendant à la ${eme(m)} génération`, `descendante à la ${eme(m)} génération`]
  if (m === 1 && d === 1) return demi ? ['demi-frère', 'demi-sœur'] : ['frère', 'sœur']
  if (m === 1) return d === 2 ? ['oncle', 'tante'] : [arr(d - 3) + 'grand-oncle', arr(d - 3) + 'grand-tante']
  if (d === 1) return m === 2 ? ['neveu', 'nièce'] : [arr(m - 3) + 'petit-neveu', arr(m - 3) + 'petite-nièce']
  if (m === d && m < 4) return m === 2 ? ['cousin germain', 'cousine germaine'] : ['cousin issu de germain', 'cousine issue de germain']
  return [`cousin au ${eme(m + d)} degré`, `cousine au ${eme(m + d)} degré`]
}
const epoux = u => ({ 'marié': ['mari', 'femme'], veuvage: ['mari', 'femme'], 'divorcé': ['ex-mari', 'ex-femme'], 'séparé': ['ex-conjoint', 'ex-conjointe'], 'pacsé': ['partenaire', 'partenaire'] })[u?.statut] || ['conjoint', 'conjointe']
const voyelle = t => /^[aeiouéèêàâîôœ]/i.test(t) || /^h(?!ug|ar|an)/i.test(t)
const avecSexe = ([m, f], s, det) => m === f && s !== 'F' ? det(m, 'M') : s === 'M' ? det(m, 'M') : s === 'F' ? det(f, 'F') : `${det(m, 'M')} ou ${det(f, 'F')}`
const le = (t, s) => voyelle(t) ? 'l’' + t : (s === 'F' ? 'la ' : 'le ') + t, son = (t, s) => (s === 'F' && !voyelle(t) ? 'sa ' : 'son ') + t
const du = t => t.replace(/^le /, 'du ').replace(/^(la |l’)/, 'de $1').replace(/ ou (la |l’)/, ' ou de $1'), de = t => (voyelle(t) ? 'd’' : 'de ') + t

// Le lien de a vers b : { pas, mot, phrase, detail, communs } ; null si rien ne les relie. Le chemin peut passer par des mariages ; sang donne alors le lien de sang, s'il existe aussi.
export function chercherLien(d, a, b) {
  const I = indexer(d), P = d.personnes; if (!P[a] || !P[b] || a === b) return null; const S = sang(I, a, b), C = court(I, a, b); if (!C) return null
  const sexe = i => sexeDe(P[i], P)?.sexe, pere = i => cles(I.parents, i)
  const decrire = pas => {
    // morceaux : une parenté (monter puis descendre), ou un mariage
    const G = []; let de0 = a; for (const x of pas) { const g = G.at(-1); if (x.pas === 'C') G.push({ c: I.conjoints.get(de0).get(x.id), de: de0, a: x.id }); else if (g && !g.c && !(x.pas === 'M' && g.d)) { g[x.pas === 'M' ? 'm' : 'd']++; g.a = x.id } else G.push({ m: +(x.pas === 'M'), d: +(x.pas === 'D'), de: de0, a: x.id }); de0 = x.id }
    const demi = g => { const [x, y] = [pere(g.de), pere(g.a)]; return x.length > 1 && y.length > 1 && x.filter(i => y.includes(i)).length === 1 }, paire = g => g.c ? epoux(g.c) : parente(g.m, g.d, g.m === 1 && g.d === 1 && demi(g)), M = G.map(g => avecSexe(paire(g), sexe(g.de), le))
    const est = (g, m, d) => g && !g.c && g.m === m && g.d === d, [x, y] = G, nomme = t => avecSexe(t, sexe(a), le); let mot = null
    if (G.length === 2) {
      if (x.c && est(y, 1, 0)) mot = nomme(['gendre', 'belle-fille']); else if ((est(x, 0, 1) && y.c) || (x.c && est(y, 0, 1))) mot = nomme(['beau-père', 'belle-mère']); else if (est(x, 1, 0) && y.c) mot = nomme(['beau-fils', 'belle-fille'])
      else if ((x.c && est(y, 1, 1)) || (est(x, 1, 1) && y.c)) mot = nomme(['beau-frère', 'belle-sœur']); else if (x.c && y.m && y.d > 1) mot = nomme(paire(y).map(t => t + ' par alliance'))
    }
    const fin = de(nomComplet(P[b])), suite = M.map((t, i) => i ? du(t) : t).join(' ') + ' ' + fin, noces = G.filter(g => g.c).length
    // à chaque sommet, l'autre parent commun aux deux enfants
    const etapes = pas.map((p, i) => { const s = pas[i + 1]; if (p.pas !== 'M' || s?.pas !== 'D') return p; const g = i ? pas[i - 1].id : a, autre = pere(g).find(q => q !== p.id && pere(s.id).includes(q)); return { ...p, avec: autre } })
    return { pas: etapes, mot, noces, phrase: G.length > 4 ? null : `${nomComplet(P[a])} est ${mot ? mot + ' ' + fin : suite}.`, detail: mot ? `C’est-à-dire ${suite}.` : null, degre: G.length === 1 && x.m > 1 && x.d > 1 ? [x.m, x.d] : null }
  }
  return S && S.length <= C.length ? decrire(S) : { ...decrire(C), ...(S && { sang: decrire(S) }) }
}
// « sa mère », « son fils »… : ce qu'est chaque étape pour la précédente
export function etape(d, avant, p) {
  const s = sexeDe(d.personnes[p.id], d.personnes)?.sexe, t = p.pas === 'M' ? ['père', 'mère'] : p.pas === 'D' ? ['fils', 'fille'] : epoux(indexer(d).conjoints.get(avant)?.get(p.id)); return avecSexe(t, s, son)
}
// Place de chaque personne : une ligne par génération, l'ancêtre commun entre ses deux branches
export function placer(a, pas) {
  const L = [{ id: a, x: 0, y: 0 }]; for (const p of pas) { const v = L.at(-1); let { x, y } = v; if (p.pas === 'C') x++; else if (p.pas === 'M') { y--; if (v.pas === 'D') x++ } else { y++; if (v.pas === 'M') { v.x += .5; x = v.x + .5 } } L.push({ ...p, x, y }) }
  const haut = Math.min(...L.map(p => p.y)); for (const p of L) p.y -= haut; return L
}

// ---------- page
const LARG = 216, HAUT = 104, CARTE = 190, H = 68, NS = 'http://www.w3.org/2000/svg'
function dessin(D, a, pas, lienP) {
  const L = placer(a, pas), X = p => p.x * LARG + CARTE / 2 + 2, Y = p => p.y * HAUT + 2, w = Math.max(...L.map(X)) + CARTE / 2 + 2, ht = Math.max(...L.map(Y)) + H + 2, svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', w); svg.setAttribute('height', ht); svg.setAttribute('aria-hidden', 'true')
  L.slice(1).forEach((p, i) => { const v = L[i], t = document.createElementNS(NS, 'path'), [h1, b] = p.y < v.y ? [p, v] : [v, p], mi = Y(b) - (HAUT - H) / 2; t.setAttribute('d', p.pas === 'C' ? `M${X(v)} ${Y(v) + H / 2 - 2}H${X(p)}M${X(v)} ${Y(v) + H / 2 + 2}H${X(p)}` : `M${X(h1)} ${Y(h1) + H}V${mi}H${X(b)}V${Y(b)}`); svg.append(t) })
  return h('div.dessin-lien', { tabIndex: 0, role: 'group', 'aria-label': 'Dessin du lien ; le chemin est écrit en dessous' }, h('div', { style: `width:${w}px;height:${ht}px` }, svg, L.map((p, i) => h('div.carte-lien' + (!i || i === L.length - 1 ? '.bout' : ''), { style: `left:${X(p) - CARTE / 2}px;top:${Y(p)}px;width:${CARTE}px;height:${H}px` }, lienP(p.id), h('small', {}, p.avec ? `et ${nomComplet(D.personnes[p.avec])}` : annees(D.personnes[p.id]))))))
}
export function pageLien(D, { lienP, portrait, aller }, a, b) {
  const P = D.personnes; a = P[a] ? a : ''; b = P[b] ? b : ''; const tous = Object.values(P), vers = (x, y) => aller(`#/lien/${x}${y ? '/' + y : ''}`)
  const chercher = t => { const q = norm(t).split(' ').filter(Boolean); return q.length ? tous.filter(p => { const n = norm(`${p.prenom} ${(p.prenoms || []).join(' ')} ${p.nom} ${annees(p)}`); return q.every(m => n.includes(m)) }).sort((x, y) => x.prenom.length - y.prenom.length).slice(0, 8).map(p => ({ p, titre: nomComplet(p), detail: annees(p) || 'dates inconnues', image: portrait(p) })) : [] }
  const choix = (titre, id, prendre) => {
    const z = h('div.choix-fiche', {}), vider = () => { const e = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Prénom, nom ou année', 'aria-label': titre }); z.replaceChildren(h('strong', {}, titre), combo(e, chercher, x => prendre(x.p.id))); return e }
    if (id) z.replaceChildren(h('strong', {}, titre), h('div.fiche-choisie', {}, portrait(P[id]), h('div', {}, lienP(id, true)), h('button.discret', { onclick: () => vider().focus() }, 'Changer'))); else vider(); return z
  }
  const un = choix('Première personne', a, i => vers(i, b)), deux = choix('Deuxième personne', b, i => vers(a, i)), r = a && b && a !== b ? chercherLien(D, a, b) : null
  if (!(a && b)) requestAnimationFrame(() => (a ? deux : un).querySelector('input')?.focus({ preventScroll: true }))
  const montrer = x => [dessin(D, a, x.pas, lienP), h('details', {}, h('summary', {}, 'Le chemin, pas à pas'), h('ol.chemin', {}, h('li', {}, lienP(a, true)), x.pas.map((p, i) => h('li', {}, etape(D, i ? x.pas[i - 1].id : a, p) + ', ', lienP(p.id, true), p.avec && [' (avec ', lienP(p.avec), ')']))))]
  const degre = x => x.degre && h('p.note', {}, `On remonte de ${x.degre[0]} générations, puis on redescend de ${x.degre[1]} : c’est le ${eme(x.degre[0] + x.degre[1])} degré, au sens du droit civil.`)
  const lointain = x => `${nomComplet(P[a])} et ${nomComplet(P[b])} sont reliés de loin : ${x.pas.length} étapes, dont ${x.noces} mariage${x.noces > 1 ? 's' : ''}.`
  return h('main.page-lien', {}, h('h1', {}, 'Quel est leur lien ?'), h('p.chapeau', {}, 'Choisissez deux personnes : le chemin le plus court entre elles, par le sang ou par les mariages.'),
    h('div.deux-choix', {}, un, h('button', { disabled: !a || !b, onclick: () => vers(b, a), title: 'Lire le lien dans l’autre sens' }, 'Inverser'), deux),
    a && b ? h('section', { role: 'status' }, a === b ? h('p', {}, 'C’est la même personne : choisissez-en une autre.') : !r ? h('p', {}, 'Aucun lien connu entre ces deux personnes. Il manque peut-être un parent ou un mariage dans les fiches.') : [h('h2.phrase-lien', {}, r.phrase || lointain(r)), r.detail && h('p', {}, r.detail), degre(r), montrer(r), r.sang && h('div', {}, h('h2', {}, 'Ils ont aussi un ancêtre commun'), h('p', {}, r.sang.phrase), degre(r.sang), montrer(r.sang))]) : null)
}
