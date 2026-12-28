import { pierreDuSeuil, animer } from './pierre.js'
const envoyer = async (u, x) => { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }), j = await r.json(); if (!r.ok) throw new Error(j.erreur); return j }
const vue = document.body.dataset.vue; for (const m of document.querySelectorAll('main')) m.hidden = m.id !== vue
const P = pierreDuSeuil(), page = document.getElementById(vue); page.prepend(P.svg)
const A = animer(P, vue === 'connexion' ? [document.getElementById('mdp')] : ['ancien', 'encore', 'nouveau'].map(i => document.getElementById(i)), page.querySelector('.voir'))
document.querySelector(vue === 'connexion' ? '#mdp' : '#ancien').focus()
// par défaut, le mot de passe commun ; un compte personnel demande aussi l'identifiant
const perso = document.getElementById('perso'), bascule = document.getElementById('bascule'), AIDE = document.getElementById('aide').textContent
bascule.addEventListener('click', () => { perso.hidden = !perso.hidden; const id = document.getElementById('id'); id.required = !perso.hidden; if (perso.hidden) id.value = ''; document.getElementById('lib').textContent = perso.hidden ? 'Mot de passe de la famille' : 'Mot de passe'; document.getElementById('aide').textContent = perso.hidden ? AIDE : 'Avec votre compte, vos modifications sont signées de votre nom.'; bascule.textContent = perso.hidden ? 'J’ai un compte personnel' : 'Utiliser le mot de passe de la famille'; (perso.hidden ? document.getElementById('mdp') : id).focus() })
const brancher = (id, faire) => { const f = document.querySelector(`#${id} form`), b = f.querySelector('.principal'), err = f.querySelector('.erreur'); f.addEventListener('submit', async e => { e.preventDefault(); b.disabled = true; err.textContent = ''; try { await faire(Object.fromEntries(new FormData(f))); await A.fini(); location.replace('/' + (id === 'connexion' ? location.hash : '')); if (location.pathname === '/') location.reload() } catch (x) { A.eteindre(); err.textContent = x.message; b.disabled = false; f.querySelector('#mdp, #ancien').select() } }) }
brancher('connexion', x => envoyer('/api/connexion', x))
brancher('changer', x => { if (x.nouveau !== x.encore) throw new Error('Les deux nouveaux mots de passe sont différents.'); return envoyer('/api/motdepasse', { ancien: x.ancien, nouveau: x.nouveau }) })
