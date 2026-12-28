// Page « Utilisateurs », pour les administrateurs du site avec comptes
import { h } from './outils.js'
const ROLES = [['lecteur', 'Lecteur : consulte, exporte et suggère'], ['editeur', 'Éditeur : modifie directement'], ['admin', 'Administrateur : gère aussi les comptes']]
export function pageUtilisateurs(moi) {
  const zone = h('div', {}, h('p.attente', {}, 'Chargement…')), avis = h('div', { role: 'status' }), err = h('p.erreur', { role: 'alert' })
  const agir = async (x, nom) => {
    err.textContent = ''; avis.replaceChildren()
    try {
      const r = await fetch('/api/utilisateurs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }), j = await r.json(); if (!r.ok) throw new Error(j.erreur)
      if (j.provisoire) avis.replaceChildren(h('div.verifier', {}, h('p', {}, h('strong', {}, `Mot de passe provisoire de ${nom} : `), h('code', {}, j.provisoire)), h('p', {}, 'Il ne sera plus affiché. Transmettez-le de vive voix ou par un message privé ; il devra être changé à la première connexion.')))
      montrer(j.comptes); return true
    } catch (e) { err.textContent = e.message; charger() }
  }
  const mdpFamille = h('input', { type: 'text', required: true, minLength: 12, maxLength: 200, id: 'u-famille', autocomplete: 'off' }), etatFamille = h('p', {}), bloquer = h('button', { type: 'button', hidden: true })
  const famille = f => { etatFamille.textContent = !f ? 'Pas encore de mot de passe : seuls les comptes personnels peuvent entrer.' : f.actif ? 'Ouvert : ce mot de passe donne la lecture, l’export et les suggestions.' : 'Bloqué : seuls les comptes personnels peuvent entrer.'; bloquer.hidden = !f; bloquer.textContent = f?.actif ? 'Bloquer cet accès' : 'Débloquer cet accès'; bloquer.onclick = () => agir({ action: 'modifier', id: 'famille', actif: !f.actif }) }
  const montrer = T => { famille(T.find(c => c.id === 'famille')); const L = T.filter(c => c.id !== 'famille'); zone.replaceChildren(h('table.comptes', {}, h('thead', {}, h('tr', {}, ['Nom', 'Identifiant', 'Rôle', 'État', 'Actions'].map(t => h('th', {}, t)))), h('tbody', {}, L.map(c => h('tr', {}, h('th', {}, c.nom), h('td', {}, c.id),
    h('td', {}, h('select', { 'aria-label': `Rôle de ${c.nom}`, disabled: c.id === moi.id, onchange: e => agir({ action: 'modifier', id: c.id, role: e.target.value }) }, ROLES.map(([v, t]) => h('option', { value: v, selected: v === c.role }, t.split(' :')[0])))),
    h('td', {}, !c.actif ? 'Bloqué' : c.aChanger ? 'Mot de passe provisoire' : 'Actif'),
    h('td', {}, c.id === moi.id ? 'Vous' : [h('button.discret', { onclick: () => confirm(`Créer un nouveau mot de passe provisoire pour ${c.nom} ? L’ancien ne marchera plus.`) && agir({ action: 'reinitialiser', id: c.id }, c.nom) }, 'Réinitialiser'), ' ', h('button.discret', { onclick: () => agir({ action: 'modifier', id: c.id, actif: !c.actif }) }, c.actif ? 'Bloquer' : 'Débloquer'), ' ', h('button.discret', { onclick: () => confirm(`Supprimer le compte de ${c.nom} ?`) && agir({ action: 'supprimer', id: c.id }) }, 'Supprimer')])))))) }
  const charger = () => fetch('/api/utilisateurs').then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.erreur); montrer(j) }).catch(e => err.textContent = e.message); charger()
  const nom = h('input', { type: 'text', required: true, maxLength: 100, id: 'u-nom' }), id = h('input', { type: 'text', required: true, id: 'u-id', autocapitalize: 'none', placeholder: 'prenom.nom' }), role = h('select', { id: 'u-role' }, ROLES.map(([v, t]) => h('option', { value: v }, t)))
  return h('main', {}, h('h1', {}, 'Utilisateurs'), avis, err, zone, h('h2', {}, 'Ajouter un utilisateur'), h('form.trois', { onsubmit: async e => { e.preventDefault(); if (await agir({ action: 'creer', id: id.value.trim().toLowerCase(), nom: nom.value, role: role.value }, nom.value)) e.target.reset() } }, h('label', {}, 'Prénom et nom', nom), h('label', {}, 'Identifiant', id), h('label', {}, 'Rôle', role), h('button.principal', { type: 'submit' }, 'Créer le compte')),
    h('h2', {}, 'Accès de la famille'), etatFamille, h('form.trois', { onsubmit: async e => { e.preventDefault(); if (!confirm('Changer le mot de passe de la famille ? Toutes les personnes entrées avec l’ancien devront saisir le nouveau.')) return; if (await agir({ action: 'famille', mdp: mdpFamille.value })) { avis.replaceChildren(h('p', {}, 'Le mot de passe de la famille est changé.')); e.target.reset() } } }, h('label', {}, 'Nouveau mot de passe commun (12 caractères au moins)', mdpFamille), h('button.principal', { type: 'submit' }, 'Changer'), bloquer))
}
