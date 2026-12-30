// Modifications en attente de validation : envoi par la famille, page de relecture, rappel sur les fiches
import { h } from './outils.js'
import { rendu } from './journal.js'
const envoyer = async (u, x) => { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }), j = await r.json(); if (!r.ok) throw new Error(j.erreur); return j }
const quand = d => new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
const concerne = (x, id) => x.details.some(o => o.id === id || [o.avant, o.apres].some(v => [v?.conjoints, v?.enfants, v?.personnes].some(l => l?.includes(id))))

// demande qui propose (le mot de passe de la famille est commun) et un mot facultatif, puis envoie
export const proposer = (moi, operations) => new Promise((ok, non) => {
  const commun = moi.id === 'famille', nom = h('input', { type: 'text', required: true, maxLength: 100, autocomplete: 'name', value: commun ? localStorage.getItem('signature') || '' : moi.nom, disabled: !commun }), mot = h('textarea', { rows: 3, maxLength: 2000, placeholder: 'D’où vient l’information, par exemple' }), err = h('p.erreur', { role: 'alert' }), b = h('button.principal', { type: 'submit' }, 'Envoyer la suggestion'); let fait = false
  const d = h('dialog.formulaire', { 'aria-label': 'Envoyer la suggestion', onclose: () => { d.remove(); fait ? ok() : non(new Error('La suggestion n’a pas été envoyée.')) } }, h('form', { onsubmit: async e => { e.preventDefault(); b.disabled = true; err.textContent = ''; try { await envoyer('/api/suggestions', { auteur: nom.value, message: mot.value, operations }); if (commun) localStorage.setItem('signature', nom.value); fait = true; d.close() } catch (x) { err.textContent = x.message; b.disabled = false } } },
    h('h2', {}, 'Proposer cette modification'), h('p', {}, 'Elle apparaîtra comme « en attente de validation » jusqu’à ce qu’un éditeur l’accepte.'), h('label.champ', {}, h('span', {}, 'Votre prénom et nom'), nom), h('label.champ', {}, h('span', {}, 'Un mot pour l’éditeur (facultatif)'), mot), err, h('div.actions', {}, b, h('button', { type: 'button', onclick: () => d.close() }, 'Annuler'))))
  document.body.append(d); d.showModal(); (commun && !nom.value ? nom : mot).focus()
})
export const nombre = L => L.filter(x => x.etat === 'attente').length
const contenu = (D, x) => { const R = rendu(D, x.details); return [x.message && h('blockquote', {}, x.message), x.details.map(o => [R.operation(o), o.type === 'photo' && x.etat === 'attente' ? h('img.proposee', { src: `/attente/${x.id}/${o.id}`, alt: 'Photo proposée' }) : null])] }
// rappel en haut d'une fiche
export function rappel(D, L, id) {
  const V = L.filter(x => x.etat === 'attente' && concerne(x, id)); if (!V.length) return null
  return h('details.verifier', {}, h('summary', {}, h('strong', {}, V.length > 1 ? `${V.length} modifications en attente de validation` : 'Une modification en attente de validation')), V.map(x => h('div', {}, h('p.note', {}, `Proposée par ${x.auteur} le ${quand(x.date)}`), contenu(D, x))), h('p', {}, h('a', { href: '#/attente' }, 'Toutes les modifications en attente')))
}
let bilan = '' // ce que « Valider tout » ou « Refuser tout » n'a pas pu traiter, affiché une fois la page redessinée
export function pageAttente(D, L, peutValider, rafraichir) {
  const err = h('p.erreur', { role: 'alert' }, bilan), A = L.filter(x => x.etat === 'attente'), F = L.filter(x => x.etat !== 'attente')
  const decider = async (b, x, action, motif) => { b.disabled = true; err.textContent = ''; try { await envoyer('/api/decision', { id: x.id, action, motif }); await rafraichir() } catch (e) { err.textContent = e.message; err.scrollIntoView({ block: 'center' }); b.disabled = false } }
  // une par une, de la plus ancienne à la plus récente, et seulement celles affichées : une suggestion arrivée entre-temps n'a pas été relue
  const deciderTout = async (b, V, action, motif) => {
    const page = b.closest('main'), texte = b.textContent, rates = []; page.inert = true; err.textContent = ''
    for (const [i, x] of V.entries()) { b.textContent = `${texte} : ${i + 1} sur ${V.length}`; try { await envoyer('/api/decision', { id: x.id, action, motif }) } catch (e) { rates.push(`${x.auteur}, le ${quand(x.date)} : ${e.message}`) } }
    bilan = rates.length ? `Non traitées : ${rates.length} sur ${V.length}. ${rates.join(' ; ')}` : ''
    try { await rafraichir() } catch (e) { err.textContent = bilan || e.message; page.inert = false; b.textContent = texte }
  }
  const V = A.toReversed(), applicables = V.filter(x => !x.conflit), bloquees = V.length - applicables.length
  const tout = peutValider && V.length > 1 && h('div.actions', {},
    h('button.principal', { disabled: !applicables.length, onclick: e => { if (confirm(`Valider ${applicables.length > 1 ? `les ${applicables.length} modifications` : 'la seule modification applicable'} ?${bloquees ? ` ${bloquees} ne peu${bloquees > 1 ? 'vent' : 't'} plus être appliquée${bloquees > 1 ? 's' : ''} et rester${bloquees > 1 ? 'ont' : 'a'} en attente.` : ''}`)) deciderTout(e.target, applicables, 'accepter') } }, 'Valider tout'),
    h('button', { onclick: e => { const m = prompt(`Refuser les ${V.length} modifications ? La famille verra la raison indiquée ici.`, ''); if (m !== null) deciderTout(e.target, V, 'refuser', m) } }, 'Refuser tout'))
  bilan = ''
  return h('main', {}, h('h1', {}, 'Modifications en attente de validation'), h('p.chapeau', {}, peutValider ? 'Proposées par la famille. Une fois acceptées, elles sont appliquées et notées au journal.' : 'Proposées par la famille. Un éditeur les vérifie avant qu’elles soient appliquées. Pour en proposer une, ouvrez une fiche et modifiez-la.'), err, tout,
    A.length ? A.map(x => h('section.version', {}, h('p', {}, h('strong', {}, x.auteur), h('span.note', {}, `, le ${quand(x.date)}`)), contenu(D, x), x.conflit && h('p.erreur', {}, `Ne peut plus être appliquée telle quelle : ${x.conflit}`),
      peutValider && h('div.actions', {}, h('button.principal', { disabled: !!x.conflit, onclick: e => decider(e.target, x, 'accepter') }, 'Accepter'), h('button', { onclick: e => { const m = prompt('Pourquoi refuser ? La famille verra cette raison.', ''); if (m !== null) decider(e.target, x, 'refuser', m) } }, 'Refuser')))) : h('p', {}, 'Rien en attente.'),
    F.length ? [h('h2', {}, 'Déjà traitées'), F.map(x => h('details', {}, h('summary', {}, `${x.etat === 'acceptee' ? 'Acceptée' : 'Refusée'} : proposition de ${x.auteur} du ${quand(x.date)}`), h('p.note', {}, `Par ${x.decide_par}, le ${quand(x.decide_le)}${x.motif ? `. Raison : ${x.motif}` : ''}`), contenu(D, x)))] : null)
}
