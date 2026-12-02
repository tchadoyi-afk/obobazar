export const fcfa = (n) => `${Math.round(n || 0).toLocaleString('fr-FR')} FCFA`
export const nb = (n) => Math.round(n || 0).toLocaleString('fr-FR')
export const dateCourte = (d) => new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const debut = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
export function periodes() {
  const j = debut(new Date())
  const sem = new Date(j); sem.setDate(j.getDate() - ((j.getDay() + 6) % 7))
  const mois = new Date(j.getFullYear(), j.getMonth(), 1)
  return { Aujourd_hui: j, Semaine: sem, Mois: mois, Tout: new Date(0) }
}
export function kpis(ventes, depuis, couts) {
  const v = ventes.filter((x) => new Date(x.vendu_le) >= depuis)
  const ca = v.reduce((s, x) => s + x.quantite * Number(x.prix_unitaire), 0)
  const qte = v.reduce((s, x) => s + x.quantite, 0)
  let marge = null
  if (couts && couts.length) {
    const c = Object.fromEntries(couts.map((x) => [x.article_id, Number(x.cout_achat)]))
    marge = v.reduce((s, x) => s + x.quantite * (Number(x.prix_unitaire) - (c[x.article_id] || 0)), 0)
  }
  return { ventes: v.length, qte, ca, marge, panier: v.length ? ca / v.length : 0 }
}

const ajouter = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export function fenetres() {
  const j = debut(new Date()); const sem = ajouter(j, -((j.getDay() + 6) % 7)); const mois = new Date(j.getFullYear(), j.getMonth(), 1)
  return {
    Aujourd_hui: { de: j, avant: [ajouter(j, -1), j] },
    Semaine: { de: sem, avant: [ajouter(sem, -7), sem] },
    Mois: { de: mois, avant: [new Date(j.getFullYear(), j.getMonth() - 1, 1), mois] },
    Tout: { de: new Date(0), avant: null }
  }
}
export const caEntre = (ventes, a, b) => ventes.filter((x) => { const d = new Date(x.vendu_le); return d >= a && (!b || d < b) }).reduce((s, x) => s + x.quantite * Number(x.prix_unitaire), 0)
export function sept_jours(ventes) {
  const j = debut(new Date()); const out = []
  for (let i = 6; i >= 0; i--) { const d = ajouter(j, -i); out.push({ label: d.toLocaleDateString('fr-FR', { weekday: 'narrow' }), ca: caEntre(ventes, d, ajouter(d, 1)), auj: i === 0 }) }
  return out
}

// Lien WhatsApp du reçu client. Numéro local à 8 chiffres : indicatif du Togo (228) ajouté.
export function urlRecu({ tel, nom, qte, article, total }) {
  let n = String(tel || '').replace(/\D/g, '').replace(/^00/, '')
  if (n.length === 8) n = '228' + n
  const texte = `Bonjour${nom ? ' ' + nom : ''}, merci pour votre achat : ${qte} × ${article} — ${fcfa(total)}. ObObazaR`
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(texte)
}

// Recherche et catégories d'articles (utilisées partout : vendre, stock, central, catalogue).
export const categoriesDe = (articles) => [...new Set(articles.map((a) => a.categorie).filter(Boolean))].sort()
export const filtrer = (articles, q, cat) => {
  const mot = (q || '').trim().toLowerCase()
  return articles.filter((a) => (!cat || a.categorie === cat) && (!mot || `${a.reference} ${a.designation} ${a.categorie || ''} ${a.description || ''}`.toLowerCase().includes(mot)))
}

// Regroupement par jour (« mardi 2 déc. ») pour les listes de ventes.
export const jourLong = (d) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })
export const cleJour = (d) => { const x = new Date(d); return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate() }
