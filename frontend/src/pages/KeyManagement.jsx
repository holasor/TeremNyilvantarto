
import { useEffect, useState } from 'react'
import {
  Building2,
  KeyRound,
  DoorOpen,
  User,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'

import buildingImage from '../assets/projektlab-mik.png'
import { apiFetch, apiFetchAllPages } from '../api'

function parseApiDate(value) {
  const dateValue = String(value)
  return new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(dateValue)
    ? dateValue
    : `${dateValue}Z`)
}

function toLocalDateTimeInput(date) {
  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60 * 1000
  )
  return localDate.toISOString().slice(0, 16)
}

function formatDateTime(value) {
  return parseApiDate(value).toLocaleString('hu-HU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const floors = [
  { id: 'basement', label: 'Alagsor', number: 'B' },
  { id: '0', label: 'Földszint', number: '0' },
  ...Array.from({ length: 11 }, (_, i) => ({
    id: String(i + 1),
    label: `${i + 1}. emelet`,
    number: String(i + 1),
  })),
]

// Clickable areas aligned with the building's window rows.
// All positions are percentages of the original image.
const floorClickAreas = [
  { id: '10', top: 17.5, height: 5.8 },
  { id: '9', top: 25.2, height: 5.5 },
  { id: '8', top: 32.2, height: 5.5 },
  { id: '7', top: 39.6, height: 5.5 },
  { id: '6', top: 46.5, height: 5.5 },
  { id: '5', top: 53.2, height: 5.5 },
  { id: '4', top: 60.2, height: 5.5 },
  { id: '3', top: 66.7, height: 5.5 },
  { id: '2', top: 73.2, height: 5.5 },
  { id: '1', top: 79.7, height: 5.5 },
  { id: '0', top: 86.3, height: 5.5 },
  { id: 'basement', top: 93.3, height: 5.8 },
]

export default function KeyManagement({ canManageKeys = false }) {
  const [selectedFloor, setSelectedFloor] = useState('0')
  const [rooms, setRooms] = useState([])
  const [keys, setKeys] = useState([])
  const [users, setUsers] = useState([])
  const [bookings, setBookings] = useState([])
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [issueKey, setIssueKey] = useState(null)
  const [issueMode, setIssueMode] = useState('booking')
  const [selectedBookingId, setSelectedBookingId] = useState('')
  const [issueForm, setIssueForm] = useState({
    felhasznaloid: '',
    kezdet: '',
    hatarido: '',
  })
  const [saving, setSaving] = useState(false)

  async function loadData() {
    setLoading(true)
    setError('')

    try {
      const endpoints = ['termek', 'kulcsok', 'felhasznalok', 'kulcsmozgasok']

      const [bookingData, responses] = await Promise.all([
        apiFetchAllPages('foglalasok'),
        Promise.all(endpoints.map(endpoint => apiFetch(endpoint))),
      ])

      if (responses.some(response => !response.ok)) {
        throw new Error('Nem sikerült betölteni az adatokat.')
      }

      const [roomData, keyData, userData, movementData] =
        await Promise.all(
          responses.map(response => response.json())
        )

      setRooms(roomData)
      setKeys(keyData)
      setUsers(userData)
      setBookings(bookingData)
      setMovements(movementData)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  function getFloorNumber(room) {
  const roomNumber = String(room.teremszam || '').trim().toUpperCase()

  // PCx belongs to the ground floor
  if (/^PC\d+$/.test(roomNumber)) return 0

  // Rooms without a numeric room number belong to the basement
  const match = roomNumber.match(/^\d+/)

  if (!match) return 'basement'

  const number = Number(match[0])

  if (number < 100) return 0

  return Math.floor(number / 100)
}

  function getLatestMovement(keyId) {
    return movements
      .filter(m => Number(m.kulcsid) === Number(keyId))
      .sort(
        (a, b) =>
          parseApiDate(b.kiadasideje) - parseApiDate(a.kiadasideje)
      )[0]
  }

  function getKeyStatus(key) {
    const movement = getLatestMovement(key.id)

    if (movement && !movement.visszaadva) {
      const now = new Date()
      const start = parseApiDate(movement.kiadasideje)
      const isScheduled = start > now
      const isOverdue = movement.visszaveteli_hatarido
        ? now >= parseApiDate(movement.visszaveteli_hatarido)
        : now - start > 24 * 60 * 60 * 1000
      return {
        label: isScheduled
          ? 'Lefoglalva'
          : isOverdue
            ? 'Késésben'
            : 'Kiadva',
        color: isScheduled
          ? 'bg-blue-100 text-blue-700'
          : isOverdue
            ? 'bg-rose-100 text-rose-700'
            : 'bg-amber-100 text-amber-700',
        movement,
        isScheduled,
      }
    }

    return {
      label: 'Elérhető',
      color: 'bg-emerald-100 text-emerald-700',
      movement,
    }
  }

  function getBookingsForKey(key) {
    const now = new Date()
    return bookings
      .filter(
        booking =>
          String(booking.teremid) === String(key.teremid) &&
          booking.statusz === 'aktiv' &&
          parseApiDate(booking.veg) > now
      )
      .sort((a, b) => parseApiDate(a.kezdet) - parseApiDate(b.kezdet))
  }

  function startKeyIssue(key) {
    const now = new Date()
    const roomBookings = getBookingsForKey(key)
    setIssueKey(key)
    setIssueMode(roomBookings.length ? 'booking' : 'manual')
    setSelectedBookingId(roomBookings.length ? String(roomBookings[0].id) : '')
    setIssueForm({
      felhasznaloid: users.length ? String(users[0].id) : '',
      kezdet: toLocalDateTimeInput(now),
      hatarido: toLocalDateTimeInput(
        new Date(now.getTime() + 60 * 60 * 1000)
      ),
    })
    setError('')
    setMessage('')
  }

  function cancelKeyIssue() {
    setIssueKey(null)
    setSelectedBookingId('')
  }

  async function submitKeyIssue(event) {
    event.preventDefault()
    if (!issueKey) return

    const booking = bookings.find(
      item => String(item.id) === selectedBookingId
    )
    if (issueMode === 'booking' && !booking) {
      setError('Válassz egy érvényes foglalást.')
      return
    }

    setSaving(true)
    setError('')
    setMessage('')

    const payload = issueMode === 'booking' && booking
      ? {
          kulcsid: issueKey.id,
          felhasznaloid: booking.felhasznaloid,
          kiadasideje: booking.kezdet,
          visszaveteli_hatarido: booking.veg,
          foglalasid: booking.id,
        }
      : {
          kulcsid: issueKey.id,
          felhasznaloid: Number(issueForm.felhasznaloid),
          kiadasideje: new Date(issueForm.kezdet).toISOString(),
          visszaveteli_hatarido: new Date(issueForm.hatarido).toISOString(),
        }

    try {
      const response = await apiFetch('kulcsmozgasok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Nem sikerült kiadni a kulcsot.')
      }

      const issuedMovement = await response.json()
      cancelKeyIssue()
      await loadData()
      setMessage(
        parseApiDate(issuedMovement.kiadasideje) > new Date()
          ? 'A kulcskiadás időszaka rögzítve; a kulcs a kezdő időponttól lesz kiadva.'
          : 'A kulcskiadás sikeresen rögzítve.'
      )
    } catch (issueError) {
      setError(issueError.message)
    } finally {
      setSaving(false)
    }
  }

  async function returnKey(movement) {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await apiFetch(
        `kulcsmozgasok/${movement.id}/visszavetel`,
        { method: 'POST' }
      )
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Nem sikerült visszavenni a kulcsot.')
      }

      await loadData()
      setMessage(
        parseApiDate(movement.kiadasideje) > new Date()
          ? 'A tervezett kulcskiadás lemondva.'
          : 'A kulcs visszavétele rögzítve.'
      )
    } catch (returnError) {
      setError(returnError.message)
    } finally {
      setSaving(false)
    }
  }

  function getUserName(userId) {
    const user = users.find(
      item => Number(item.id) === Number(userId)
    )

    return user?.nev || `Felhasználó #${userId}`
  }

  const selectedFloorInfo = floors.find(
    floor => floor.id === selectedFloor
  )

  const floorRooms = rooms.filter(
  room => getFloorNumber(room) === (
    selectedFloor === 'basement'
      ? 'basement'
      : Number(selectedFloor)
  )
)

  const visibleRooms = floorRooms.filter(room =>
    String(room.teremszam)
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  const basementRoomIds = rooms
  .filter(room => getFloorNumber(room) === 'basement')
  .map(room => String(room.id))

const basementKeys = keys.filter(key =>
  key.teremid == null ||
  basementRoomIds.includes(String(key.teremid))
)

  const visibleKeys = selectedFloor === 'basement'
    ? basementKeys
    : visibleRooms.flatMap(room =>
        keys.filter(
          key => String(key.teremid) === String(room.id)
        )
      )

  function selectFloor(floorId) {
    setSelectedFloor(floorId)
    setSearch('')
  }

  return (
    <div className="space-y-5">

      {/* Heading */}
      <div>
        <p className="text-sm text-slate-500">
          Vezérlőpult / Kulcskezelés
        </p>

        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Kulcskezelés
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Kattints az épület megfelelő emeletére a kulcsok megtekintéséhez.
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center justify-between rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
          {error}

          <button onClick={loadData}>
            <RefreshCw size={17} />
          </button>
        </div>
      )}

      {message && (
        <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700" role="status">
          {message}
        </p>
      )}

      {issueKey && canManageKeys && (
        <form
          onSubmit={submitKeyIssue}
          className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">
                Kulcskiadás · K-{String(issueKey.id).padStart(3, '0')}
              </h2>
              <p className="text-sm text-slate-500">
                Terem {rooms.find(room => String(room.id) === String(issueKey.teremid))?.teremszam || issueKey.teremid}
              </p>
            </div>
            <button
              type="button"
              onClick={cancelKeyIssue}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Kulcskiadás bezárása"
            >
              <X size={18} />
            </button>
          </div>

          <label className="block space-y-1 text-sm text-slate-600">
            Kiadás módja
            <select
              value={issueMode}
              onChange={event => setIssueMode(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            >
              <option
                value="booking"
                disabled={getBookingsForKey(issueKey).length === 0}
              >
                Foglaláshoz kötve
              </option>
              <option value="manual">Egyedi időszak</option>
            </select>
          </label>

          {issueMode === 'booking' ? (
            <label className="block space-y-1 text-sm text-slate-600">
              Foglalás
              <select
                required
                value={selectedBookingId}
                onChange={event => setSelectedBookingId(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              >
                {getBookingsForKey(issueKey).map(booking => (
                  <option key={booking.id} value={booking.id}>
                    {formatDateTime(booking.kezdet)} – {formatDateTime(booking.veg)}
                    {' · '}
                    {getUserName(booking.felhasznaloid)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500">
                A terem, a foglaló és az időszak a foglalásból kerül beállításra.
              </p>
            </label>
          ) : (
            <>
              <label className="block space-y-1 text-sm text-slate-600">
                Felhasználó
                <select
                  required
                  value={issueForm.felhasznaloid}
                  onChange={event =>
                    setIssueForm({ ...issueForm, felhasznaloid: event.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                >
                  <option value="" disabled>Válassz felhasználót</option>
                  {users.map(item => (
                    <option key={item.id} value={item.id}>{item.nev}</option>
                  ))}
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-sm text-slate-600">
                  Kezdő időpont
                  <input
                    required
                    type="datetime-local"
                    value={issueForm.kezdet}
                    onChange={event =>
                      setIssueForm({ ...issueForm, kezdet: event.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="space-y-1 text-sm text-slate-600">
                  Visszahozatali határidő
                  <input
                    required
                    type="datetime-local"
                    min={issueForm.kezdet}
                    value={issueForm.hatarido}
                    onChange={event =>
                      setIssueForm({ ...issueForm, hatarido: event.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </label>
              </div>
            </>
          )}

          <p className="text-xs text-slate-500">
            A határidő után a kulcs késedelmesnek számít, de csak tényleges visszavételkor válik újra elérhetővé.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving || (issueMode === 'manual' && users.length === 0)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Mentés...' : 'Kiadás rögzítése'}
            </button>
            <button
              type="button"
              onClick={cancelKeyIssue}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Mégse
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">

        {/* Interactive building */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white xl:col-span-2">

          <div className="border-b border-slate-100 p-4">
            <div className="flex items-center gap-2">
              <Building2 className="text-blue-600" size={20} />

              <h2 className="font-bold text-slate-900">
                Egyetemi épület
              </h2>
            </div>

            <p className="mt-1 text-xs text-slate-500">
              Kattints a kívánt emeletre.
            </p>
          </div>

          <div className="bg-slate-50 p-3">

            <div className="relative mx-auto w-full max-w-[420px]">

              {/* Building image */}
              <img
                src={buildingImage}
                alt="Pannon Egyetem épülete"
                className="block w-full h-auto"
              />

              {/* All 12 clickable floor areas */}
              <div className="absolute inset-0">

                {floorClickAreas.map(area => {
                  const floor = floors.find(
                    item => item.id === area.id
                  )

                  if (!floor) return null

                  const active = selectedFloor === floor.id

                  return (
                    <button
                      key={floor.id}
                      type="button"
                      onClick={() => selectFloor(floor.id)}
                      style={{
                        position: 'absolute',
                        top: `${area.top}%`,
                        left: '0%',
                        width: '100%',
                        height: `${area.height}%`,
                      }}
                      className={`border-y transition ${
                        active
                          ? 'border-blue-600 bg-blue-500/30'
                          : 'border-transparent hover:border-blue-400 hover:bg-blue-400/20'
                      }`}
                      aria-label={floor.label}
                    >
                      {/* Floor label on the left */}
                      <span
                        className={`absolute left-0 top-1/2 -translate-y-1/2 rounded-r-md px-2 py-1 text-[9px] font-bold whitespace-nowrap shadow-sm ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-white/95 text-slate-700'
                        }`}
                      >
                        {floor.label}
                      </span>
                    </button>
                  )
                })}

              </div>

            </div>
          </div>

          <div className="border-t border-slate-100 p-3">
            <p className="text-xs text-slate-500">
              Kiválasztott szint:
              <span className="ml-1 font-bold text-blue-700">
                {selectedFloorInfo?.label}
              </span>
            </p>
          </div>

        </section>

        {/* Keys panel */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white xl:col-span-3">

          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {selectedFloorInfo?.label}
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                {selectedFloor === 'basement'
                  ? 'Mesterkulcsok és nem teremhez rendelt kulcsok'
                  : 'Az emelethez tartozó termek és kulcsok'}
              </p>
            </div>

            <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
              {visibleKeys.length} kulcs
            </span>
          </div>

          {/* Search */}
          <div className="border-b border-slate-100 p-4">
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Terem keresése..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Loading */}
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Adatok betöltése...
            </div>
          ) : (
            <div className="max-h-[600px] space-y-3 overflow-y-auto p-4">

              {/* Normal floors */}
              {selectedFloor !== 'basement' &&
                visibleRooms.map(room => {
                  const roomKeys = keys.filter(
                    key => String(key.teremid) === String(room.id)
                  )

                  return (
                    <div
                      key={room.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <DoorOpen size={19} className="text-blue-600" />

                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Terem {room.teremszam}
                            </h3>

                            <p className="text-xs text-slate-500">
                              {room.epulet} · {room.ferohely} férőhely
                            </p>
                          </div>
                        </div>

                        <span className="text-xs text-slate-500">
                          {roomKeys.length} kulcs
                        </span>
                      </div>

                      {roomKeys.map(key => {
                        const status = getKeyStatus(key)

                        return (
                          <div
                            key={key.id}
                            className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 p-3"
                          >
                            <div className="flex items-center gap-3">
                              <KeyRound size={18} className="text-slate-500" />

                              <div>
                                <p className="text-sm font-semibold text-slate-800">
                                  K-{String(key.id).padStart(3, '0')}
                                </p>

                                {status.movement && !status.movement.visszaadva && (
                                  <div className="mt-1 space-y-1">
                                    <p className="flex items-center gap-1 text-xs text-slate-500">
                                      <User size={12} />
                                      {getUserName(status.movement.felhasznaloid)}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      {formatDateTime(status.movement.kiadasideje)}
                                      {' – '}
                                      {status.movement.visszaveteli_hatarido
                                        ? formatDateTime(status.movement.visszaveteli_hatarido)
                                        : 'nincs határidő'}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-2">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.color}`}>
                                {status.label}
                              </span>
                              {canManageKeys && status.movement && !status.movement.visszaadva && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => returnKey(status.movement)}
                                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-white disabled:opacity-50"
                                >
                                  {status.isScheduled ? 'Lemondás' : 'Visszavétel'}
                                </button>
                              )}
                              {canManageKeys && status.label === 'Elérhető' && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => startKeyIssue(key)}
                                  className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                >
                                  Kiadás
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}

                      {roomKeys.length === 0 && (
                        <p className="text-xs text-slate-400">
                          Ehhez a teremhez nincs kulcs rendelve.
                        </p>
                      )}
                    </div>
                  )
                })}

              {/* Basement keys */}
              {selectedFloor === 'basement' &&
                visibleKeys.map(key => {
                  const status = getKeyStatus(key)

                  return (
                    <div
                      key={key.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex items-center gap-3">
                        <KeyRound className="text-amber-600" />

                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            K-{String(key.id).padStart(3, '0')}
                          </p>

                          <p className="text-xs text-slate-500">
                            Nem teremhez rendelt kulcs
                          </p>
                        </div>
                      </div>

                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.color}`}>
                        {status.label}
                      </span>
                    </div>
                  )
                })}

              {/* Empty normal floor */}
              {selectedFloor !== 'basement' && visibleRooms.length === 0 && (
                <div className="p-8 text-center">
                  <DoorOpen size={30} className="mx-auto text-slate-300" />

                  <p className="mt-3 text-sm font-semibold text-slate-600">
                    Nincs terem ezen az emeleten.
                  </p>
                </div>
              )}

              {/* Empty basement */}
              {selectedFloor === 'basement' && visibleKeys.length === 0 && (
                <div className="p-8 text-center">
                  <KeyRound size={30} className="mx-auto text-slate-300" />

                  <p className="mt-3 text-sm font-semibold text-slate-600">
                    Nincs megjeleníthető kulcs.
                  </p>
                </div>
              )}

            </div>
          )}

          {/* Refresh */}
          <div className="border-t border-slate-100 p-4">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={15} />
              Adatok frissítése
            </button>
          </div>

        </section>
      </div>
    </div>
  )
}
