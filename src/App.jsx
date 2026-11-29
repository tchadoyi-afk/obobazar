import React, { useEffect, useState } from 'react'
import { supabase, connexion, inscription, uuid } from './supabase'
import { abonner, charger, demarrer, rafraichir, synchroniser, viderLocal, ajouterOp, ecarterOp, soldeLocal, mouvementsEnAttenteReception } from './store'
import { fcfa, nb, dateCourte, periodes, kpis, fenetres, caEntre, sept_jours } from './util'
import { Icone, useCompteur, Toast, notifier } from './ui'
import Articles, { Photo } from './Articles'
import { Classement, Versements, Activite, Catalogue } from './Suivi'

const useEtat = () => { const [s, setS] = useState(null); useEffect(() => abonner(setS), []); return s }

/* ---------- Authentification ---------- */
function Connexion() {
  const [mode, setMode] = useState('connexion')
  const [f, setF] = useState({ nom: '', prenom: '', telephone: '', email: '', identifiant: '', motdepasse: '' })
  const [msg, setMsg] = useState(null); const [occ, setOcc] = useState(false)
  const m = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function envoyer(e) {
    e.preventDefault(); setMsg(null); setOcc(true)
    try {
      if (mode === 'inscription') {
        await inscription(f)
        setMsg({ ok: true, t: 'Compte créé. Il doit être validé par le propriétaire.' })
      }
      await connexion(mode === 'inscription' ? (f.email || f.telephone) : f.identifiant, f.motdepasse)
    } catch (err) { setMsg({ ok: false, t: err.message }) }
    setOcc(false)
  }
  return (
    <div className="ecran-login">
      <div className="sceau">Ob</div>
      <h1>ObObazaR</h1>
      <p className="sous">Votre stock et vos ventes, partout.</p>
      <div className="carte">
        <form onSubmit={envoyer}>
          {mode === 'inscription' && <>
            <label>Nom</label><input value={f.nom} onChange={m('nom')} required />
            <label>Prénom</label><input value={f.prenom} onChange={m('prenom')} required />
          </>}
          {mode === 'inscription'
            ? <><label>Numéro de téléphone</label><input type="tel" value={f.telephone} onChange={m('telephone')} required />
                <label>E-mail (facultatif)</label><input type="email" value={f.email} onChange={m('email')} /></>
            : <><label>Téléphone ou e-mail</label><input value={f.identifiant} onChange={m('identifiant')} autoCapitalize="none" required /></>}
          <label>Mot de passe (6 caractères minimum)</label><input type="password" value={f.motdepasse} onChange={m('motdepasse')} minLength={6} required />
          {msg && <div className={'msg ' + (msg.ok ? 'ok' : 'ko')}>{msg.t}</div>}
          <p><button className="or" disabled={occ} style={{ width: '100%' }}>{occ ? 'Un instant…' : mode === 'connexion' ? 'Se connecter' : 'Créer mon compte'}</button></p>
        </form>
        <button className="sec" style={{ width: '100%' }} onClick={() => { setMode(mode === 'connexion' ? 'inscription' : 'connexion'); setMsg(null) }}>
          {mode === 'connexion' ? 'Pas de compte ? S’inscrire' : 'J’ai déjà un compte'}
        </button>
      </div>
    </div>
  )
}

/* ---------- Composants communs ---------- */
const Kpis = ({ ventes, couts, titre }) => {
  const F = fenetres(); const [p, setP] = useState('Aujourd_hui')
  const k = kpis(ventes, F[p].de, couts)
  const avant = F[p].avant ? caEntre(ventes, F[p].avant[0], F[p].avant[1]) : null
  const delta = avant === null ? null : avant === 0 ? (k.ca > 0 ? 100 : 0) : ((k.ca - avant) / avant) * 100
  const affiche = useCompteur(k.ca)
  const jours = sept_jours(ventes); const max = Math.max(1, ...jours.map((x) => x.ca))
  return <>
    <div className="hero">
      <h3>{titre || 'Chiffre d’affaires'}</h3>
      <div className="segments">{Object.keys(F).map((x) => <button key={x} className={p === x ? 'actif' : ''} onClick={() => setP(x)}>{x.replace('_', '’')}</button>)}</div>
      <div className="gros">{Math.round(affiche).toLocaleString('fr-FR')}<small>FCFA</small></div>
      {delta !== null && <span className={'delta ' + (delta > 0 ? 'hausse' : delta < 0 ? 'baisse' : '')}>{delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} {Math.abs(Math.round(delta))} % par rapport à {p === 'Aujourd_hui' ? 'hier' : p === 'Semaine' ? 'la semaine dernière' : 'le mois dernier'}</span>}
      <div className="barres" aria-label="Chiffre d’affaires des 7 derniers jours">{jours.map((x, i) => <div key={i} className={x.auj ? 'auj' : ''}><i style={{ height: Math.max(4, (x.ca / max) * 100) + '%', animationDelay: i * 60 + 'ms' }} title={fcfa(x.ca)} /><span>{x.label}</span></div>)}</div>
    </div>
    <div className="grille">
      <div className="kpi"><span>Ventes</span><b>{nb(k.ventes)}</b></div>
      <div className="kpi"><span>Articles</span><b>{nb(k.qte)}</b></div>
      <div className="kpi"><span>Panier moyen</span><b>{nb(k.panier)}</b></div>
      {k.marge !== null && <div className="kpi large"><span>Marge brute</span><b>{fcfa(k.marge)}</b></div>}
    </div>
  </>
}
const nomArt = (s, id) => { const a = s.articles.find((x) => x.id === id); return a ? `${a.reference} · ${a.designation || a.categorie}` : '?' }
const nomStock = (s, id) => s.stocks.find((x) => x.id === id)?.nom || '—'
const nomPers = (s, id) => { const p = s.profils.find((x) => x.id === id); return p ? `${p.prenom} ${p.nom}` : '—' }
const mesStocks = (s) => {
  if (!s.profil) return []
  if (s.profil.role === 'vendeur') { const ids = s.membres.filter((m) => m.user_id === s.profil.id).map((m) => m.stock_id); return s.stocks.filter((x) => ids.includes(x.id)) }
  return s.stocks
}

// Stocks depuis lesquels la personne peut vendre (son stock individuel ou un stock partagé dont elle est membre) — vendeurs ET gérante.
const stocksVente = (s) => { const ids = s.membres.filter((m) => m.user_id === s.profil?.id).map((m) => m.stock_id); return s.stocks.filter((x) => x.type !== 'central' && ids.includes(x.id)) }

/* ---------- Vendeur ---------- */
function Accueil({ s }) {
  const mes = mesStocks(s).map((x) => x.id)
  const ventes = s.ventes.filter((v) => s.profil.role !== 'vendeur' || mes.includes(v.stock_id) || v.vendeur_id === s.profil.id)
  const att = mouvementsEnAttenteReception(s).filter((m) => mes.includes(m.stock_dest))
  return <>
    {att.length > 0 && <div className="msg" style={{ background: '#fef3c7' }}>{att.length} réception(s) à confirmer — onglet « Réception »</div>}
    <Kpis ventes={s.profil.role === 'vendeur' ? s.ventes.filter((v) => v.vendeur_id === s.profil.id) : ventes} titre="Mes ventes" />
    <Classement s={s} />
  </>
}
function MonStock({ s }) {
  return <>{mesStocks(s).map((st) => (
    <div className="carte" key={st.id}><h3>{st.nom}</h3>
      {s.articles.filter((a) => a.actif).map((a) => ({ a, q: soldeLocal(s, st.id, a.id) })).filter((x) => x.q !== 0).map(({ a, q }) =>
        <div className="ligne" key={a.id} style={{ alignItems: 'center' }}><Photo a={a} /><span style={{ flex: 1 }}>{a.reference}<small>{a.designation}</small></span><span className={'qte ' + (q <= 0 ? 'zero' : q <= 3 ? 'bas' : '')}>{q}</span></div>)}
      {!s.articles.some((a) => soldeLocal(s, st.id, a.id) !== 0) && <small>Stock vide</small>}
    </div>))}
  </>
}
function Vendre({ s }) {
  const stocks = stocksVente(s)
  const [stock, setStock] = useState(stocks[0]?.id || '')
  const [art, setArt] = useState(''); const [q, setQ] = useState(1); const [prix, setPrix] = useState('')
  const [cn, setCn] = useState(''); const [ct, setCt] = useState(''); const [cv, setCv] = useState(''); const [msg, setMsg] = useState(null)
  const dispo = s.articles.filter((a) => a.actif && a.prix_minimum != null && soldeLocal(s, stock, a.id) > 0)
  const a = s.articles.find((x) => x.id === art)
  useEffect(() => { if (a) setPrix(String(a.prix_minimum)) }, [art])
  if (!stocks.length) return <div className="carte">Aucun stock ne vous est attribué pour le moment.</div>
  async function valider(e) {
    e.preventDefault(); setMsg(null)
    if (Number(prix) < Number(a.prix_minimum)) return setMsg({ ok: false, t: `Prix minimum : ${fcfa(a.prix_minimum)}` })
    if (q > soldeLocal(s, stock, art)) return setMsg({ ok: false, t: 'Quantité supérieure au stock' })
    await ajouterOp('vente', { p_stock: stock, p_article: art, p_quantite: Number(q), p_prix: Number(prix), p_client_nom: cn || null, p_client_telephone: ct || null, p_client_ville: cv || null, p_vendu_le: new Date().toISOString() })
    notifier('Vente enregistrée · ' + fcfa(q * prix)); setMsg(null); setArt(''); setQ(1); setCn(''); setCt(''); setCv('')
  }
  return <form className="carte" onSubmit={valider}>
    <h3>Nouvelle vente</h3>
    {stocks.length > 1 && <><label>Stock</label><select value={stock} onChange={(e) => { setStock(e.target.value); setArt('') }}>{stocks.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></>}
    <label>Article</label>
    <select value={art} onChange={(e) => setArt(e.target.value)} required><option value="">— choisir —</option>
      {dispo.map((x) => <option key={x.id} value={x.id}>{x.reference} · {x.designation} ({soldeLocal(s, stock, x.id)})</option>)}</select>
    {a && <><div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10 }}><Photo a={a} taille={72} /><small>{a.description || a.designation}</small></div><label>Quantité</label><input type="number" min="1" max={soldeLocal(s, stock, art)} value={q} onChange={(e) => setQ(e.target.value)} required />
      <label>Prix unitaire (minimum {fcfa(a.prix_minimum)})</label><input type="number" min={a.prix_minimum} value={prix} onChange={(e) => setPrix(e.target.value)} required />
      <label>Client (facultatif)</label><input placeholder="Nom" value={cn} onChange={(e) => setCn(e.target.value)} />
      <input style={{ marginTop: 6 }} type="tel" placeholder="Téléphone" value={ct} onChange={(e) => setCt(e.target.value)} />
      <input style={{ marginTop: 6 }} placeholder="Ville" value={cv} onChange={(e) => setCv(e.target.value)} />
      <div className="total"><span>Total</span><b>{fcfa(q * prix)}</b></div></>}
    {msg && <div className={'msg ' + (msg.ok ? 'ok' : 'ko')}>{msg.t}</div>}
    <button className="or" disabled={!a} style={{ width: '100%' }}>Enregistrer la vente</button>
  </form>
}
function Reception({ s }) {
  const mes = mesStocks(s).map((x) => x.id)
  const liste = mouvementsEnAttenteReception(s).filter((m) => mes.includes(m.stock_dest))
  const [vals, setVals] = useState({})
  if (!liste.length) return <div className="carte">Aucune réception en attente.</div>
  return <>{liste.map((m) => <div className="carte" key={m.id}>
    <b>{nomArt(s, m.article_id)}</b><br /><small>{m.quantite} envoyé(s) vers {nomStock(s, m.stock_dest)} · {dateCourte(m.saisi_le)}</small>
    <label>Quantité réellement reçue</label>
    <input type="number" min="0" max={m.quantite} value={vals[m.id] ?? m.quantite} onChange={(e) => setVals({ ...vals, [m.id]: e.target.value })} />
    <p><button className="or" onClick={() => { ajouterOp('reception', { p_mouvement: m.id, p_quantite_recue: Number(vals[m.id] ?? m.quantite) }); notifier('Réception confirmée') }}>Confirmer la réception</button></p>
  </div>)}</>
}
function Historique({ s }) {
  const ops = [...s.outbox].reverse()
  const mes = mesStocks(s).map((x) => x.id)
  const ventes = s.ventes.filter((v) => s.profil.role !== 'vendeur' ? true : v.vendeur_id === s.profil.id || mes.includes(v.stock_id)).slice(0, 60)
  return <>
    {ops.length > 0 && <div className="carte"><h3>À synchroniser</h3>{ops.map((o) => <div className="ligne" key={o.id}>
      <span>{o.kind === 'vente' ? `Vente · ${nomArt(s, o.args.p_article)} × ${o.args.p_quantite}` : o.kind}<small>{dateCourte(o.cree)}{o.erreur ? ' — ' + o.erreur : ''}</small></span>
      <span>{o.statut === 'rejetee' ? <button className="pet dng" onClick={() => ecarterOp(o.id)}>Écarter</button> : <span className="pastille att">en attente</span>}</span></div>)}</div>}
    <div className="carte"><h3>Ventes</h3>{ventes.map((v) => <div className="ligne" key={v.id}>
      <span>{nomArt(s, v.article_id)} × {v.quantite}<small>{dateCourte(v.vendu_le)} · {nomPers(s, v.vendeur_id)}{v.client_nom ? ' · ' + v.client_nom : ''}</small></span><span style={{ textAlign: 'right' }}><b>{fcfa(v.quantite * v.prix_unitaire)}</b>{v.client_telephone && <><br /><a className="pet sec" style={{ fontSize: 12 }} target="_blank" rel="noreferrer" href={'https://wa.me/' + String(v.client_telephone).replace(/\D/g, '') + '?text=' + encodeURIComponent(`Bonjour${v.client_nom ? ' ' + v.client_nom : ''}, merci pour votre achat : ${v.quantite} × ${nomArt(s, v.article_id)} — ${fcfa(v.quantite * v.prix_unitaire)}. ObObazaR`)}>Reçu WhatsApp</a></>}</span></div>)}
      {!ventes.length && <small>Aucune vente</small>}</div></>
}

/* ---------- Gestion (gérante + propriétaire) ---------- */
function useAppel(s) {
  const [msg, setMsg] = useState(null)
  const appel = async (fn, args, okTxt) => {
    setMsg(null)
    if (!navigator.onLine) return setMsg({ ok: false, t: 'Cette action nécessite une connexion' })
    const { error } = await supabase.rpc(fn, { p_id: uuid(), ...args })
    if (error) return setMsg({ ok: false, t: error.message })
    notifier(okTxt); await rafraichir(); return true
  }
  return [msg, appel]
}
function Gestion({ s }) {
  const [mode, setMode] = useState('distribuer'); const [msg, appel] = useAppel(s)
  const [art, setArt] = useState(''); const [q, setQ] = useState(1); const [dest, setDest] = useState(''); const [note, setNote] = useState('')
  const central = s.stocks.find((x) => x.type === 'central')
  const autres = s.stocks.filter((x) => x.type !== 'central')
  const src = mode === 'reprendre' ? dest : central?.id
  const dispo = art && src ? soldeLocal(s, src, art) : null
  async function go(e) {
    e.preventDefault()
    const base = { p_article: art, p_quantite: Number(q), p_note: note || null }
    let ok
    if (mode === 'entree') ok = await appel('enregistrer_entree', base, 'Entrée enregistrée')
    if (mode === 'distribuer') ok = await appel('distribuer', { ...base, p_stock_dest: dest }, 'Distribution envoyée (en transit)')
    if (mode === 'reprendre') ok = await appel('reprendre', { ...base, p_stock_source: dest }, 'Reprise enregistrée')
    if (mode === 'ajuster') ok = await appel('ajuster', { p_stock: dest || central.id, p_article: art, p_delta: Number(q), p_note: note || 'ajustement' }, 'Ajustement enregistré')
    if (ok) { setQ(1); setNote('') }
  }
  return <div className="carte"><h3>Gestion du stock</h3>
    <div className="onglets">{[['distribuer', 'Distribuer'], ['reprendre', 'Reprendre'], ['entree', 'Entrée'], ...(s.profil.role === 'proprietaire' ? [['ajuster', 'Ajuster']] : [])].map(([k, l]) =>
      <button key={k} className={mode === k ? 'actif' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
    <form onSubmit={go}>
      <label>Article</label><select value={art} onChange={(e) => setArt(e.target.value)} required><option value="">— choisir —</option>
        {s.articles.filter((a) => a.actif).map((a) => <option key={a.id} value={a.id}>{a.reference} · {a.designation}</option>)}</select>
      {mode !== 'entree' && <><label>{mode === 'reprendre' ? 'Reprendre depuis' : mode === 'ajuster' ? 'Stock concerné' : 'Distribuer vers'}</label>
        <select value={dest} onChange={(e) => setDest(e.target.value)} required><option value="">— choisir —</option>
          {(mode === 'ajuster' ? s.stocks : autres).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></>}
      <label>{mode === 'ajuster' ? 'Écart (+ ou −)' : 'Quantité'}{dispo !== null && mode !== 'ajuster' ? ` (disponible : ${dispo})` : ''}</label>
      <input type="number" value={q} min={mode === 'ajuster' ? undefined : 1} onChange={(e) => setQ(e.target.value)} required />
      <label>Note (facultatif)</label><input value={note} onChange={(e) => setNote(e.target.value)} />
      {msg && <div className={'msg ' + (msg.ok ? 'ok' : 'ko')}>{msg.t}</div>}
      <p><button style={{ width: '100%' }}>Valider</button></p>
    </form></div>
}
function Central({ s }) {
  const central = s.stocks.find((x) => x.type === 'central')
  const transit = s.mouvements.filter((m) => m.statut === 'en_transit'); const ecarts = s.mouvements.filter((m) => m.statut === 'ecart')
  return <>
    <div className="carte"><h3>{central?.nom}</h3>
      {s.articles.map((a) => ({ a, q: s.soldes.find((x) => x.stock_id === central?.id && x.article_id === a.id)?.quantite || 0 })).filter((x) => x.q).map(({ a, q }) =>
        <div className="ligne" key={a.id} style={{ alignItems: 'center' }}><Photo a={a} /><span style={{ flex: 1 }}>{a.reference}<small>{a.designation}</small></span><span className={'qte ' + (q <= 3 ? 'bas' : '')}>{q}</span></div>)}</div>
    {transit.length > 0 && <div className="carte"><h3>En transit</h3>{transit.map((m) => <div className="ligne" key={m.id}><span>{nomArt(s, m.article_id)} × {m.quantite}<small>→ {nomStock(s, m.stock_dest)} · {dateCourte(m.saisi_le)}</small></span><span className="pastille att">attente</span></div>)}</div>}
    {ecarts.length > 0 && <div className="carte"><h3>Écarts de réception</h3>{ecarts.map((m) => <div className="ligne" key={m.id}><span>{nomArt(s, m.article_id)}<small>envoyé {m.quantite}, reçu {m.quantite_recue} → {nomStock(s, m.stock_dest)}</small></span><span className="pastille ko">écart {m.quantite - (m.quantite_recue || 0)}</span></div>)}</div>}
    <div className="carte"><h3>Contrôle de cohérence</h3>
      {s.coherence.filter((c) => Number(c.difference) !== 0).length
        ? s.coherence.filter((c) => Number(c.difference) !== 0).map((c) => <div className="ligne" key={c.article_id}><span>{nomArt(s, c.article_id)}</span><b className="neg">écart {c.difference}</b></div>)
        : <span className="pastille ok">Tout est cohérent</span>}</div>
  </>
}
function Equipe({ s }) {
  const owner = s.profil.role === 'proprietaire'; const [sel, setSel] = useState('')
  const vendeurs = s.profils.filter((p) => p.role === 'vendeur' && p.statut === 'valide')
  const ventes = sel ? s.ventes.filter((v) => v.vendeur_id === sel) : s.ventes
  return <>
    <div className="carte" style={{ padding: 10 }}><select aria-label="Vendeur" value={sel} onChange={(e) => setSel(e.target.value)}><option value="">Consolidé (tous)</option>
      {vendeurs.map((p) => <option key={p.id} value={p.id}>{p.prenom} {p.nom}</option>)}</select></div>
    <Kpis ventes={ventes} couts={owner ? s.couts : null} titre={sel ? nomPers(s, sel) : 'Consolidé'} />
    {!sel && <Classement s={s} />}
  </>
}

/* ---------- Propriétaire ---------- */
function Comptes({ s }) {
  const [msg, appelOnly] = useAppel(s); const [roles, setRoles] = useState({})
  const att = s.profils.filter((p) => p.statut === 'en_attente')
  const valider = (p) => supabase.rpc('valider_compte', { p_user: p.id, p_role: roles[p.id] || 'vendeur' }).then(({ error }) => { if (error) alert(error.message); else rafraichir() })
  const desactiver = (p) => confirm(`Désactiver ${p.prenom} ${p.nom} ?`) && supabase.from('profiles').update({ statut: 'desactive' }).eq('id', p.id).then(rafraichir)
  return <>
    <div className="carte"><h3>Comptes à valider ({att.length})</h3>{att.map((p) => <div className="ligne" key={p.id}>
      <span>{p.prenom} {p.nom}<small>{p.telephone}</small></span>
      <span><select style={{ width: 'auto', padding: 6 }} value={roles[p.id] || 'vendeur'} onChange={(e) => setRoles({ ...roles, [p.id]: e.target.value })}><option value="vendeur">Vendeur</option><option value="gerante">Gérante</option></select>{' '}
        <button className="pet" onClick={() => valider(p)}>Valider</button></span></div>)}{!att.length && <small>Aucune demande</small>}</div>
    <div className="carte"><h3>Équipe</h3>{s.profils.filter((p) => p.statut !== 'en_attente').map((p) => <div className="ligne" key={p.id}>
      <span>{p.prenom} {p.nom}<small>{p.telephone} · {p.role}</small></span>
      {p.statut === 'valide' && p.role !== 'proprietaire' ? <button className="pet dng" onClick={() => desactiver(p)}>Désactiver</button> : <span className="pastille">{p.statut}</span>}</div>)}</div>
  </>
}
function Prix({ s }) {
  const [v, setV] = useState({})
  const cout = (id) => s.couts.find((c) => c.article_id === id)
  const sauver = async (a) => {
    const { error } = await supabase.from('articles').update({ prix_minimum: Number(v[a.id]) }).eq('id', a.id)
    if (error) alert(error.message); else { setV({ ...v, [a.id]: undefined }); rafraichir() }
  }
  return <div className="carte"><h3>Prix minimum de vente</h3>{s.articles.map((a) => <div className="ligne" key={a.id}>
    <span>{a.reference}<small>{a.designation} · coût {cout(a.id) ? fcfa(cout(a.id).cout_achat) : '—'}</small></span>
    <span style={{ display: 'flex', gap: 6 }}><input style={{ width: 100, padding: 6 }} type="number" placeholder={a.prix_minimum ?? 'non fixé'} value={v[a.id] ?? ''} onChange={(e) => setV({ ...v, [a.id]: e.target.value })} />
      <button className="pet" disabled={!v[a.id]} onClick={() => sauver(a)}>OK</button></span></div>)}</div>
}
function StocksPartages({ s }) {
  const [nom, setNom] = useState('')
  const vendeurs = s.profils.filter((p) => p.role === 'vendeur' && p.statut === 'valide')
  const creer = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('stocks').insert({ nom, type: 'partage' })
    if (error) alert(error.message); else { setNom(''); rafraichir() }
  }
  const basculer = async (st, uid, dedans) => {
    const q = dedans ? supabase.from('stock_membres').delete().eq('stock_id', st.id).eq('user_id', uid) : supabase.from('stock_membres').insert({ stock_id: st.id, user_id: uid })
    const { error } = await q; if (error) alert(error.message); else rafraichir()
  }
  return <>
    <form className="carte" onSubmit={creer}><h3>Nouveau stock partagé</h3><input placeholder="Nom (ex. Stock Marché Adidogomé)" value={nom} onChange={(e) => setNom(e.target.value)} required /><p><button>Créer</button></p></form>
    {s.stocks.filter((x) => x.type !== 'central').map((st) => <div className="carte" key={st.id}><h3>{st.nom} <span className="pastille">{st.type}</span></h3>
      {st.type === 'partage' ? vendeurs.map((p) => { const d = s.membres.some((m) => m.stock_id === st.id && m.user_id === p.id)
        return <div className="ligne" key={p.id}><span>{p.prenom} {p.nom}</span><button className={'pet ' + (d ? '' : 'sec')} onClick={() => basculer(st, p.id, d)}>{d ? 'Membre ✓' : 'Ajouter'}</button></div> })
        : <small>Stock individuel</small>}</div>)}
  </>
}

/* ---------- Coque ---------- */
function Application({ s }) {
  const role = s.profil.role
  const onglets = role === 'vendeur'
    ? [['accueil', 'Accueil'], ['vendre', 'Vendre'], ['stock', 'Mon stock'], ['versements', 'Versement'], ['catalogue', 'Catalogue'], ['reception', 'Réception'], ['hist', 'Historique']]
    : role === 'gerante'
      ? [['central', 'Central'], ['vendre', 'Vendre'], ['versements', 'Versements'], ['gestion', 'Gestion'], ['articles', 'Articles'], ['equipe', 'Équipe'], ['activite', 'Activité'], ['stock', 'Stocks'], ['reception', 'Réception'], ['hist', 'Ventes']]
      : [['equipe', 'Tableau'], ['central', 'Central'], ['versements', 'Versements'], ['activite', 'Activité'], ['gestion', 'Gestion'], ['articles', 'Articles'], ['comptes', 'Comptes'], ['prix', 'Prix'], ['partages', 'Partagés'], ['stock', 'Stocks'], ['hist', 'Ventes']]
  const [t, setT] = useState(onglets[0][0])
  const vue = { accueil: Accueil, vendre: Vendre, stock: MonStock, reception: Reception, hist: Historique, central: Central, gestion: Gestion, articles: Articles, equipe: Equipe, comptes: Comptes, prix: Prix, partages: StocksPartages, versements: Versements, activite: Activite, catalogue: Catalogue }[t]
  const V = vue
  const att = s.outbox.filter((o) => o.statut === 'attente').length; const rej = s.outbox.filter((o) => o.statut === 'rejetee').length
  const ROLE = { vendeur: 'Vendeur', gerante: 'Gérante', proprietaire: 'Propriétaire' }
  const recep = mouvementsEnAttenteReception(s).filter((m) => mesStocks(s).some((x) => x.id === m.stock_dest)).length
  const aValider = role === 'vendeur' ? 0 : s.versements.filter((v) => v.statut === 'en_attente' && v.vendeur_id !== s.profil.id).length
  const badges = { reception: recep, hist: rej, versements: aValider }
  const icones = { accueil: 'accueil', vendre: 'vendre', stock: 'stock', reception: 'reception', hist: 'hist', central: 'central', gestion: 'gestion', articles: 'articles', equipe: 'equipe', comptes: 'comptes', prix: 'prix', partages: 'partages', versements: 'prix', activite: 'hist', catalogue: 'articles' }
  return <>
    <header>
      <div className="marque"><div className="sceau">{(s.profil.prenom || '?')[0].toUpperCase()}</div><div><b>ObObazaR</b><small>{s.profil.prenom} {s.profil.nom} · {ROLE[role]}</small></div></div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span className="etat-reseau"><span className={'point' + (s.enLigne ? '' : ' hors')} />{s.enLigne ? (s.synchro ? 'Envoi…' : 'En ligne') : 'Hors ligne'}</span>
        <button className="quitter" onClick={async () => { sessionStorage.removeItem('trace'); await supabase.auth.signOut(); await viderLocal() }}>Quitter</button>
      </div>
    </header>
    {!s.enLigne && <div className="bandeau hors">Hors ligne : {att} opération(s) en attente, envoi automatique au retour du réseau.</div>}
    {s.enLigne && att > 0 && <div className="bandeau sync">{s.synchro ? 'Envoi en cours…' : `${att} opération(s) à envoyer`}</div>}
    {rej > 0 && <div className="bandeau err">{rej} opération(s) refusée(s) : voir l’historique.</div>}
    <main><div className="page" key={t}><V s={s} /></div></main>
    <nav>{onglets.map(([k, l]) => <button key={k} className={t === k ? 'actif' : ''} onClick={() => setT(k)}><Icone nom={icones[k]} />{l}{badges[k] > 0 && <span className="pastille-nav">{badges[k]}</span>}</button>)}</nav>
    <Toast />
  </>
}

export default function App() {
  const s = useEtat(); const [session, setSession] = useState(undefined)
  const statut = s?.profil?.statut
  useEffect(() => { if (statut === 'valide' && !sessionStorage.getItem('trace')) { sessionStorage.setItem('trace', '1'); supabase.rpc('tracer', { p_action: 'connexion' }).then(() => {}, () => {}) } }, [statut])
  useEffect(() => {
    charger().then(() => {
      demarrer()
      supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (data.session) { rafraichir(); synchroniser() } })
      supabase.auth.onAuthStateChange((_e, sess) => { setSession(sess); if (sess) { rafraichir(); synchroniser() } })
    })
  }, [])
  if (!s || session === undefined) return <div className="centre">Chargement…</div>
  if (!session) return <Connexion />
  if (!s.profil) return <div className="centre"><div className="carte">{s.enLigne ? 'Chargement du profil…' : 'Connectez-vous une première fois avec du réseau.'}</div></div>
  if (s.profil.statut === 'en_attente') return <div className="centre"><div className="carte"><h3>Compte en attente de validation</h3><p>Le propriétaire doit valider votre compte. Revenez plus tard.</p><button onClick={rafraichir}>Actualiser</button> <button className="sec" onClick={() => supabase.auth.signOut()}>Quitter</button></div></div>
  if (s.profil.statut === 'desactive') return <div className="centre"><div className="carte">Ce compte est désactivé.</div></div>
  return <Application s={s} />
}
