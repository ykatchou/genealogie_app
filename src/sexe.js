// Pictogrammes homme / femme, dessinés dans une boîte de 10 × 16
import { norm } from './outils.js'
const TETE = 'M5 0a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 1 1 0-4.4Z'
export const PICTOS = {
  M: { nom: 'Homme', couleur: '#2b4c9b', trace: TETE + 'M2 5.1H8A1.4 1.4 0 0 1 9.4 6.5V11H7.7V16H5.4V11.6H4.6V16H2.3V11H.6V6.5A1.4 1.4 0 0 1 2 5.1Z' },
  F: { nom: 'Femme', couleur: '#b8336a', trace: TETE + 'M3.5 5.1H6.5L9.8 12.2H7.4V16H5.5V12.2H4.5V16H2.6V12.2H.2Z' }
}
// Sexe écrit sur la fiche. À défaut, déduit du premier prénom, si au moins deux fiches renseignées le portent et qu'elles
// concordent à 90 %. La déduction ne sert qu'à l'affichage (pictogramme pâle) : rien n'est écrit dans les fiches.
const usages = new WeakMap(), premier = p => norm(p.prenom).split(' ')[0]
export function sexeDe(p, personnes) {
  if (PICTOS[p.sexe]) return { sexe: p.sexe, sur: true }
  let U = usages.get(personnes)
  if (!U) { U = new Map(); for (const x of Object.values(personnes)) if (PICTOS[x.sexe] && premier(x)) { const k = premier(x), c = U.get(k) || { M: 0, F: 0 }; c[x.sexe]++; U.set(k, c) } usages.set(personnes, U) }
  const c = U.get(premier(p)); if (!c || c.M + c.F < 2) return null
  const sexe = c.M > c.F ? 'M' : 'F'; return c[sexe] / (c.M + c.F) >= .9 ? { sexe, sur: false } : null
}
export const PALE = .45
export const libelleSexe = x => x ? PICTOS[x.sexe].nom + (x.sur ? '' : ' (d’après le prénom)') : ''
const NS = 'http://www.w3.org/2000/svg'
export function logoSexe(p, personnes) {
  const x = sexeDe(p, personnes); if (!x) return null
  const s = document.createElementNS(NS, 'svg'), t = document.createElementNS(NS, 'title'), c = document.createElementNS(NS, 'path')
  for (const [k, v] of Object.entries({ viewBox: '0 0 10 16', class: 'sexe', role: 'img', 'aria-label': libelleSexe(x) })) s.setAttribute(k, v)
  t.textContent = libelleSexe(x); c.setAttribute('d', PICTOS[x.sexe].trace); c.setAttribute('fill', PICTOS[x.sexe].couleur); if (!x.sur) c.setAttribute('opacity', PALE)
  s.append(t, c); return s
}
