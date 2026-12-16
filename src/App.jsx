import React, { useEffect, useRef, useState } from 'react'
import { supabase, connexion, inscription, uuid } from './supabase'
import { abonner, charger, demarrer, rafraichir, synchroniser, viderLocal, ajouterOp, ecarterOp, soldeLocal, mouvementsEnAttenteReception } from './store'
import { fcfa, nb, dateCourte, periodes, kpis, fenetres, caEntre, sept_jours, urlRecu, filtrer, categoriesDe, jourLong, cleJour } from './util'
import { Icone, useCompteur, Toast, notifier, BoutonAction, Vide, Filtre, PhotoCarree, Feuille, useConfirmation, Pas } from './ui'
import { empiler, depiler } from './retour'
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

// Règle : tout le stock appartient à la gérante (son stock individuel) ; elle le redistribue aux vendeurs.
const stockGerante = (s) => { const g = s.profils.find((p) => p.role === 'gerante' && p.statut === 'valide'); const ids = g ? s.membres.filter((m) => m.user_id === g.id).map((m) => m.stock_id) : []; return s.stocks.find((x) => x.type === 'individuel' && ids.includes(x.id)) || s.stocks.find((x) => x.type === 'central') }

/* ---------- Vendeur ---------- */
function Accueil({ s, aller }) {
  const mes = mesStocks(s).map((x) => x.id)
  const ventes = s.ventes.filter((v) => s.profil.role !== 'vendeur' || mes.includes(v.stock_id) || v.vendeur_id === s.profil.id)
  return <>
    <Kpis ventes={s.profil.role === 'vendeur' ? s.ventes.filter((v) => v.vendeur_id === s.profil.id) : ventes} titre="Mes ventes" />
  </>
}
function MesVentes({ s, aller }) { return <><Accueil s={s} aller={aller} /><Historique s={s} /></> }
function MonStock({ s, aller }) {
  const [rech, setRech] = useState(''); const [cat, setCat] = useState('')
  const stocks = mesStocks(s)
  const actifs = s.articles.filter((a) => a.actif)
  const lignes = (st) => filtrer(actifs, rech, cat).map((a) => ({ a, q: soldeLocal(s, st.id, a.id) })).filter((x) => x.q !== 0).sort((x, y) => x.q - y.q)
  if (!stocks.length) return <div className="carte"><Vide icone="stock" titre="Aucun stock attribué" texte="Le propriétaire doit d’abord valider votre compte et vous attribuer un stock." /></div>
  const filtre = rech || cat
  const attente = mouvementsEnAttenteReception(s).filter((m) => stocks.some((x) => x.id === m.stock_dest))
  return <>
    {attente.length > 0 && <button className="bandeau-action" onClick={() => aller('reception')}>{attente.length} réception(s) à confirmer — toucher pour ouvrir</button>}
    <Filtre q={rech} setQ={setRech} cat={cat} setCat={setCat} categories={categoriesDe(actifs)} />
    {stocks.map((st) => { const l = lignes(st); const pieces = l.reduce((t, x) => t + x.q, 0)
      return <div className="carte" key={st.id}><h3>{st.nom}</h3>
        {l.length > 0 && <small style={{ display: 'block', margin: '-6px 0 10px', color: 'var(--gris)', fontWeight: 600 }}>{l.length} référence(s) · {pieces} pièce(s) · les plus bas en premier</small>}
        {l.map(({ a, q }) => <div className="ligne" key={a.id} style={{ alignItems: 'center' }}><Photo a={a} /><span style={{ flex: 1 }}>{a.reference}<small>{a.designation}</small></span><span className={'qte ' + (q <= 0 ? 'zero' : q <= 3 ? 'bas' : '')}>{q}</span></div>)}
        {!l.length && (filtre
          ? <Vide icone="recherche" titre="Aucun résultat" texte="Essayez un autre mot ou choisissez « Tout »." />
          : <Vide icone="stock" titre="Ce stock est vide" texte="Demandez à la gérante de vous distribuer des articles. Ils apparaîtront ici après votre confirmation de réception." />)}
      </div> })}
    {s.profil.role === 'vendeur' && <button type="button" className="sec" style={{ width: '100%' }} onClick={() => aller('catalogue')}>Voir tout le catalogue</button>}
  </>
}
const Coche = () => <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
function Vendre({ s, aller }) {
  const stocks = stocksVente(s)
  const [stock, setStock] = useState(stocks[0]?.id || '')
  const [art, setArt] = useState(''); const [q, setQ] = useState('1'); const [prix, setPrix] = useState('')
  const [cn, setCn] = useState(''); const [ct, setCt] = useState(''); const [cv, setCv] = useState(''); const [client, setClient] = useState(false)
  const [msg, setMsg] = useState(null); const [rech, setRech] = useState(''); const [cat, setCat] = useState('')
  const [fait, setFait] = useState(null)
  const a = s.articles.find((x) => x.id === art)
  const dispo = s.articles.filter((x) => x.actif && x.prix_minimum != null && soldeLocal(s, stock, x.id) > 0)
  // Les articles que la personne vend le plus souvent viennent en premier.
  const compte = {}; s.ventes.forEach((v) => { if (v.vendeur_id === s.profil.id) compte[v.article_id] = (compte[v.article_id] || 0) + v.quantite })
  const tries = [...filtrer(dispo, rech, cat)].sort((x, y) => (compte[y.id] || 0) - (compte[x.id] || 0) || (x.reference < y.reference ? -1 : 1))
  useEffect(() => { if (a) { setPrix(String(a.prix_minimum)); setQ('1'); setMsg(null) } }, [art])
  useEffect(() => { if (!stock && stocks[0]) setStock(stocks[0].id) }, [stocks.length])
  const mes = mesStocks(s).map((x) => x.id)
  const att = mouvementsEnAttenteReception(s).filter((m) => mes.includes(m.stock_dest))
  const auj = cleJour(new Date().toISOString())
  const duJour = s.ventes.filter((v) => v.vendeur_id === s.profil.id && cleJour(v.vendu_le) === auj)
  if (!stocks.length) return <><div className="carte"><Vide icone="vendre" titre="Aucun stock pour vendre" texte="Aucun stock ne vous est attribué pour le moment. Prévenez le propriétaire." /></div></>
  const max = a ? soldeLocal(s, stock, a.id) : 0
  const libelle = a ? `${a.reference} · ${a.designation}` : ''
  const fermer = () => { setArt(''); setClient(false); setCn(''); setCt(''); setCv(''); setMsg(null) }

  async function enregistrer(e) {
    e?.preventDefault(); setMsg(null)
    if (!(Number(prix) >= Number(a.prix_minimum))) return setMsg({ ok: false, t: `Le prix ne peut pas être sous ${fcfa(a.prix_minimum)}` })
    if (!(Number(q) >= 1) || Number(q) > max) return setMsg({ ok: false, t: `Quantité impossible : il en reste ${max}` })
    const total = Number(q) * Number(prix)
    await ajouterOp('vente', { p_stock: stock, p_article: art, p_quantite: Number(q), p_prix: Number(prix), p_client_nom: cn || null, p_client_telephone: ct || null, p_client_ville: cv || null, p_vendu_le: new Date().toISOString() })
    notifier('Vente enregistrée · ' + fcfa(total))
    if (ct) setFait({ total, qte: Number(q), article: libelle, nom: cn, tel: ct, hors: !navigator.onLine })
    fermer(); setRech('')
  }

  if (fait) return <div className="carte succes">
    <div className="gros-coche"><Coche /></div>
    <h3>Vente enregistrée</h3>
    <p style={{ margin: '4px 0 0', color: 'var(--gris)', fontWeight: 600 }}>{fait.qte} × {fait.article}</p>
    <div className="gros" style={{ color: 'var(--encre)', marginTop: 8 }}>{Math.round(fait.total).toLocaleString('fr-FR')}<small>FCFA</small></div>
    {fait.hors && <div className="msg" style={{ background: '#fff4d6', color: '#8a5a00' }}>Enregistrée sur le téléphone : envoi automatique au retour du réseau.</div>}
    <div className="actions">
      <a className="btn-wa" target="_blank" rel="noreferrer" href={urlRecu({ tel: fait.tel, nom: fait.nom, qte: fait.qte, article: fait.article, total: fait.total })}><Icone nom="wa" />Envoyer le reçu à {fait.nom || 'ce client'}</a>
      <button className="or" onClick={() => setFait(null)}>Vendre autre chose</button>
    </div></div>

  return <>
    {att.length > 0 && <button className="bandeau-action" onClick={() => aller('reception')}>{att.length} réception(s) à confirmer — toucher pour ouvrir</button>}
    <div className="resume-jour"><span>Aujourd’hui</span><b>{duJour.length} vente(s)</b><b>{fcfa(duJour.reduce((n, v) => n + v.quantite * Number(v.prix_unitaire), 0))}</b></div>
    <div className="carte">
      <h3>Que vendez-vous ?</h3>
      <small className="aide">Touchez l’article vendu.</small>
      {stocks.length > 1 && <div className="chips" style={{ marginTop: 8 }}>{stocks.map((x) =>
        <button type="button" key={x.id} className={'chip' + (stock === x.id ? ' actif' : '')} onClick={() => { setStock(x.id); fermer() }}>{x.nom}</button>)}</div>}
      <div style={{ marginTop: 10 }}><Filtre q={rech} setQ={setRech} cat={cat} setCat={setCat} categories={categoriesDe(dispo)} placeholder="Chercher un article…" /></div>
      <div className="grille-art">{tries.map((x) => <button type="button" className="carte-art" key={x.id} onClick={() => setArt(x.id)}>
        <PhotoCarree a={x} /><span className={'qte ' + (soldeLocal(s, stock, x.id) <= 3 ? 'bas' : '')}>{soldeLocal(s, stock, x.id)}</span>
        <span>{x.designation || x.reference}</span><small>{fcfa(x.prix_minimum)}</small></button>)}</div>
      {!dispo.length && <Vide icone="stock" titre="Rien à vendre pour le moment" texte="Votre stock est vide, ou les prix ne sont pas encore fixés. Demandez des articles à la gérante." />}
      {dispo.length > 0 && !tries.length && <Vide icone="recherche" titre="Aucun résultat" texte="Essayez un autre mot ou choisissez « Tout »." />}
    </div>
    {a && <Feuille titre="Vendre" fermer={fermer}>
      <form onSubmit={(e) => e.preventDefault()}>
        <div className="choisi"><Photo a={a} taille={64} /><div className="corps">{a.designation || a.reference}<small>{a.reference} · il en reste {max}</small></div></div>
        <label>Combien d’exemplaires ?</label><Pas valeur={q} setValeur={setQ} min={1} max={max} />
        <label>Prix de vente (une pièce)</label>
        <input className="prix-grand" type="number" inputMode="numeric" min={a.prix_minimum} value={prix} onChange={(e) => setPrix(e.target.value)} required />
        <div className="chips" style={{ marginTop: 8 }}>
          <button type="button" className="chip" onClick={() => setPrix(String(a.prix_minimum))}>Prix de base {fcfa(a.prix_minimum)}</button>
          <button type="button" className="chip" onClick={() => setPrix(String(Number(prix || a.prix_minimum) + 500))}>+ 500</button>
          <button type="button" className="chip" onClick={() => setPrix(String(Number(prix || a.prix_minimum) + 1000))}>+ 1 000</button>
        </div>
        {!client
          ? <button type="button" className="lien-client" onClick={() => setClient(true)}>+ Ajouter le client (pour envoyer le reçu WhatsApp)</button>
          : <div className="bloc-client">
              <input placeholder="Nom du client" value={cn} onChange={(e) => setCn(e.target.value)} />
              <input type="tel" inputMode="tel" placeholder="Téléphone (reçu WhatsApp)" value={ct} onChange={(e) => setCt(e.target.value)} />
              <input placeholder="Ville (facultatif)" value={cv} onChange={(e) => setCv(e.target.value)} />
            </div>}
        <div className="total"><span>Total à encaisser</span><b>{fcfa((Number(q) || 0) * (Number(prix) || 0))}</b></div>
        {msg && <div className={'msg ' + (msg.ok ? 'ok' : 'ko')}>{msg.t}</div>}
        <BoutonAction className="or gros-bouton" style={{ width: '100%' }} onClick={enregistrer}>Enregistrer la vente</BoutonAction>
      </form>
    </Feuille>}
  </>
}
function Reception({ s }) {
  const mes = mesStocks(s).map((x) => x.id)
  const liste = mouvementsEnAttenteReception(s).filter((m) => mes.includes(m.stock_dest))
  const [vals, setVals] = useState({})
  if (!liste.length) return <div className="carte"><Vide icone="reception" titre="Aucune réception en attente" texte="Quand la gérante vous envoie des articles, ils s’affichent ici : vous confirmez ce que vous avez réellement reçu." /></div>
  const recu = (m) => vals[m.id] ?? String(m.quantite)
  const ecarts = liste.filter((m) => Number(recu(m)) !== m.quantite).length
  const confirmer = async (ms) => {
    for (const m of ms) await ajouterOp('reception', { p_mouvement: m.id, p_quantite_recue: Number(recu(m)) })
    notifier(ms.length > 1 ? ms.length + ' réceptions confirmées' : 'Réception confirmée')
  }
  return <div className="carte"><h3>Réceptions à confirmer ({liste.length})</h3>
    {liste.map((m) => <div className="ligne-rec" key={m.id}>
      <div className="haut"><Photo a={s.articles.find((x) => x.id === m.article_id)} taille={52} />
        <div className="corps">{nomArt(s, m.article_id)}<small>{m.quantite} envoyé(s) vers {nomStock(s, m.stock_dest)} · {dateCourte(m.saisi_le)}</small></div></div>
      <div className="bas"><span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gris)' }}>Reçu</span>
        <Pas valeur={recu(m)} setValeur={(v) => setVals({ ...vals, [m.id]: v })} min={0} max={m.quantite} />
        {liste.length > 1 && <BoutonAction className="pet" onClick={() => confirmer([m])} texte="…">OK</BoutonAction>}</div>
    </div>)}
    {ecarts > 0 && <small style={{ display: 'block', color: '#8a5a00', fontWeight: 600, marginBottom: 8 }}>{ecarts} ligne(s) avec une quantité différente : un écart sera signalé à la gérante.</small>}
    <BoutonAction className="or" style={{ width: '100%', marginTop: 8 }} onClick={() => confirmer(liste)}>{liste.length > 1 ? `Tout confirmer (${liste.length})` : 'Confirmer la réception'}</BoutonAction>
  </div>
}
const PERIODES = [['auj', 'Aujourd’hui'], ['7j', '7 jours'], ['mois', 'Ce mois'], ['tout', 'Tout']]
function Historique({ s }) {
  const [per, setPer] = useState('7j'); const [rech, setRech] = useState('')
  const ops = [...s.outbox].reverse()
  const mes = mesStocks(s).map((x) => x.id)
  const j = new Date(); j.setHours(0, 0, 0, 0)
  const depuis = per === 'auj' ? j : per === '7j' ? new Date(j.getFullYear(), j.getMonth(), j.getDate() - 6) : per === 'mois' ? new Date(j.getFullYear(), j.getMonth(), 1) : new Date(0)
  const mot = rech.trim().toLowerCase()
  const toutes = s.ventes.filter((v) => s.profil.role !== 'vendeur' ? true : v.vendeur_id === s.profil.id || mes.includes(v.stock_id))
  const ventes = toutes.filter((v) => new Date(v.vendu_le) >= depuis && (!mot || `${nomArt(s, v.article_id)} ${v.client_nom || ''} ${v.client_telephone || ''} ${nomPers(s, v.vendeur_id)}`.toLowerCase().includes(mot)))
    .sort((x, y) => (x.vendu_le < y.vendu_le ? 1 : -1)).slice(0, 300)
  const jours = []
  ventes.forEach((v) => { const k = cleJour(v.vendu_le); let g = jours[jours.length - 1]; if (!g || g.k !== k) { g = { k, label: jourLong(v.vendu_le), items: [], ca: 0 }; jours.push(g) } g.items.push(v); g.ca += v.quantite * Number(v.prix_unitaire) })
  return <>
    {ops.length > 0 && <div className="carte"><h3>À synchroniser</h3>{ops.map((o) => <div className="ligne" key={o.id}>
      <span>{o.kind === 'vente' ? `Vente · ${nomArt(s, o.args.p_article)} × ${o.args.p_quantite}` : ({ reception: 'Confirmation de réception', versement: `Versement · ${fcfa(o.args.p_montant)}`, sortie: 'Sortie de stock', retour: 'Retour en stock' }[o.kind] || o.kind)}<small>{dateCourte(o.cree)}{o.erreur ? ' — ' + o.erreur : ''}</small></span>
      <span>{o.statut === 'rejetee' ? <button className="pet dng" onClick={() => ecarterOp(o.id)}>Écarter</button> : <span className="pastille att">en attente</span>}</span></div>)}</div>}
    <div className="filtre">
      <div className="champ-recherche"><Icone nom="recherche" /><input type="search" aria-label="Rechercher une vente" placeholder="Client, téléphone, article…" value={rech} onChange={(e) => setRech(e.target.value)} /></div>
      <div className="chips">{PERIODES.map(([k, l]) => <button type="button" key={k} className={'chip' + (per === k ? ' actif' : '')} onClick={() => setPer(k)}>{l}</button>)}</div>
    </div>
    <div className="carte"><h3>Ventes ({ventes.length})</h3>
      {jours.map((g) => <React.Fragment key={g.k}>
        <div className="jour"><span>{g.label}</span><small>{g.items.length} vente(s) · {fcfa(g.ca)}</small></div>
        {g.items.map((v) => <div className="ligne" key={v.id} style={{ flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 0 }}>{nomArt(s, v.article_id)} × {v.quantite}<small>{new Date(v.vendu_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {nomPers(s, v.vendeur_id)}{v.client_nom ? ' · ' + v.client_nom : ''}</small></span>
          <b style={{ whiteSpace: 'nowrap' }}>{fcfa(v.quantite * v.prix_unitaire)}</b>
          {v.client_telephone && <a className="btn-wa petit" style={{ flexBasis: '100%', marginTop: 0 }} target="_blank" rel="noreferrer" href={urlRecu({ tel: v.client_telephone, nom: v.client_nom, qte: v.quantite, article: nomArt(s, v.article_id), total: v.quantite * v.prix_unitaire })}><Icone nom="wa" />Envoyer le reçu{v.client_nom ? ' à ' + v.client_nom : ''}</a>}</div>)}
      </React.Fragment>)}
      {!ventes.length && (toutes.length
        ? <Vide icone="recherche" titre="Aucune vente ici" texte="Aucune vente ne correspond à cette période ou à cette recherche. Essayez « Tout »." />
        : <Vide icone="hist" titre="Pas encore de ventes" texte="Vos ventes apparaîtront ici, jour par jour, dès la première vente enregistrée dans « Vendre »." />)}
    </div></>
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
  const [rech, setRech] = useState(''); const [cat, setCat] = useState(''); const [conf, demander] = useConfirmation()
  const central = stockGerante(s)
  const autres = s.stocks.filter((x) => x.type !== 'central' && x.id !== central?.id)
  const src = mode === 'reprendre' ? dest : central?.id
  const dispo = art && src ? soldeLocal(s, src, art) : null
  const actifs = s.articles.filter((a) => a.actif)
  const choix = filtrer(actifs, rech, cat)
  const a = s.articles.find((x) => x.id === art)
  const VERBE = { distribuer: 'Distribuer', reprendre: 'Reprendre', entree: 'Enregistrer l’entrée', ajuster: 'Appliquer l’ajustement' }
  async function agir() {
    const base = { p_article: art, p_quantite: Number(q), p_note: note || null }
    let ok
    if (mode === 'entree') ok = await appel('enregistrer_entree', base, 'Entrée enregistrée')
    if (mode === 'distribuer') ok = await appel('distribuer', { ...base, p_stock_dest: dest }, 'Distribution envoyée (en transit)')
    if (mode === 'reprendre') ok = await appel('reprendre', { ...base, p_stock_source: dest }, 'Reprise enregistrée')
    if (mode === 'ajuster') ok = await appel('ajuster', { p_stock: dest || central.id, p_article: art, p_delta: Number(q), p_note: note || 'ajustement' }, 'Ajustement enregistré')
    if (ok) { setQ(1); setNote('') }
  }
  function go(e) {
    e.preventDefault()
    const nomD = s.stocks.find((x) => x.id === dest)?.nom
    demander({
      titre: VERBE[mode] + ' ?',
      lignes: [['Article', a ? `${a.reference} · ${a.designation}` : '—'],
        mode === 'ajuster' ? ['Écart', (Number(q) > 0 ? '+' : '') + q] : ['Quantité', String(q)],
        ...(mode === 'distribuer' ? [['Vers', nomD || '—'], ['État', 'en transit jusqu’à la réception']] : []),
        ...(mode === 'reprendre' ? [['Depuis', nomD || '—'], ['Vers', central?.nom || 'stock de la gérante']] : []),
        ...(mode === 'entree' ? [['Vers', central?.nom || 'stock de la gérante']] : []),
        ...(mode === 'ajuster' ? [['Stock', nomD || central?.nom || '—']] : []),
        ...(note ? [['Note', note]] : [])],
      bouton: VERBE[mode], ok: agir
    })
  }
  return <><div className="carte"><h3>Gestion du stock</h3>
    <div className="onglets">{[['distribuer', 'Distribuer'], ['reprendre', 'Reprendre'], ['entree', 'Entrée'], ...(s.profil.role === 'proprietaire' ? [['ajuster', 'Ajuster']] : [])].map(([k, l]) =>
      <button key={k} className={mode === k ? 'actif' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
    <form onSubmit={go}>
      <label>Article</label>
      <Filtre q={rech} setQ={setRech} cat={cat} setCat={setCat} categories={categoriesDe(actifs)} placeholder="Chercher l’article…" />
      <select value={art} onChange={(e) => setArt(e.target.value)} required><option value="">— choisir ({choix.length}) —</option>
        {choix.map((x) => <option key={x.id} value={x.id}>{x.reference} · {x.designation}</option>)}</select>
      {mode !== 'entree' && <><label>{mode === 'reprendre' ? 'Reprendre depuis' : mode === 'ajuster' ? 'Stock concerné' : 'Distribuer vers'}</label>
        <select value={dest} onChange={(e) => setDest(e.target.value)} required><option value="">— choisir —</option>
          {(mode === 'ajuster' ? s.stocks : autres).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></>}
      <label>{mode === 'ajuster' ? 'Écart (+ ou −)' : 'Quantité'}{dispo !== null && mode !== 'ajuster' ? ` (disponible : ${dispo})` : ''}</label>
      {mode === 'ajuster'
        ? <input type="number" inputMode="numeric" value={q} onChange={(e) => setQ(e.target.value)} required />
        : <Pas valeur={String(q)} setValeur={setQ} min={1} max={mode === 'entree' ? 99999 : Math.max(1, dispo ?? 99999)} />}
      <label>Note (facultatif)</label><input value={note} onChange={(e) => setNote(e.target.value)} />
      {msg && <div className={'msg ' + (msg.ok ? 'ok' : 'ko')}>{msg.t}</div>}
      <p><button style={{ width: '100%' }}>Vérifier</button></p>
    </form></div>{conf}</>
}
function Central({ s }) {
  const [rech, setRech] = useState(''); const [cat, setCat] = useState('')
  const central = stockGerante(s)
  const transit = s.mouvements.filter((m) => m.statut === 'en_transit'); const ecarts = s.mouvements.filter((m) => m.statut === 'ecart')
  const qte = (a) => s.soldes.find((x) => x.stock_id === central?.id && x.article_id === a.id)?.quantite || 0
  const enStock = s.articles.filter((a) => qte(a))
  const pieces = enStock.reduce((t, a) => t + qte(a), 0)
  const liste = filtrer(enStock, rech, cat)
  return <>
    <div className="grille">
      <div className="kpi"><span>Références</span><b>{nb(enStock.length)}</b></div>
      <div className="kpi"><span>Pièces</span><b>{nb(pieces)}</b></div>
      <div className="kpi"><span>En transit</span><b>{nb(transit.length)}</b></div>
    </div>
    <Filtre q={rech} setQ={setRech} cat={cat} setCat={setCat} categories={categoriesDe(enStock)} />
    <div className="carte"><h3>{central?.nom}</h3>
      {liste.map((a) => { const q = qte(a); return <div className="ligne" key={a.id} style={{ alignItems: 'center' }}><Photo a={a} /><span style={{ flex: 1 }}>{a.reference}<small>{a.designation} · {a.categorie}</small></span><span className={'qte ' + (q <= 3 ? 'bas' : '')}>{q}</span></div> })}
      {!liste.length && (enStock.length
        ? <Vide icone="recherche" titre="Aucun résultat" texte="Essayez un autre mot ou choisissez « Tout »." />
        : <Vide icone="central" titre="Le stock est vide" texte="Ajoutez des articles dans « Gestion » (Entrée) quand une commande arrive." />)}</div>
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
  const [roles, setRoles] = useState({}); const [conf, demander] = useConfirmation()
  const att = s.profils.filter((p) => p.statut === 'en_attente')
  const valider = (p) => supabase.rpc('valider_compte', { p_user: p.id, p_role: roles[p.id] || 'vendeur' }).then(({ error }) => { if (error) notifier(error.message); else rafraichir() })
  const desactiver = (p) => demander({ titre: `Désactiver ${p.prenom} ${p.nom} ?`, entete: <p style={{ margin: '0 0 8px', color: 'var(--gris)' }}>Cette personne ne pourra plus se connecter. Son historique est conservé.</p>, bouton: 'Désactiver', danger: true, annuler: 'Garder', ok: () => supabase.from('profiles').update({ statut: 'desactive' }).eq('id', p.id).then(rafraichir) })
  return <>
    <div className="carte"><h3>Comptes à valider ({att.length})</h3>{att.map((p) => <div className="ligne" key={p.id}>
      <span>{p.prenom} {p.nom}<small>{p.telephone}</small></span>
      <span><select style={{ width: 'auto', padding: 6 }} value={roles[p.id] || 'vendeur'} onChange={(e) => setRoles({ ...roles, [p.id]: e.target.value })}><option value="vendeur">Vendeur</option><option value="gerante">Gérante</option></select>{' '}
        <BoutonAction className="pet" texte="…" onClick={() => valider(p)}>Valider</BoutonAction></span></div>)}{!att.length && <Vide icone="comptes" titre="Aucune demande en attente" texte="Quand quelqu’un crée un compte, il apparaît ici pour que vous le validiez." />}</div>
    <div className="carte"><h3>Équipe</h3>{s.profils.filter((p) => p.statut !== 'en_attente').map((p) => <div className="ligne" key={p.id}>
      <span>{p.prenom} {p.nom}<small>{p.telephone} · {p.role}</small></span>
      {p.statut === 'valide' && p.role !== 'proprietaire' ? <button className="pet dng" onClick={() => desactiver(p)}>Désactiver</button> : <span className="pastille">{p.statut}</span>}</div>)}</div>
    {conf}
  </>
}
function Prix({ s }) {
  const [v, setV] = useState({})
  const cout = (id) => s.couts.find((c) => c.article_id === id)
  const sauver = async (a) => {
    const { error } = await supabase.from('articles').update({ prix_minimum: Number(v[a.id]) }).eq('id', a.id)
    if (error) notifier(error.message); else { setV({ ...v, [a.id]: undefined }); rafraichir() }
  }
  return <div className="carte"><h3>Prix minimum de vente</h3>{s.articles.map((a) => <div className="ligne" key={a.id}>
    <span>{a.reference}<small>{a.designation} · coût {cout(a.id) ? fcfa(cout(a.id).cout_achat) : '—'}</small></span>
    <span style={{ display: 'flex', gap: 6 }}><input style={{ width: 100, padding: 6 }} type="number" placeholder={a.prix_minimum ?? 'non fixé'} value={v[a.id] ?? ''} onChange={(e) => setV({ ...v, [a.id]: e.target.value })} />
      <BoutonAction className="pet" texte="…" disabled={!v[a.id]} onClick={() => sauver(a)}>OK</BoutonAction></span></div>)}</div>
}
function StocksPartages({ s }) {
  const [nom, setNom] = useState('')
  const vendeurs = s.profils.filter((p) => p.role === 'vendeur' && p.statut === 'valide')
  const creer = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('stocks').insert({ nom, type: 'partage' })
    if (error) notifier(error.message); else { setNom(''); rafraichir() }
  }
  const basculer = async (st, uid, dedans) => {
    const q = dedans ? supabase.from('stock_membres').delete().eq('stock_id', st.id).eq('user_id', uid) : supabase.from('stock_membres').insert({ stock_id: st.id, user_id: uid })
    const { error } = await q; if (error) notifier(error.message); else rafraichir()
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
// Cinq entrées au maximum dans le dock ; le reste est regroupé dans « Plus ».
const ORGANISATION = {
  vendeur: { dock: ['vendre', 'stock', 'accueil', 'versements'], plus: [] },
  gerante: { dock: ['vendre', 'central', 'versements', 'gestion'], plus: ['articles', 'equipe', 'activite', 'stock', 'reception', 'hist'] },
  proprietaire: { dock: ['equipe', 'central', 'versements', 'gestion'], plus: ['activite', 'articles', 'comptes', 'prix', 'partages', 'stock', 'hist'] }
}
const LIBELLES = (role) => ({
  accueil: 'Mes ventes', vendre: 'Vendre', stock: role === 'vendeur' ? 'Mon stock' : 'Stocks', versements: role === 'vendeur' ? 'Versement' : 'Versements',
  catalogue: 'Catalogue', reception: 'Réception', hist: role === 'vendeur' ? 'Historique' : 'Ventes', central: role === 'vendeur' ? 'Stock' : 'Stock', gestion: 'Gestion',
  articles: 'Articles', equipe: role === 'gerante' ? 'Équipe' : 'Tableau', activite: 'Activité', comptes: 'Comptes', prix: 'Prix', partages: 'Partagés'
})
const VUES = { accueil: MesVentes, vendre: Vendre, stock: MonStock, reception: Reception, hist: Historique, central: Central, gestion: Gestion, articles: Articles, equipe: Equipe, comptes: Comptes, prix: Prix, partages: StocksPartages, versements: Versements, activite: Activite, catalogue: Catalogue }

function Application({ s }) {
  const role = s.profil.role
  const org = ORGANISATION[role]; const lib = LIBELLES(role)
  const premier = org.dock[0]
  const [t, setT] = useState(premier); const [plus, setPlus] = useState(false)
  const entree = useRef(null)
  const V = VUES[t]

  // Le bouton retour du téléphone revient à l'écran précédent (puis au premier onglet) avant de quitter.
  useEffect(() => {
    if (t === premier) { if (entree.current) { depiler(entree.current); entree.current = null } }
    else if (!entree.current) entree.current = empiler(() => { entree.current = null; setT(premier) })
  }, [t])
  const aller = (k) => { setPlus(false); setT(k); window.scrollTo({ top: 0 }) }

  // L'en-tête se range quand on descend dans une liste et revient quand on remonte.
  useEffect(() => {
    let dernier = window.scrollY
    const f = () => {
      const y = window.scrollY; const h = document.querySelector('header'); if (!h) return
      if (y > dernier + 8 && y > 90) h.classList.add('cache'); else if (y < dernier - 8 || y < 40) h.classList.remove('cache')
      dernier = y
    }
    window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f)
  }, [])
  useEffect(() => { document.querySelector('header')?.classList.remove('cache') }, [t])

  const att = s.outbox.filter((o) => o.statut === 'attente').length; const rej = s.outbox.filter((o) => o.statut === 'rejetee').length
  const ROLE = { vendeur: 'Vendeur', gerante: 'Gérante', proprietaire: 'Propriétaire' }
  const recep = mouvementsEnAttenteReception(s).filter((m) => mesStocks(s).some((x) => x.id === m.stock_dest)).length
  const aValider = role === 'vendeur' ? 0 : s.versements.filter((v) => v.statut === 'en_attente' && v.vendeur_id !== s.profil.id).length
  const badges = { reception: recep, hist: rej, versements: aValider }
  const badgePlus = org.plus.reduce((n, k) => n + (badges[k] || 0), 0)
  const icones = { accueil: 'accueil', vendre: 'vendre', stock: 'stock', reception: 'reception', hist: 'hist', central: 'central', gestion: 'gestion', articles: 'articles', equipe: 'equipe', comptes: 'comptes', prix: 'prix', partages: 'partages', versements: 'prix', activite: 'activite', catalogue: 'articles' }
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
    <main><div className="page" key={t}><V s={s} aller={aller} /></div></main>
    <nav>
      {org.dock.map((k) => <button key={k} className={t === k ? 'actif' : ''} onClick={() => aller(k)}><Icone nom={icones[k]} /><span className="lib">{lib[k]}</span>{badges[k] > 0 && <span className="pastille-nav">{badges[k]}</span>}</button>)}
      {org.plus.length > 0 && <button className={org.plus.includes(t) ? 'actif' : ''} onClick={() => setPlus(true)} aria-haspopup="dialog"><Icone nom="plus" /><span className="lib">{org.plus.includes(t) ? lib[t] : 'Plus'}</span>{badgePlus > 0 && <span className="pastille-nav">{badgePlus}</span>}</button>}
    </nav>
    {plus && <Feuille titre="Plus" fermer={() => setPlus(false)}>
      <div className="tuiles">{org.plus.map((k) => <button key={k} className={'tuile' + (t === k ? ' actif' : '')} onClick={() => aller(k)}><Icone nom={icones[k]} />{lib[k]}{badges[k] > 0 && <span className="pastille-nav">{badges[k]}</span>}</button>)}</div>
    </Feuille>}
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
