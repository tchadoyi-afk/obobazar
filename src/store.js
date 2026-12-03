import { get, set } from 'idb-keyval'
import { supabase, uuid } from './supabase'

// ---------- Cache local (IndexedDB) ----------
const VIDE = { profil: null, profils: [], articles: [], couts: [], stocks: [], membres: [],
  soldes: [], mouvements: [], ventes: [], coherence: [], versements: [], comptes: [], classement: [], classementTotal: [], audit: [], photos: [], maj: null }

let etat = { ...VIDE, outbox: [], enLigne: navigator.onLine, synchro: false, erreur: null }
const abonnes = new Set()
const notifier = () => abonnes.forEach((f) => f(etat))
export const abonner = (f) => { abonnes.add(f); f(etat); return () => abonnes.delete(f) }
export const lireEtat = () => etat
const maj = (p) => { etat = { ...etat, ...p }; notifier() }

export async function charger() {
  const cache = (await get('cache')) || {}
  const outbox = (await get('outbox')) || []
  etat = { ...etat, ...VIDE, ...cache, outbox }
  notifier()
}
const sauverCache = () => {
  const { profil, profils, articles, couts, stocks, membres, soldes, mouvements, ventes, coherence, versements, comptes, classement, classementTotal, audit, photos, maj: m } = etat
  return set('cache', { profil, profils, articles, couts, stocks, membres, soldes, mouvements, ventes, coherence, versements, comptes, classement, classementTotal, audit, photos, maj: m })
}
const sauverOutbox = () => set('outbox', etat.outbox)

export async function viderLocal() {
  await set('cache', {}); await set('outbox', [])
  etat = { ...etat, ...VIDE, outbox: [] }; notifier()
}

// ---------- Rafraîchissement depuis le serveur ----------
const sel = async (q) => { const { data, error } = await q; if (error) throw error; return data || [] }

export async function rafraichir() {
  if (!navigator.onLine) return
  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const [profil] = await sel(supabase.from('profiles').select('*').eq('id', user.id))
    const p = { profil: profil || null }
    if (profil && profil.statut === 'valide') {
      const debutMois = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
      const [profils, articles, stocks, membres, soldes, mouvements, ventes, versements, comptes, classement, classementTotal, photos] = await Promise.all([
        sel(supabase.from('profiles').select('*')),
        sel(supabase.from('articles').select('*').order('reference')),
        sel(supabase.from('stocks').select('*')),
        sel(supabase.from('stock_membres').select('*')),
        sel(supabase.from('solde_stock').select('*')),
        sel(supabase.from('mouvements').select('*').order('saisi_le', { ascending: false }).limit(500)),
        sel(supabase.from('ventes').select('*').order('vendu_le', { ascending: false }).limit(2000)),
        sel(supabase.from('versements').select('*').order('cree_le', { ascending: false }).limit(500)).catch(() => []),
        sel(supabase.from('compte_vendeur').select('*')).catch(() => []),
        sel(supabase.rpc('classement', { p_debut: debutMois })).catch(() => []),
        sel(supabase.rpc('classement', { p_debut: '2000-01-01T00:00:00Z' })).catch(() => []),
        sel(supabase.from('article_photos').select('*').order('cree_le')).catch(() => [])
      ])
      Object.assign(p, { profils, articles, stocks, membres, soldes, mouvements, ventes, versements, comptes, classement, classementTotal, photos })
      if (profil.role === 'proprietaire') {
        p.audit = await sel(supabase.from('journal_audit').select('*').order('at', { ascending: false }).limit(300)).catch(() => [])
        p.couts = await sel(supabase.from('article_couts').select('*')).catch(() => [])
      }
      if (profil.role !== 'vendeur') {
        p.coherence = await sel(supabase.from('controle_coherence').select('*')).catch(() => [])
      }
    }
    maj({ ...p, maj: new Date().toISOString(), erreur: null })
    await sauverCache()
  } catch (e) {
    maj({ erreur: e.message })
  }
}

// ---------- Outbox (opérations hors ligne) ----------
// Chaque opération a un id fixe : rejouée deux fois, elle n'est comptée qu'une fois.
const RPC = {
  vente: 'enregistrer_vente',
  sortie: 'enregistrer_sortie',
  retour: 'enregistrer_retour',
  reception: 'confirmer_reception',
  versement: 'enregistrer_versement'
}

export async function ajouterOp(kind, args) {
  const op = { id: args.p_id || uuid(), kind, args, cree: new Date().toISOString(), statut: 'attente' }
  if (kind !== 'reception') op.args = { ...args, p_id: op.id }
  maj({ outbox: [...etat.outbox, op] })
  await sauverOutbox()
  synchroniser()
  return op
}

const estReseau = (e) => !e || e.status === 0 || /fetch|network|load failed|timeout/i.test(e.message || '')

let enCours = false
export async function synchroniser() {
  if (enCours || !navigator.onLine) return
  enCours = true
  maj({ synchro: true })
  try {
    for (const op of etat.outbox) {
      if (op.statut !== 'attente') continue
      let r
      try { r = await supabase.rpc(RPC[op.kind], op.args) }
      catch (e) { r = { error: { message: e.message } } }
      if (r.error && estReseau(r.error) && !r.error.code) break // réseau coupé : on réessaiera
      const outbox = etat.outbox.map((o) => o.id === op.id
        ? (r.error ? { ...o, statut: 'rejetee', erreur: r.error.message } : { ...o, statut: 'ok' })
        : o)
      maj({ outbox }); await sauverOutbox()
    }
    // purge des opérations réussies
    maj({ outbox: etat.outbox.filter((o) => o.statut !== 'ok') }); await sauverOutbox()
    await rafraichir()
  } finally { enCours = false; maj({ synchro: false }) }
}

export async function ecarterOp(id) {
  maj({ outbox: etat.outbox.filter((o) => o.id !== id) }); await sauverOutbox()
}

// ---------- Soldes locaux = serveur + opérations en attente ----------
export function soldeLocal(s, stockId, articleId) {
  let q = s.soldes.find((x) => x.stock_id === stockId && x.article_id === articleId)?.quantite || 0
  for (const o of s.outbox) {
    if (o.statut !== 'attente') continue
    const a = o.args
    if (o.kind === 'vente' || o.kind === 'sortie') { if (a.p_stock === stockId && a.p_article === articleId) q -= a.p_quantite }
    else if (o.kind === 'retour') { if (a.p_stock === stockId && a.p_article === articleId) q += a.p_quantite }
    else if (o.kind === 'reception') {
      const m = s.mouvements.find((x) => x.id === a.p_mouvement)
      if (m && m.stock_dest === stockId && m.article_id === articleId) q += a.p_quantite_recue
    }
  }
  return q
}

export const mouvementsEnAttenteReception = (s) => {
  const fait = new Set(s.outbox.filter((o) => o.kind === 'reception' && o.statut === 'attente').map((o) => o.args.p_mouvement))
  return s.mouvements.filter((m) => m.statut === 'en_transit' && !fait.has(m.id))
}

// ---------- Démarrage ----------
export function demarrer() {
  window.addEventListener('online', () => { maj({ enLigne: true }); synchroniser() })
  window.addEventListener('offline', () => maj({ enLigne: false }))
  document.addEventListener('visibilitychange', () => { if (!document.hidden) synchroniser() })
  setInterval(() => synchroniser(), 60000)
}
