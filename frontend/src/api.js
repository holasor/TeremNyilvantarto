
const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

function getStoredUser() {
  try {
    return JSON.parse(
      sessionStorage.getItem('loggedInUser') || 'null'
    )
  } catch {
    return null
  }
}

export function apiFetch(path, options = {}) {
  const user = getStoredUser()
  const token = user?.access_token

  const headers = new Headers(options.headers || {})

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  return fetch(`${API_BASE}/${path.replace(/^\/+/, '')}`, {
    ...options,
    headers,
  })
}

export async function apiFetchAllPages(path) {
  const limit = 100

  const firstResponse = await apiFetch(
    `${path}?page=1&limit=${limit}`
  )

  if (!firstResponse.ok) {
    if (firstResponse.status === 401) {
      throw new Error(
        'Lejárt vagy hiányzó munkamenet. Jelentkezz be újra.'
      )
    }

    throw new Error(
      `Nem sikerült betölteni az adatokat (${firstResponse.status}).`
    )
  }

  const firstPage = await firstResponse.json()

  if (!firstPage || !Array.isArray(firstPage.items)) {
    throw new Error('Érvénytelen API válasz.')
  }

  if (firstPage.pages <= 1) {
    return firstPage.items
  }

  const responses = await Promise.all(
    Array.from({ length: firstPage.pages - 1 }, (_, index) =>
      apiFetch(`${path}?page=${index + 2}&limit=${limit}`)
    )
  )

  const failed = responses.find(response => !response.ok)

  if (failed) {
    throw new Error(
      `Nem sikerült betölteni az adatokat (${failed.status}).`
    )
  }

  const pages = await Promise.all(
    responses.map(response => response.json())
  )

  return [
    ...firstPage.items,
    ...pages.flatMap(page => page.items),
  ]
}
