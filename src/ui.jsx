import React, { useEffect, useRef, useState } from 'react'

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
