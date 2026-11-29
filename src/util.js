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
