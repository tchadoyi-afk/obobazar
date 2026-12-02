import React, { useState } from 'react'
import { supabase, uuid } from './supabase'
import { rafraichir } from './store'
import { fcfa, filtrer, categoriesDe } from './util'
import { Filtre, Vide, Icone } from './ui'
import { useRetour } from './retour'

// Réduit la photo (800 px max, JPEG) pour économiser le stockage et les données mobiles.
export async function reduirePhoto(fichier, max = 800) {
  const url = URL.createObjectURL(fichier)
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url })
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  URL.revokeObjectURL(url)
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8))
}

export const Photo = ({ a, taille = 44 }) => a?.photo_url
  ? <img src={a.photo_url} alt="" loading="lazy" style={{ width: taille, height: taille, objectFit: 'cover', borderRadius: 8, flex: 'none', background: '#e2e8f0' }} />
  : <div style={{ width: taille, height: taille, borderRadius: 8, background: '#e2e8f0', flex: 'none', display: 'grid', placeItems: 'center', color: '#94a3b8', fontSize: taille / 2.4 }}>📦</div>

function Formulaire({ s, article, fermer }) {
  const owner = s.profil.role === 'proprietaire'
  const cout = article && s.couts.find((c) => c.article_id === article.id)
  const suivant = () => { const n = s.articles.map((a) => parseInt((a.reference.match(/\d+$/) || [0])[0], 10)).reduce((m, x) => Math.max(m, x), 0); return 'A' + String(n + 1).padStart(3, '0') }
  const [f, setF] = useState({
    reference: article?.reference || suivant(), categorie: article?.categorie || '', designation: article?.designation || '',
    description: article?.description || '', prix_minimum: article?.prix_minimum ?? '', cout: cout?.cout_achat ?? '', quantite: ''
  })
  const [photo, setPhoto] = useState(null); const [apercu, setApercu] = useState(article?.photo_url || null)
  const [msg, setMsg] = useState(null); const [occ, setOcc] = useState(false)
  const m = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const categories = [...new Set(s.articles.map((a) => a.categorie))]

  async function choisir(e) {
    const fichier = e.target.files?.[0]; if (!fichier) return
    try { const b = await reduirePhoto(fichier); setPhoto(b); setApercu(URL.createObjectURL(b)) }
    catch { setMsg({ ok: false, t: 'Photo illisible' }) }
  }
  async function enregistrer(e) {
    e.preventDefault(); setMsg(null)
    if (!navigator.onLine) return setMsg({ ok: false, t: 'Cette action nécessite une connexion' })
    setOcc(true)
    try {
      const id = article?.id || uuid()
      let photo_url = article?.photo_url || null
      if (photo) {
        const chemin = `${id}.jpg`
        const { error } = await supabase.storage.from('articles').upload(chemin, photo, { upsert: true, contentType: 'image/jpeg', cacheControl: '31536000' })
        if (error) throw error
        photo_url = supabase.storage.from('articles').getPublicUrl(chemin).data.publicUrl + '?v=' + Date.now()
      }
      const ligne = { reference: f.reference.trim(), categorie: f.categorie.trim(), designation: f.designation.trim(), description: f.description.trim() || null, photo_url }
      if (owner && f.prix_minimum !== '') ligne.prix_minimum = Number(f.prix_minimum)
      const r = article ? await supabase.from('articles').update(ligne).eq('id', id) : await supabase.from('articles').insert({ id, actif: true, ...ligne })
      if (r.error) throw r.error
      if (owner && f.cout !== '') {
        const c = await supabase.from('article_couts').upsert({ article_id: id, cout_achat: Number(f.cout) }, { onConflict: 'article_id' })
        if (c.error) throw c.error
      }
      if (f.quantite && Number(f.quantite) > 0) {
        const q = await supabase.rpc('enregistrer_entree', { p_id: uuid(), p_article: id, p_quantite: Number(f.quantite), p_note: 'Entrée à la création de l’article' })
        if (q.error) throw q.error
      }
      await rafraichir(); fermer()
    } catch (err) {
      setMsg({ ok: false, t: /duplicate|unique/i.test(err.message) ? 'Cette référence existe déjà' : err.message })
    }
    setOcc(false)
  }
  return <form className="carte" onSubmit={enregistrer}>
    <h3>{article ? 'Modifier l’article' : 'Nouvel article'}</h3>
    <label>Photo</label>
    {apercu && <img src={apercu} alt="" style={{ width: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 8, background: '#f1f5f9' }} />}
    <input type="file" accept="image/*" onChange={choisir} />
    <label>Référence</label><input value={f.reference} onChange={m('reference')} required />
    <label>Catégorie</label><input list="cats" value={f.categorie} onChange={m('categorie')} required placeholder="Sac, Sandale, Gourde…" />
    <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
    <label>Désignation (nom court)</label><input value={f.designation} onChange={m('designation')} required />
    <label>Description</label><textarea rows={3} value={f.description} onChange={m('description')} placeholder="Couleur, taille, matière, détails…" />
    {owner && <>
      <label>Prix minimum de vente (FCFA)</label><input type="number" min="0" value={f.prix_minimum} onChange={m('prix_minimum')} />
      <label>Coût d’achat (FCFA) — visible par vous seul</label><input type="number" min="0" value={f.cout} onChange={m('cout')} />
    </>}
    {!article && <><label>Quantité reçue (ajoutée au stock central, facultatif)</label><input type="number" min="0" value={f.quantite} onChange={m('quantite')} /></>}
    {msg && <div className={'msg ' + (msg.ok ? 'ok' : 'ko')}>{msg.t}</div>}
    <p style={{ display: 'flex', gap: 8 }}><button disabled={occ} className={occ ? 'occ' : ''} style={{ flex: 1 }}>{occ ? <><i className="spin" />Enregistrement…</> : 'Enregistrer'}</button><button type="button" className="sec" onClick={fermer}>Annuler</button></p>
  </form>
}

export default function Articles({ s }) {
  const [edition, setEdition] = useState(null) // null | 'nouveau' | article
  const [q, setQ] = useState(''); const [cat, setCat] = useState('')
  useRetour(!!edition, () => setEdition(null))
  if (edition) return <Formulaire s={s} article={edition === 'nouveau' ? null : edition} fermer={() => setEdition(null)} />
  const liste = filtrer(s.articles, q, cat)
  const basculer = async (a) => { await supabase.from('articles').update({ actif: !a.actif }).eq('id', a.id); rafraichir() }
  return <>
    <div className="carte"><button className="or" style={{ width: '100%' }} onClick={() => setEdition('nouveau')}>+ Nouvel article</button></div>
    <Filtre q={q} setQ={setQ} cat={cat} setCat={setCat} categories={categoriesDe(s.articles)} />
    <div className="carte"><h3>Articles ({liste.length})</h3>{liste.map((a) => <div className="ligne" key={a.id} style={{ alignItems: 'center', opacity: a.actif ? 1 : .5 }}>
      <Photo a={a} taille={60} />
      <span style={{ flex: 1 }}>{a.reference} · {a.designation}<small>{a.categorie}{a.prix_minimum != null ? ' · min ' + fcfa(a.prix_minimum) : ' · prix à fixer'}</small>{a.description && <small>{a.description}</small>}</span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 84 }}><button className="pet" onClick={() => setEdition(a)}>Modifier</button>
        <button className="pet sec" onClick={() => basculer(a)}>{a.actif ? 'Retirer' : 'Réactiver'}</button></span></div>)}
      {!liste.length && <Vide icone="recherche" titre="Aucun article trouvé" texte="Essayez un autre mot, ou créez l’article avec « Nouvel article »." />}</div>
  </>
}
