// GEDCOM 5.5.1 (.ged) : le format que lisent Geneanet, Heredis, Gramps, Ancestry… Sans adresses, téléphones ni courriels.
import { FAITS } from './gedcomx.js'
const MOIS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], ETIQUETTES = { naissance: 'BIRT', bapteme: 'CHR', deces: 'DEAT', sepulture: 'BURI' }
const jour = d => { const [a, m, j] = d.split('-'); return [j && +j, m && MOIS[m - 1], a].filter(Boolean).join(' ') }
export function gedcom(d) {
  const L = [], C = Object.values(d.personnes), n = new Map(C.map((p, i) => [p.id, `@I${i + 1}@`])), F = d.graphe.unions, f = new Map(F.map((u, i) => [u, `@F${i + 1}@`])), parents = new Map(), couples = new Map()
  // une ligne GEDCOM fait 255 caractères au plus : la suite va dans CONC, un retour à la ligne dans CONT
  const ligne = (k, t, v = '') => String(v).split(/\r?\n/).forEach((x, i) => { x = x.replaceAll('@', '@@'); const P = x.match(/.{1,180}/gu) || ['']; P.forEach((y, j) => L.push(`${i || j ? k + 1 : k} ${j ? 'CONC' : i ? 'CONT' : t}${y && ' ' + y}`)) }), lien = (k, t, v) => L.push(`${k} ${t} ${v}`)
  const nomDe = i => `${d.personnes[i].prenom} ${d.personnes[i].nom}`
  const fait = (t, x) => {
    ligne(1, t, x.date || x.lieu || x.precision ? '' : 'Y'); if (x.date) ligne(2, 'DATE', (x.precision === 'vers' ? 'ABT ' : '') + jour(x.date)); else if (x.precision) ligne(2, 'DATE', `(${x.precision})`)
    if (x.lieu) ligne(2, 'PLAC', x.lieu); if (x.gps) { ligne(3, 'MAP'); ligne(4, 'LATI', (x.gps.lat < 0 ? 'S' : 'N') + Math.abs(x.gps.lat)); ligne(4, 'LONG', (x.gps.lon < 0 ? 'W' : 'E') + Math.abs(x.gps.lon)) }
    for (const g of x.participants || []) ligne(2, 'NOTE', `${g.role[0].toUpperCase()}${g.role.slice(1)} : ${nomDe(g.personne)}`)
  }
  for (const u of F) { for (const i of u.enfants) (parents.get(i) || parents.set(i, []).get(i)).push(u); for (const i of u.conjoints) (couples.get(i) || couples.set(i, []).get(i)).push(u) }
  L.push('0 HEAD', '1 SOUR SITE_GENEALOGIE', '1 SUBM @S1@', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8', '0 @S1@ SUBM', '1 NAME Famille')
  for (const p of C) {
    L.push(`0 ${n.get(p.id)} INDI`); const nom = p.nom.replaceAll('/', ' '), prenoms = (p.prenoms?.length ? p.prenoms : [p.prenom]).join(' '); ligne(1, 'NAME', `${prenoms} /${nom}/`); ligne(2, 'GIVN', prenoms); ligne(2, 'SURN', nom); if (p.prenoms?.length > 1) ligne(2, 'NICK', p.prenom); if (p.sexe) ligne(1, 'SEX', p.sexe)
    for (const k of FAITS) if (p[k]) fait(ETIQUETTES[k], p[k]); for (const x of p.professions || []) ligne(1, 'OCCU', x); for (const x of p.diplomes || []) ligne(1, 'EDUC', x); for (const x of p.notes || []) ligne(1, 'NOTE', x)
    for (const u of parents.get(p.id) || []) lien(1, 'FAMC', f.get(u)); for (const u of couples.get(p.id) || []) lien(1, 'FAMS', f.get(u))
  }
  for (const u of F) {
    L.push(`0 ${f.get(u)} FAM`); const roles = u.conjoints.map(i => ({ M: 'HUSB', F: 'WIFE' })[d.personnes[i].sexe]); if (roles.length === 2 && (roles[0] === roles[1] || !roles[0] || !roles[1])) { if (!roles[0]) roles[0] = roles[1] === 'HUSB' ? 'WIFE' : 'HUSB'; roles[1] = roles[0] === 'HUSB' ? 'WIFE' : 'HUSB' }
    u.conjoints.forEach((i, k) => lien(1, roles[k] || 'HUSB', n.get(i))); for (const i of u.enfants) lien(1, 'CHIL', n.get(i)); if (u.mariage || u.statut === 'marié') fait('MARR', u.mariage || {}); if (u.divorce || u.statut === 'divorcé') fait('DIV', u.divorce || {}); for (const x of u.notes || []) ligne(1, 'NOTE', x)
  }
  L.push('0 TRLR'); return '\ufeff' + L.join('\r\n') + '\r\n'
}
