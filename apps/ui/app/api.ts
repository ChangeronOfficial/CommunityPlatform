export type Post = {
  id: number
  text: string
  authorId: number | null
}

export async function loadPosts(): Promise<Post[]> {
  const response = await fetch('/posts')
  if (!response.ok) throw new Error(response.status + ' - Beiträge konnten nicht geladen werden.')
  return response.json()
}

export async function signIn(username: string, password: string) {
  const response = await fetch('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  })
  if (!response.ok) throw new Error(response.status + ' · Anmeldung fehlgeschlagen.')
  const data = await response.json()
  return data.accessToken
}

export async function publishPost(text: string, token: string) {
  const response = await fetch('/posts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ text })
  })
  if (response.status === 401) {
    throw new Error('401 · Bitte erneut anmelden und den Beitrag prüfen.')
  }
  if (!response.ok) throw new Error(response.status + ' · Speichern fehlgeschlagen.')
  return response.json()
}
