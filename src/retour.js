import { useEffect, useRef } from 'react'

/*
  Bouton « retour » (Android / navigateur) : chaque écran secondaire (fiche, tiroir, confirmation,
  onglet autre que le premier) occupe une entrée dans l'historique. Le bouton retour ferme donc
  l'écran du dessus au lieu de quitter l'application.

  Un « retour » demandé par l'interface (fermeture d'un tiroir) est asynchrone : on attend qu'il soit
  terminé avant d'ajouter une nouvelle entrée, sinon les deux se croisent et l'application se ferme.
*/
const pile = []        // { fermer, pousse } — pousse = l'entrée d'historique existe vraiment
const resolveurs = []
const apres = []       // ajouts d'entrées en attente de la fin d'un retour
let attente = 0
let installe = false

const dernierPousse = () => { for (let i = pile.length - 1; i >= 0; i--) if (pile[i].pousse) return pile[i]; return null }

function installer() {
  if (installe || typeof window === 'undefined') return
  installe = true
  window.addEventListener('popstate', () => {
    if (attente > 0) {
      attente--; const r = resolveurs.shift(); if (r) r()
      if (attente === 0) while (apres.length) apres.shift()()
      return
    }
    const e = dernierPousse()
    if (e) { pile.splice(pile.indexOf(e), 1); e.fermer() }
  })
}

export function empiler(fermer) {
  installer()
  const e = { fermer, pousse: false }
  pile.push(e)
  const pousser = () => { if (pile.includes(e) && !e.pousse) { e.pousse = true; history.pushState({ retour: true }, '') } }
  if (attente > 0) apres.push(pousser); else pousser()
  return e
}

// Fermeture déclenchée par l'interface (et non par le bouton retour) : on retire l'entrée d'historique.
export function depiler(e) {
  const i = pile.indexOf(e)
  if (i < 0) return Promise.resolve()
  const enHaut = e.pousse && dernierPousse() === e
  pile.splice(i, 1)
  if (!enHaut) return Promise.resolve()
  return new Promise((ok) => { attente++; resolveurs.push(ok); history.back() })
}

export function useRetour(ouvert, fermer) {
  const f = useRef(fermer); f.current = fermer
  useEffect(() => {
    if (!ouvert) return
    const e = empiler(() => f.current())
    return () => { depiler(e) }
  }, [ouvert])
}
