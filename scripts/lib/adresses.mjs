// La recherche d'adresses tourne dans un fil à part (le site reste disponible), arrêté après dix minutes sans demande pour rendre la mémoire.
import path from 'node:path'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { CACHE } from './rangement.mjs'
import { ouvrirRecherche } from './recherche.mjs'

if (!isMainThread && workerData?.adresses) {
  const R = ouvrirRecherche(workerData.adresses); let suite = Promise.resolve()
  parentPort.on('message', ({ n, faire, args }) => { suite = suite.then(async () => { try { parentPort.postMessage({ n, r: await R[faire](...args) }) } catch (e) { parentPort.postMessage({ n, e: e.message }) } }) })
}
export function ouvrirAdresses() {
  let fil = null, n = 0, repos; const attente = new Map()
  const fermer = e => { fil = null; for (const { non } of attente.values()) non(e); attente.clear() }
  // un quart d'heure au plus pour répondre (premier téléchargement des bases), dix minutes de repos ensuite
  const armer = () => { clearTimeout(repos); repos = setTimeout(() => { fil?.terminate(); fermer(new Error('Recherche arrêtée')) }, (attente.size ? 15 : 10) * 60e3).unref() }
  const demander = (faire, ...args) => new Promise((ok, non) => {
    if (attente.size > 15) return non(Object.assign(new Error('La recherche d’adresses est occupée.'), { code: 503 }))
    if (!fil) { const f = fil = new Worker(new URL(import.meta.url), { workerData: { adresses: path.join(CACHE, 'geo') }, env: {} }); f.unref(); f.on('message', m => { const a = attente.get(m.n); attente.delete(m.n); m.e ? (console.error('Recherche d’adresse : ' + m.e), a?.non(Object.assign(new Error('Recherche d’adresses indisponible.'), { code: 503 }))) : a?.ok(m.r); armer() }); f.on('error', e => { if (fil === f) fermer(Object.assign(new Error('Recherche d’adresses indisponible.'), { code: 503 })); console.error(e) }) }
    attente.set(++n, { ok, non }); armer(); fil.postMessage({ n, faire, args })
  })
  return { proposer: (t, rue) => demander('proposer', t, rue), verifier: t => demander('verifier', t), placer: L => demander('placer', L) }
}
