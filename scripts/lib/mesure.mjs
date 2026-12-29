// Mesure d'audience Umami, seulement si reglages/site.json contient « umami » : l'identifiant du site. Jamais sur la page de connexion, où l'on tape son mot de passe.
// data-exclude-hash : l'adresse d'une fiche contient un nom (#/p/…), elle ne doit pas partir chez Umami.
const SCRIPT = 'https://cloud.umami.is', ENVOI = 'https://gateway.umami.is'
export function mesurer(html, id) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id ?? '')) return html
  return html.replace("default-src 'self';", `default-src 'self'; script-src 'self' ${SCRIPT}; connect-src 'self' ${ENVOI};`).replace('</head>', `<script defer src="${SCRIPT}/script.js" data-website-id="${id}" data-exclude-hash="true"></script>\n</head>`)
}
