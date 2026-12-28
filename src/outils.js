export function h(tag, attrs, ...enfants) {
  const [t, ...cl] = tag.split('.'); const e = document.createElement(t); if (cl.length) e.className = cl.join(' ')
  for (const [k, v] of Object.entries(attrs || {})) { if (v === undefined || v === null || v === false) continue; k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' && k !== 'form' ? e[k] = v : e.setAttribute(k, v) }
  e.append(...enfants.flat(9).filter(x => x !== null && x !== undefined && x !== false)); return e
}
export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9@+]+/g, ' ').trim()
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export function dateLongue(d) { if (!d) return ''; const [a, m, j] = d.split('-'); return [j && (+j === 1 ? '1er' : +j), m && MOIS[m - 1], a].filter(Boolean).join(' ') }
export const dateCourte = d => d ? d.split('-').reverse().join('/') : ''
// « 28/09/1908 », « 28.9.1908 », « 28 septembre 1908 », « sept. 1908 », « 1908 »
export function lireDate(s) {
  s = s.trim(); if (!s) return ''; const non = m => { throw new Error(`Date « ${s} » : ${m}`) }, mois = t => { const n = t.normalize('NFD').replace(/\p{M}|\./gu, '').toLowerCase(), L = MOIS.map(m => m.normalize('NFD').replace(/\p{M}/gu, '')).map((m, i) => m === n || (n.length > 2 && m.startsWith(n)) ? i + 1 : 0).filter(Boolean); return L.length === 1 ? L[0] : 0 }
  let m = s.match(/^(?:(?:(\d{1,2})[/. -])?(\d{1,2})[/. -])?(\d{4})$/), j = m?.[1], k = m?.[2], a = m?.[3]
  if (!m && (m = s.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/))) [, a, k, j] = m; if (!m && (m = s.match(/^(\d{2})(\d{2})(\d{4})$/))) [, j, k, a] = m
  if (!m && (m = s.match(/^(?:(?:le\s+)?(\d{1,2})(?:er)?\s+)?(\p{L}+\.?)\s+(\d{4})$/iu))) { [, j, k, a] = m; k = mois(k) || non('mois non reconnu') }
  if (!m) non('écrire 28/09/1908, septembre 1908 ou 1908'); if (k !== undefined && (+k < 1 || +k > 12)) non('ce mois n’existe pas')
  if (j !== undefined && (+j < 1 || +j > new Date(Date.UTC(2000 + a % 400, +k, 0)).getUTCDate())) non('ce jour n’existe pas'); return [a, k, j].filter(x => x !== undefined).map(x => String(x).padStart(2, '0')).join('-')
}
export const annee = x => x?.date?.slice(0, 4)
export const nomComplet = p => (p.prenom === '?' ? 'Prénom inconnu' : p.prenom) + ' ' + p.nom
export const annees = p => { const n = annee(p.naissance), d = annee(p.deces); return n || p.deces ? `${n || '?'}${p.deces ? ` – ${d || '?'}` : ''}` : '' }
export const age = (n, f) => { if (!n || n.length < 10) return null; const a = n.split('-').map(Number), b = (f && f.length === 10 ? f.split('-').map(Number) : f ? null : (d => [d.getFullYear(), d.getMonth() + 1, d.getDate()])(new Date())); return b && b[0] - a[0] - (b[1] < a[1] || (b[1] === a[1] && b[2] < a[2]) ? 1 : 0) }
// Sans date de décès mais né il y a plus de 105 ans : considéré comme décédé
export const vivant = p => !p.deces && !(annee(p.naissance) && new Date().getFullYear() - annee(p.naissance) > 105)
