import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRetour } from './retour'

const chemins = {
  accueil: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  vendre: 'M4 7h16l-1.5 11a2 2 0 01-2 1.8H7.5a2 2 0 01-2-1.8L4 7zM8 7a4 4 0 018 0',
  stock: 'M3 7.5L12 3l9 4.5v9L12 21l-9-4.5v-9zM3 7.5l9 4.5 9-4.5M12 12v9',
  reception: 'M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5',
  hist: 'M12 7v5l3 2M3 12a9 9 0 109-9 9 9 0 00-7 3.3M3 4v4h4',
  central: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
  gestion: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M8 15v4',
  articles: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 15l5-5 4 4 3-3 4 4M9 8.5h.01',
  equipe: 'M16 19v-1.5a3.5 3.5 0 00-3.5-3.5h-5A3.5 3.5 0 004 17.5V19M10 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7M20 19v-1.5a3.5 3.5 0 00-2.5-3.3M15.5 4.2a3.5 3.5 0 010 6.6',
  comptes: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM9 12l2 2 4-4',
  prix: 'M12 3v18M16 7.5C16 6 14.2 5 12 5S8 6 8 7.5 9.8 10 12 10.5s4 1.2 4 3S14.2 17 12 17s-4-1-4-2.5',
  plus: 'M5.2 12a1.4 1.4 0 102.8 0 1.4 1.4 0 10-2.8 0M10.6 12a1.4 1.4 0 102.8 0 1.4 1.4 0 10-2.8 0M16 12a1.4 1.4 0 102.8 0 1.4 1.4 0 10-2.8 0',
  wa: 'M3 21l1.6-4.6A8.5 8.5 0 118 19.6L3 21zM9 9.5c.3 2.6 2.9 5.2 5.5 5.5l1.3-1.3-2-1-1 .8c-.9-.4-1.9-1.4-2.3-2.3l.8-1-1-2L9 9.5z',
  activite: 'M3 12h4l3-8 4 16 3-8h4',
  recherche: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-4.5-4.5',
  retour: 'M15 5l-7 7 7 7',
  partages: 'M17 8a3 3 0 100-6 3 3 0 000 6M7 15a3 3 0 100-6 3 3 0 000 6M17 22a3 3 0 100-6 3 3 0 000 6M9.6 10.5l4.8-2.8M9.6 13.5l4.8 2.8'
}
export const Icone = ({ nom }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={chemins[nom] || chemins.stock} /></svg>
)

// Chiffre qui glisse vers sa nouvelle valeur quand la période change.
export function useCompteur(cible, duree = 650) {
  const [v, setV] = useState(0); const depart = useRef(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(cible); depart.current = cible; return }
    const de = depart.current; const t0 = performance.now(); let raf
    const pas = (t) => {
      const k = Math.min(1, (t - t0) / duree); const e = 1 - Math.pow(1 - k, 3)
      const x = de + (cible - de) * e; setV(x); depart.current = x
      if (k < 1) raf = requestAnimationFrame(pas)
    }
    raf = requestAnimationFrame(pas); return () => cancelAnimationFrame(raf)
  }, [cible])
  return v
}

export const notifier = (texte) => window.dispatchEvent(new CustomEvent('toast', { detail: texte }))
export function Toast() {
  const [t, setT] = useState(null)
  useEffect(() => {
    let h; const ecoute = (e) => { setT({ texte: e.detail, id: Date.now() }); clearTimeout(h); h = setTimeout(() => setT(null), 2600) }
    window.addEventListener('toast', ecoute); return () => { window.removeEventListener('toast', ecoute); clearTimeout(h) }
  }, [])
  return t ? <div className="toast" key={t.id} role="status"><span className="coche"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>{t.texte}</div> : null
}

/* ---------- Composants communs ergonomie ---------- */

// Bouton qui attend la fin de l'action et montre un indicateur de chargement (évite le double clic).
export function BoutonAction({ onClick, children, className = '', texte = 'Un instant…', style, disabled, type = 'button' }) {
  const [occ, setOcc] = useState(false); const vivant = useRef(true)
  useEffect(() => () => { vivant.current = false }, [])
  const clic = async (e) => {
    if (occ) return
    setOcc(true)
    try { await onClick?.(e) } finally { if (vivant.current) setOcc(false) }
  }
  return <button type={type} className={className + (occ ? ' occ' : '')} style={style} disabled={occ || disabled} onClick={clic}>
    {occ ? <><i className="spin" aria-hidden="true" />{texte}</> : children}</button>
}

// État vide : une icône, ce qui se passe et ce qu'on peut faire.
export const Vide = ({ icone = 'stock', titre, texte }) => (
  <div className="vide"><Icone nom={icone} /><b>{titre}</b>{texte && <p>{texte}</p>}</div>
)

// Recherche + filtre par catégorie (chips).
export function Filtre({ q, setQ, cat, setCat, categories, placeholder = 'Rechercher un article…' }) {
  return <div className="filtre">
    <div className="champ-recherche"><Icone nom="recherche" />
      <input type="search" inputMode="search" aria-label="Rechercher" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {categories.length > 1 && <div className="chips" role="group" aria-label="Catégorie">{['', ...categories].map((c) =>
      <button type="button" key={c || 'tout'} className={'chip' + (cat === c ? ' actif' : '')} onClick={() => setCat(c)}>{c || 'Tout'}</button>)}</div>}
  </div>
}

// Photo qui s'adapte à la largeur disponible (grilles).
export const PhotoCarree = ({ a }) => a?.photo_url
  ? <img className="ph" src={a.photo_url} alt="" loading="lazy" />
  : <div className="ph vide-ph">📦</div>

// Tiroir qui monte du bas : confirmations et menu « Plus ». Le bouton retour du téléphone le ferme.
export function Feuille({ titre, fermer, children }) {
  useRetour(true, fermer)
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') fermer() }
    window.addEventListener('keydown', k)
    const avant = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = avant }
  }, [])
  return createPortal(
    <div className="feuille-fond" onClick={(e) => { if (e.target === e.currentTarget) fermer() }}>
      <div className="feuille" role="dialog" aria-modal="true" aria-label={titre}>
        <div className="poignee" />
        {titre && <h3>{titre}</h3>}
        {children}
      </div>
    </div>, document.body)
}

// Demande de confirmation avec récapitulatif : demander({ titre, lignes:[[libellé, valeur]], total, bouton, danger, ok })
export function useConfirmation() {
  const [c, setC] = useState(null)
  const noeud = c && <Feuille titre={c.titre} fermer={() => setC(null)}>
    {c.entete}
    {c.lignes?.map(([l, v], i) => <div className="ligne" key={i}><span>{l}</span><b>{v}</b></div>)}
    {c.total && <div className="total"><span>{c.total[0]}</span><b>{c.total[1]}</b></div>}
    <div className="actions-feuille">
      <BoutonAction className={c.danger ? 'dng' : 'or'} onClick={async () => { await c.ok(); setC(null) }}>{c.bouton || 'Confirmer'}</BoutonAction>
      <button type="button" className="sec" onClick={() => setC(null)}>{c.annuler || 'Modifier'}</button>
    </div>
  </Feuille>
  return [noeud, setC]
}

// Quantité avec − et + (gros boutons faciles à toucher).
export function Pas({ valeur, setValeur, min = 1, max = 9999 }) {
  const n = Number(valeur) || 0
  const aller = (d) => setValeur(String(Math.max(min, Math.min(max, n + d))))
  return <div className="pas">
    <button type="button" className="sec" aria-label="Moins" disabled={n <= min} onClick={() => aller(-1)}>−</button>
    <input type="number" inputMode="numeric" min={min} max={max} value={valeur} onChange={(e) => setValeur(e.target.value)} required />
    <button type="button" className="sec" aria-label="Plus" disabled={n >= max} onClick={() => aller(1)}>+</button>
  </div>
}
