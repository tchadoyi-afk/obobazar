import { createClient } from '@supabase/supabase-js'

export const URL_API = 'https://qgkyozqqpzjstmtgqcnm.supabase.co'
export const CLE = 'sb_publishable_xf0iKfAzLTZaar7tv-M-dw_VM7NTX82'

export const supabase = createClient(URL_API, CLE, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
})

export const chiffres = (t) => (t || '').replace(/\D/g, '')
export const emailTech = (tel) => `${chiffres(tel)}@stock-vendeurs.app`
export const uuid = () =>
  crypto.randomUUID ? crypto.randomUUID() :
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })

export async function inscription({ nom, prenom, telephone, email, motdepasse }) {
  const r = await fetch(`${URL_API}/functions/v1/inscription`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CLE },
    body: JSON.stringify({ nom, prenom, telephone, email, motdepasse })
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erreur || j.error || j.message || 'Inscription impossible')
  return j
}

export async function connexion(identifiant, motdepasse) {
  const r = await fetch(`${URL_API}/functions/v1/connexion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CLE },
    body: JSON.stringify({ identifiant, motdepasse })
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erreur || 'Connexion impossible')
  const { error } = await supabase.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token })
  if (error) throw new Error('Connexion impossible')
}
