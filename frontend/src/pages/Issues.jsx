
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Wrench,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Clock,
  Send,
  ClipboardList,
} from 'lucide-react'
import { apiFetch } from '../api'

export default function Hibabejelentes() {
  const [rooms, setRooms] = useState([])
  const [issues, setIssues] = useState([])
  const [canViewIssues, setCanViewIssues] = useState(true)
  const [roomId, setRoomId] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const user = useMemo(() => {
    try {
      return JSON.parse(
        sessionStorage.getItem('loggedInUser') || 'null'
      )
    } catch {
      return null
    }
  }, [])

  
  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      // Load rooms independently
      const roomResponse = await apiFetch('termek')

      if (!roomResponse.ok) {
        throw new Error(
          `Nem sikerült betölteni a termeket (${roomResponse.status}).`
        )
      }

      const roomData = await roomResponse.json()
      setRooms(Array.isArray(roomData) ? roomData : [])
      console.log('ROOM DATA:', roomData)

    } catch (err) {
      console.error('Room loading failed:', err)
      setError(err.message)
    }

    try {
      // Load issues independently
      const issueResponse = await apiFetch('hibajegyek')

      if (issueResponse.status === 403) {
        setIssues([])
        setCanViewIssues(false)
      } else if (issueResponse.status === 401) {
        throw new Error('Lejárt a munkameneted. Jelentkezz be újra.')
      } else if (!issueResponse.ok) {
        throw new Error(
          `Nem sikerült betölteni a hibajegyeket (${issueResponse.status}).`
        )
      } else {
        const issueData = await issueResponse.json()
        console.log('ISSUE DATA:', issueData)

        setIssues(
          Array.isArray(issueData)
            ? [...issueData].sort((a, b) => b.id - a.id)
            : []
        )

        setCanViewIssues(true)
      }

    } catch (err) {
      console.error('Issue loading failed:', err)
      setError(prev =>
        prev ? `${prev} ${err.message}` : err.message
      )
    } finally {
      setLoading(false)
    }
  }, [])


  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleSubmit(event) {
    event.preventDefault()

    setError('')
    setSuccess('')

    if (!roomId || !description.trim()) {
      setError('Válassz termet és írd le a problémát!')
      return
    }

    if (!user?.id) {
      setError('Nem sikerült azonosítani a felhasználót. Jelentkezz be újra.')
      return
    }

    setSubmitting(true)

    try {
      const response = await apiFetch('hibajegyek', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          teremid: roomId,
          leiras: description.trim(),
        }),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Lejárt a munkameneted. Jelentkezz be újra.')
        }

        if (response.status === 403) {
          throw new Error(
            'Nincs jogosultságod hibajegy beküldéséhez.'
          )
        }

        if (response.status === 422) {
          console.error(
            'Hibajegy validációs hiba:',
            data.detail
          )

          const validationMessage = Array.isArray(data.detail)
            ? data.detail.map(error =>
                `${error.loc?.join('.')}: ${error.msg}`
              ).join(', ')
            : JSON.stringify(data.detail)

          throw new Error(
            `Hibás adatok: ${validationMessage}`
          )
        }

        throw new Error(
          data.detail || `A hibajegy beküldése sikertelen (${response.status}).`
        )
      }

      if (canViewIssues) {
        setIssues(prev =>
          [data, ...prev].sort((a, b) => b.id - a.id)
        )
      }

      setRoomId('')
      setDescription('')
      setSuccess('A hibajegy sikeresen beküldve!')

    } catch (err) {
      console.error('Issue submission failed:', err)
      setError(err.message || 'Nem sikerült beküldeni a hibajegyet.')
    } finally {
      setSubmitting(false)
    }
  }

  const roomMap = useMemo(
  () => new Map(
    rooms.map(room => [
      String(room.teremszam).trim(),
      room
    ])
  ),
  [rooms]
  )

  function getRoomName(id) {
    const room = roomMap.get(String(id).trim())

    if (!room) return `Terem ${id}`

    return `${room.teremszam} (${room.epulet})`
  }

  if (!user) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-5">
        <p className="text-sm font-semibold text-rose-800">
          Bejelentkezés szükséges.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-7">

      {/* Page heading */}
      <section>
        <p className="text-sm text-slate-500">
          Vezérlőpult / Hibabejelentések
        </p>

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Hibabejelentések
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Jelentsd be a termekben tapasztalt problémákat,
          hogy az illetékesek minél hamarabb megoldhassák őket.
        </p>
      </section>

      {/* Information */}
      <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <Wrench className="shrink-0 text-blue-600" size={21} />
        <div>
          <p className="text-sm font-semibold text-blue-900">
            Hibabejelentő rendszer
          </p>
          <p className="mt-0.5 text-xs text-blue-700">
            Minden bejelentkezett felhasználó jelezheti
            a termekben tapasztalt problémákat.
          </p>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
          <AlertCircle className="mt-0.5 shrink-0 text-rose-600" size={20} />
          <div>
            <p className="text-sm font-semibold text-rose-800">
              Hiba történt
            </p>
            <p className="mt-1 text-sm text-rose-700">{error}</p>
          </div>
        </div>
      )}

      {/* Success */}
      {success && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-600" size={20} />
          <p className="text-sm font-medium text-emerald-800">
            {success}
          </p>
        </div>
      )}

      {/* New issue form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/5 sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-slate-950">
            Új hibajegy létrehozása
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Add meg, melyik teremben és milyen probléma történt.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Érintett terem
            </label>

            <select
              value={roomId}
              onChange={event => setRoomId(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              required
            >
              <option value="">Válassz termet</option>

              {rooms.map(room => (
                <option key={room.id} value={room.id}>
                  {room.teremszam} ({room.epulet})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              A probléma leírása
            </label>

            <textarea
              value={description}
              onChange={event => setDescription(event.target.value)}
              placeholder="Pl. A HDMI kábel nem működik a 201-es teremben."
              rows={4}
              maxLength={10000}
              required
              className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />

            <p className="mt-1 text-right text-xs text-slate-400">
              {description.length}/10000
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || loading || rooms.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send size={17} />
              {submitting ? 'Beküldés...' : 'Hibajegy beküldése'}
            </button>
          </div>
        </form>
      </section>

      {/* Previous issues */}
      <section>
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Korábbi hibajegyek
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              A rendszerben rögzített problémák.
            </p>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Frissítés
          </button>
        </div>

        {!canViewIssues && !loading && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-sm font-semibold text-amber-900">
              A hibajegyek listája nem érhető el.
            </p>
            <p className="mt-1 text-xs text-amber-700">
              A bejelentéseket ettől függetlenül beküldheted.
            </p>
          </div>
        )}

        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Hibajegyek betöltése...
          </div>
        )}

        {!loading && canViewIssues && issues.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <ClipboardList
              size={34}
              className="mx-auto mb-3 text-slate-300"
            />
            <p className="text-sm font-semibold text-slate-700">
              Még nincs hibabejelentés
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Az első bejelentés itt fog megjelenni.
            </p>
          </div>
        )}

        {!loading && canViewIssues && issues.map(issue => (
          <article
            key={issue.id}
            className="mb-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/5"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="flex gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  <Wrench size={20} />
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Hibajegy #{issue.id}
                  </h3>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                    {issue.leiras}
                  </p>
                </div>
              </div>

              <span className="inline-flex w-fit rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700">
                {issue.statusz}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <MapPin size={14} />
                {getRoomName(issue.teremid)}
              </span>

              <span className="flex items-center gap-1.5">
                <Clock size={14} />
                Felhasználó ID: {issue.felhasznaloid}
              </span>
            </div>
          </article>
        ))}
      </section>
    </div>
  )
}
