import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null

export const supabaseConfigured = supabase !== null

export interface LocalTaskHistory {
  id: string
  request: string
  appName: string
  status: string
  createdAt: string
}

interface RemoteTaskHistory {
  id: string
  request: string
  app_name: string
  status: string
  created_at: string
}

export async function sendMagicLink(email: string, redirectTo: string) {
  if (!supabase) throw new Error('Supabase is not configured')
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: redirectTo,
      shouldCreateUser: true,
    },
  })
  if (error) throw error
}

export async function completeMagicLink(url: string) {
  if (!supabase) throw new Error('Supabase is not configured')
  const callback = new URL(url)
  const code = callback.searchParams.get('code')
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) throw error
    return
  }

  const params = new URLSearchParams(callback.hash.slice(1))
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (!accessToken || !refreshToken) throw new Error('The sign-in link is invalid or expired')
  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  })
  if (error) throw error
}

export async function syncTaskHistory(userId: string, history: LocalTaskHistory[]) {
  if (!supabase) throw new Error('Supabase is not configured')

  if (history.length > 0) {
    const { error } = await supabase.from('task_history').upsert(
      history.map((item) => ({
        user_id: userId,
        id: item.id,
        request: item.request,
        app_name: item.appName,
        status: item.status,
        created_at: item.createdAt,
      })),
      { onConflict: 'user_id,id' },
    )
    if (error) throw error
  }

  const { data, error } = await supabase
    .from('task_history')
    .select('id, request, app_name, status, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error

  return ((data ?? []) as RemoteTaskHistory[]).map((row) => ({
    id: row.id,
    request: row.request,
    appName: row.app_name,
    status: row.status,
    createdAt: row.created_at,
  }))
}
