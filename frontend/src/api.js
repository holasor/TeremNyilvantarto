const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export function apiFetch(path, options = {}) {
  let user = null
  try {
    user = JSON.parse(sessionStorage.getItem('loggedInUser') || 'null')
  } catch {
    user = null
  }

  const headers = new Headers(options.headers || {})
  if (user?.access_token) {
    headers.set('Authorization', `Bearer ${user.access_token}`)
  }

  return fetch(`${API_BASE}/${path}`, { ...options, headers })
}

export async function apiFetchAllPages(path) {
  const limit = 100
  const firstResponse = await apiFetch(
    `${path}?page=1&limit=${limit}`
  )

  if (!firstResponse.ok) {
    throw new Error(
      `Nem sikerült betölteni az adatokat (${firstResponse.status}).`
    )
  }

  const firstPage = await firstResponse.json()
  if (firstPage.pages <= 1) {
    return firstPage.items
  }

  const responses = await Promise.all(
    Array.from({ length: firstPage.pages - 1 }, (_, index) =>
      apiFetch(`${path}?page=${index + 2}&limit=${limit}`)
    )
  )
  const failed = responses.find((response) => !response.ok)

  if (failed) {
    throw new Error(
      `Nem sikerült betölteni az adatokat (${failed.status}).`
    )
  }

  const pages = await Promise.all(
    responses.map((response) => response.json())
  )
  return [...firstPage.items, ...pages.flatMap((page) => page.items)]
}
