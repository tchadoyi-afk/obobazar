import React, { useState } from 'react'
import { supabase, uuid } from './supabase'
import { rafraichir, ajouterOp } from './store'
import { fcfa, dateCourte } from './util'
import { notifier } from './ui'
import { Photo, reduirePhoto } from './Articles'

const MODES = { especes: 'Espèces', tmoney: 'T-Money', flooz: 'Flooz' }
const nomPers = (s, id) => { const p = s.profils.find((x) => x.id === id); return p ? `${p.prenom} ${p.nom}` : '—' }
const nomArt = (s, id) => { const a = s.articles.find((x) => x.id === id); return a ? `${a.reference} · ${a.designation || a.categorie}` : '?' }

/* ---------- Classement (visible par tous, sans commission) ---------- */
export function Classement({ s }) {
  const liste = s.classement || []
  const max = Math.max(1, ...liste.map((x) => Number(x.ca)))
  const mois = new Date().toLocaleDateString('fr-FR', { month: 'long' })
  return <div className="carte"><h3>Classement de {mois}</h3>
    {liste.map((x, i) => <div className="ligne" key={x.vendeur_id} style={{ display: 'block' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span><b>{i + 1}.</b> {x.nom}{x.vendeur_id === s.profil.id ? ' (vous)' : ''}<small>{x.nb_ventes} vente(s) · {x.pieces} article(s)</small></span>
        <b>{fcfa(x.ca)}</b></div>
      <div style={{ height: 6, borderRadius: 3, background: '#e2e8f0', marginTop: 6 }}><div style={{ height: 6, borderRadius: 3, background: i === 0 ? '#C9A24B' : '#1E3A5F', width: (Number(x.ca) / max) * 100 + '%', transition: 'width .6s' }} /></div>
    </div>)}
    {!liste.length && <small>Pas encore de ventes ce mois-ci.</small>}
  </div>
}

/* ---------- Versements ---------- */
export function Versements({ s }) {
  const role = s.profil.role
  const gestion = role !== 'vendeur'
  const moi = (s.comptes || []).find((c) => c.vendeur_id === s.profil.id)
  const [montant, setMontant] = useState(''); const [mode, setMode] = useState('especes'); const [msg, setMsg] = useState(null)
  const localAtt = s.outbox.filter((o) => o.kind === 'versement' && o.statut === 'attente')
  const mes = s.versements.filter((v) => v.vendeur_id === s.profil.id)
  const aValider = s.versements.filter((v) => v.statut === 'en_attente' && v.vendeur_id !== s.profil.id)
  const reste = moi ? Number(moi.ventes) - Number(moi.verse) - Number(moi.en_attente) - localAtt.reduce((t, o) => t + o.args.p_montant, 0) : 0

  async function verser(e) {
    e.preventDefault(); setMsg(null)
    if (Number(montant) <= 0) return setMsg({ ok: false, t: 'Montant invalide' })
    await ajouterOp('versement', { p_montant: Number(montant), p_mode: mode })
    notifier('Versement envoyé · ' + fcfa(montant) + ' (en attente de validation)'); setMontant('')
  }
  async function decider(v, ok) {
    const { error } = await supabase.rpc('valider_versement', { p_id: v.id, p_accepte: ok })
    if (error) return notifier(error.message)
    notifier(ok ? 'Versement reçu · ' + fcfa(v.montant) : 'Versement refusé'); rafraichir()
  }
  return <>
    {gestion && aValider.length > 0 && <div className="carte"><h3>Versements à valider ({aValider.length})</h3>
      {aValider.map((v) => <div className="ligne" key={v.id} style={{ display: 'block' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{nomPers(s, v.vendeur_id)}<small>{MODES[v.mode]} · {dateCourte(v.cree_le)}</small></span><b>{fcfa(v.montant)}</b></div>
        <p style={{ display: 'flex', gap: 8, margin: '8px 0 0' }}><button className="or" style={{ flex: 1 }} onClick={() => decider(v, true)}>J’ai bien reçu</button><button className="sec" onClick={() => decider(v, false)}>Refuser</button></p>
      </div>)}</div>}

    {moi && <div className="carte"><h3>Mon compte</h3>
      <div className="ligne"><span>Total de mes ventes</span><b>{fcfa(moi.ventes)}</b></div>
      <div className="ligne"><span>Versé et validé</span><b>{fcfa(moi.verse)}</b></div>
      {(Number(moi.en_attente) > 0 || localAtt.length > 0) && <div className="ligne"><span>En attente de validation</span><b>{fcfa(Number(moi.en_attente) + localAtt.reduce((t, o) => t + o.args.p_montant, 0))}</b></div>}
      <div className="total"><span>Reste à verser</span><b>{fcfa(Math.max(0, reste))}</b></div>
    </div>}

    {role !== 'proprietaire' && <form className="carte" onSubmit={verser}><h3>Faire un versement</h3>
      <label>Montant (FCFA)</label><input type="number" min="1" value={montant} onChange={(e) => setMontant(e.target.value)} required />
      <label>Mode</label>
      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>{Object.entries(MODES).map(([k, l]) => <button type="button" key={k} className={mode === k ? '' : 'sec'} style={{ flex: 1, padding: '10px 4px' }} onClick={() => setMode(k)}>{l}</button>)}</div>
      {msg && <div className={'msg ' + (msg.ok ? 'ok' : 'ko')}>{msg.t}</div>}
      <p><button className="or" style={{ width: '100%' }}>Envoyer le versement</button></p>
      <small>{role === 'gerante' ? 'Le propriétaire valide la réception de vos versements.' : 'La gérante valide la réception de votre versement.'}</small>
    </form>}

    {role !== 'proprietaire' && <div className="carte"><h3>Mes versements</h3>
      {[...localAtt.map((o) => ({ id: o.id, montant: o.args.p_montant, mode: o.args.p_mode, cree_le: o.cree, statut: 'local' })), ...mes].map((v) => <div className="ligne" key={v.id}>
        <span>{fcfa(v.montant)}<small>{MODES[v.mode]} · {dateCourte(v.cree_le)}</small></span>
        <span className={'pastille ' + (v.statut === 'valide' ? 'ok' : v.statut === 'refuse' ? 'ko' : 'att')}>{v.statut === 'valide' ? 'reçu' : v.statut === 'refuse' ? 'refusé' : v.statut === 'local' ? 'à envoyer' : 'en attente'}</span></div>)}
      {!mes.length && !localAtt.length && <small>Aucun versement</small>}</div>}

    {gestion && <div className="carte"><h3>Comptes de l’équipe</h3>
      {(s.comptes || []).filter((c) => c.vendeur_id !== s.profil.id).map((c) => {
        const du = Number(c.ventes) - Number(c.verse)
        return <div className="ligne" key={c.vendeur_id}><span>{c.prenom} {c.nom}<small>ventes {fcfa(c.ventes)} · versé {fcfa(c.verse)}{Number(c.en_attente) > 0 ? ' · à valider ' + fcfa(c.en_attente) : ''}</small></span><b className={du > 0 ? 'neg' : ''}>{fcfa(du)}</b></div>
      })}
      <small>Le montant à droite est ce que la personne doit encore verser.</small></div>}
  </>
}

/* ---------- Activité : tout ce qui se passe dans l'application ---------- */
const LIBELLE = { insert: 'a créé', update: 'a modifié', delete: 'a supprimé', connexion: 's’est connecté(e)' }
const TABLE = { articles: 'un article', article_couts: 'un coût d’achat', profiles: 'un compte', stocks: 'un stock', stock_membres: 'un membre de stock', versements: 'un versement', article_photos: 'une photo', application: '' }
export function Activite({ s }) {
  const [qui, setQui] = useState('')
  const lignes = []
  s.ventes.forEach((v) => lignes.push({ id: 'v' + v.id, at: v.vendu_le, par: v.vendeur_id, t: `a vendu ${v.quantite} × ${nomArt(s, v.article_id)}`, m: fcfa(v.quantite * v.prix_unitaire) }))
  s.mouvements.filter((m) => m.type !== 'vente').forEach((m) => lignes.push({ id: 'm' + m.id, at: m.saisi_le, par: m.auteur_id, t: `${m.type} · ${m.quantite} × ${nomArt(s, m.article_id)}`, m: m.statut === 'ecart' ? 'écart' : '' }))
  s.versements.forEach((v) => lignes.push({ id: 'r' + v.id, at: v.cree_le, par: v.vendeur_id, t: `a versé ${fcfa(v.montant)} (${MODES[v.mode]})`, m: v.statut === 'valide' ? 'reçu' : v.statut === 'refuse' ? 'refusé' : 'en attente' }))
  s.versements.filter((v) => v.valide_le).forEach((v) => lignes.push({ id: 'rv' + v.id, at: v.valide_le, par: v.valide_par, t: `a ${v.statut === 'valide' ? 'validé' : 'refusé'} le versement de ${nomPers(s, v.vendeur_id)} (${fcfa(v.montant)})`, m: '' }))
  ;(s.audit || []).forEach((a) => lignes.push({ id: 'a' + a.id, at: a.at, par: a.user_id, t: `${LIBELLE[a.action] || a.action} ${TABLE[a.table_name] ?? a.table_name}${a.table_name === 'articles' && a.details?.reference ? ' ' + (a.details.reference.apres || a.details.reference) : ''}`, m: '' }))
  const vues = lignes.filter((l) => !qui || l.par === qui).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 150)
  const gens = s.profils.filter((p) => p.statut === 'valide')
  return <>
    <div className="carte" style={{ padding: 10 }}><select aria-label="Personne" value={qui} onChange={(e) => setQui(e.target.value)}><option value="">Tout le monde</option>{gens.map((p) => <option key={p.id} value={p.id}>{p.prenom} {p.nom}</option>)}</select></div>
    <div className="carte"><h3>Activité récente</h3>
      {vues.map((l) => <div className="ligne" key={l.id}><span><b>{nomPers(s, l.par)}</b> {l.t}<small>{dateCourte(l.at)}</small></span>{l.m && <span style={{ whiteSpace: 'nowrap' }}>{l.m}</span>}</div>)}
      {!vues.length && <small>Rien à afficher</small>}
      {s.profil.role !== 'proprietaire' && <small>Les modifications de comptes et d’articles sont visibles par le propriétaire.</small>}
    </div>
  </>
}

/* ---------- Catalogue : photos enrichies par les vendeurs (3 max) ---------- */
function Fiche({ s, a, retour }) {
  const sup = (s.photos || []).filter((p) => p.article_id === a.id)
  const url = (c) => supabase.storage.from('articles').getPublicUrl(c).data.publicUrl
  const [occ, setOcc] = useState(false); const [msg, setMsg] = useState(null)
  async function ajouter(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return
    if (!navigator.onLine) return setMsg('Cette action nécessite une connexion')
    setOcc(true); setMsg(null)
    try {
      const id = uuid(); const chemin = `${a.id}/${id}.jpg`
      const blob = await reduirePhoto(f)
      const up = await supabase.storage.from('articles').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
      if (up.error) throw up.error
      const r = await supabase.from('article_photos').insert({ id, article_id: a.id, chemin })
      if (r.error) { await supabase.storage.from('articles').remove([chemin]); throw r.error }
      notifier('Photo ajoutée'); await rafraichir()
    } catch (err) { setMsg(err.message) }
    setOcc(false)
  }
  async function retirer(p) {
    if (!confirm('Retirer cette photo ?')) return
    const r = await supabase.from('article_photos').delete().eq('id', p.id)
    if (r.error) return setMsg(r.error.message)
    await supabase.storage.from('articles').remove([p.chemin]); rafraichir()
  }
  const texte = `${a.designation}${a.description ? ' — ' + a.description : ''}`
  return <>
    <div className="carte"><button className="sec" onClick={retour}>← Catalogue</button>
      <h3 style={{ marginTop: 12 }}>{a.reference} · {a.designation}</h3>
      {a.photo_url && <img src={a.photo_url} alt="" style={{ width: '100%', maxHeight: 300, objectFit: 'contain', borderRadius: 8, background: '#f1f5f9' }} />}
      {a.description && <p>{a.description}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        {sup.map((p) => <div key={p.id} style={{ position: 'relative' }}><img src={url(p.chemin)} alt="" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 8 }} />
          {(p.ajoute_par === s.profil.id || s.profil.role !== 'vendeur') && <button className="pet dng" style={{ position: 'absolute', top: 2, right: 2, padding: '2px 7px' }} onClick={() => retirer(p)} aria-label="Retirer la photo">×</button>}</div>)}
      </div>
      {sup.length < 3
        ? <><label>Ajouter une photo ({sup.length}/3)</label><input type="file" accept="image/*" disabled={occ} onChange={ajouter} /></>
        : <small>Maximum de 3 photos ajoutées atteint.</small>}
      {occ && <small>Envoi…</small>}{msg && <div className="msg ko">{msg}</div>}
    </div>
    <a className="lien-wa" href={'https://wa.me/?text=' + encodeURIComponent(texte + (a.photo_url ? '\n' + a.photo_url.split('?')[0] : ''))} target="_blank" rel="noreferrer"><button className="or" style={{ width: '100%' }}>Partager sur WhatsApp</button></a>
  </>
}
export function Catalogue({ s }) {
  const [sel, setSel] = useState(null); const [q, setQ] = useState('')
  const a = sel && s.articles.find((x) => x.id === sel)
  if (a) return <Fiche s={s} a={a} retour={() => setSel(null)} />
  const liste = s.articles.filter((x) => x.actif && (x.reference + x.designation + x.categorie + (x.description || '')).toLowerCase().includes(q.toLowerCase()))
  return <>
    <div className="carte"><input placeholder="Rechercher un article…" value={q} onChange={(e) => setQ(e.target.value)} /><small>Touchez un article pour ajouter jusqu’à 3 photos.</small></div>
    <div className="carte">{liste.map((x) => <div className="ligne" key={x.id} style={{ alignItems: 'center', cursor: 'pointer' }} onClick={() => setSel(x.id)}>
      <Photo a={x} taille={56} /><span style={{ flex: 1 }}>{x.reference} · {x.designation}<small>{x.categorie}</small></span>
      <span className="pastille">{(s.photos || []).filter((p) => p.article_id === x.id).length}/3</span></div>)}</div>
  </>
}
