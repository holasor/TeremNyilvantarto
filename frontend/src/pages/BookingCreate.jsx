
import { useEffect, useState } from 'react'
import {
  CalendarDays,
  Clock,
  DoorOpen,
  Users,
  Monitor,
  Building2,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Loader2,
  FileText,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../api'

export default function BookingCreate() {
  const navigate = useNavigate()

  const [rooms, setRooms] = useState([])
  const [loadingRooms, setLoadingRooms] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [form, setForm] = useState({
    teremid: '',
    datum: '',
    kezdet: '',
    veg: '',
    specialis_igeny: '',
  })

  // Get the currently logged-in user
  const getLoggedInUser = () => {
    try {
      return JSON.parse(
        sessionStorage.getItem('loggedInUser') || 'null'
      )
    } catch {
      return null
    }
  }

  const loggedInUser = getLoggedInUser()

  // Support both possible login response structures
  const userId =
    loggedInUser?.user?.id ?? loggedInUser?.id

  const username =
    loggedInUser?.user?.nev ??
    loggedInUser?.nev ??
    loggedInUser?.username ??
    ''

  // Load available classrooms
  useEffect(() => {
    const loadRooms = async () => {
      try {
        setLoadingRooms(true)
        setError('')

        const response = await apiFetch('/termek')

        if (!response.ok) {
          throw new Error('Nem sikerült betölteni a termeket.')
        }

        const data = await response.json()

        setRooms(data)

      } catch (err) {
        setError(err.message)
      } finally {
        setLoadingRooms(false)
      }
    }

    loadRooms()
  }, [])

  // Update form fields
  const handleChange = (e) => {
    const { name, value } = e.target

    setForm(prev => ({
      ...prev,
      [name]: value,
    }))

    setError('')
    setSuccess('')
  }

  // Selected classroom
    const selectedRoom = rooms.find(
    room => room.id === form.teremid
    )

    // Filter rooms by requested equipment
    const filteredRooms = rooms.filter(room => {
    const search = form.specialis_igeny
        .trim()
        .toLowerCase()

    if (!search) return true

    return (room.felszereles || '')
        .toLowerCase()
        .includes(search)
    })

  // Convert local date and time to UTC ISO format
  const toISOString = (date, time) => {
        return `${date}T${time}:00`
    }

  // Submit reservation
  const handleSubmit = async (e) => {
    e.preventDefault()

    setError('')
    setSuccess('')

    if (!userId) {
      setError(
        'Nem sikerült azonosítani a bejelentkezett felhasználót. Jelentkezz be újra.'
      )
      return
    }

    if (!form.teremid || !form.datum || !form.kezdet || !form.veg) {
      setError('Kérlek, tölts ki minden kötelező mezőt.')
      return
    }

    const start = new Date(`${form.datum}T${form.kezdet}`)
    const end = new Date(`${form.datum}T${form.veg}`)

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setError('Érvénytelen dátum vagy időpont.')
      return
    }

    if (start <= new Date()) {
      setError('A foglalás kezdete csak jövőbeli időpont lehet.')
      return
    }

    if (end <= start) {
      setError('A befejezés időpontjának későbbinek kell lennie a kezdésnél.')
      return
    }

    try {
      setSubmitting(true)

      const payload = {
        felhasznaloid: userId,
        teremid: form.teremid,
        kezdet: toISOString(form.datum, form.kezdet),
        veg: toISOString(form.datum, form.veg),
        specialis_igeny: form.specialis_igeny.trim(),
      }

      const response = await apiFetch('/foglalasok', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        const message =
          typeof data.detail === 'string'
            ? data.detail
            : 'A foglalást nem sikerült létrehozni.'

        throw new Error(message)
      }

      setSuccess('A teremfoglalás sikeresen létrejött!')

      setForm({
        teremid: '',
        datum: '',
        kezdet: '',
        veg: '',
        specialis_igeny: '',
      })

      // Navigate to bookings after successful creation
      setTimeout(() => {
        navigate('/foglalasok')
      }, 1500)

    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  // Today's date in local YYYY-MM-DD format
  const today = (() => {
    const date = new Date()
    const offset = date.getTimezoneOffset() * 60000

    return new Date(date.getTime() - offset)
      .toISOString()
      .split('T')[0]
  })()

  return (
    <div className="mx-auto max-w-5xl">

      {/* Page heading */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

        <div>
          <button
            type="button"
            onClick={() => navigate('/foglalasok')}
            className="mb-4 flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-blue-600"
          >
            <ArrowLeft size={17} />
            Vissza a foglalásokhoz
          </button>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Új teremfoglalás
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Válaszd ki a termet és add meg a foglalás időpontját.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700">
          <CalendarDays size={19} />
          Teremfoglalás
        </div>

      </div>

      {/* Notifications */}
      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
          <p>{success}</p>
        </div>
      )}

      <form onSubmit={handleSubmit}>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">

          {/* Main form */}
          <div className="space-y-6 lg:col-span-2">

            {/* Room selection */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

              <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <DoorOpen size={21} />
                </div>

                <div>
                  <h2 className="font-semibold text-slate-900">
                    Terem kiválasztása
                  </h2>
                  <p className="text-xs text-slate-500">
                    Válaszd ki a lefoglalni kívánt termet.
                  </p>
                </div>
              </div>

              <div className="p-6">

                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Elérhető termek *
                </label>

                {loadingRooms ? (
                  <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
                    <Loader2 size={18} className="animate-spin" />
                    Termek betöltése...
                  </div>
                ) : filteredRooms.length === 0 ? (
                  <div className="rounded-xl bg-amber-50 p-5 text-center text-sm text-amber-700">
                        Nincs olyan terem, amely rendelkezik a keresett felszereléssel.
                    </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                    {filteredRooms.map(room => {
                      const selected = form.teremid === room.id

                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => {
                            setForm(prev => ({
                              ...prev,
                              teremid: room.id,
                            }))
                            setError('')
                          }}
                          className={`rounded-xl border p-4 text-left transition ${
                            selected
                              ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-100'
                              : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                          }`}
                        >

                          <div className="mb-3 flex items-center justify-between">

                            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                              selected
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}>
                              <Building2 size={20} />
                            </div>

                            {selected && (
                              <CheckCircle2
                                size={20}
                                className="text-blue-600"
                              />
                            )}

                          </div>

                          <p className="font-semibold text-slate-900">
                            {room.teremszam}
                          </p>

                          <p className="mt-1 text-xs text-slate-500">
                            {room.epulet}
                          </p>

                          <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                            <Users size={15} />
                            {room.ferohely} fő
                          </div>

                          {room.felszereles && (
                            <div className="mt-2 flex items-start gap-2 text-xs text-slate-500">
                              <Monitor size={14} className="mt-0.5 shrink-0" />
                              <span>{room.felszereles}</span>
                            </div>
                          )}

                        </button>
                      )
                    })}

                  </div>
                )}

              </div>
            </section>

            {/* Date and time */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

              <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-5">

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <CalendarDays size={21} />
                </div>

                <div>
                  <h2 className="font-semibold text-slate-900">
                    Foglalás időpontja
                  </h2>
                  <p className="text-xs text-slate-500">
                    Add meg a kívánt dátumot és időtartamot.
                  </p>
                </div>

              </div>

              <div className="grid grid-cols-1 gap-5 p-6 sm:grid-cols-2">

                <div className="sm:col-span-2">
                  <label
                    htmlFor="datum"
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    Foglalás dátuma *
                  </label>

                  <div className="relative">
                    <CalendarDays
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      id="datum"
                      name="datum"
                      type="date"
                      min={today}
                      value={form.datum}
                      onChange={handleChange}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="kezdet"
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    Kezdési időpont *
                  </label>

                  <div className="relative">
                    <Clock
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      id="kezdet"
                      name="kezdet"
                      type="time"
                      value={form.kezdet}
                      onChange={handleChange}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="veg"
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    Befejezési időpont *
                  </label>

                  <div className="relative">
                    <Clock
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      id="veg"
                      name="veg"
                      type="time"
                      value={form.veg}
                      onChange={handleChange}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

              </div>
            </section>

            {/* Special requirements */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

              <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-5">

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <FileText size={21} />
                </div>

                <div>
                  <h2 className="font-semibold text-slate-900">
                    Speciális igények
                  </h2>
                  <p className="text-xs text-slate-500">
                    Opcionális kiegészítő információk.
                  </p>
                </div>

              </div>

              <div className="p-6">

                <label
                  htmlFor="specialis_igeny"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Megjegyzés
                </label>

                <textarea
                  id="specialis_igeny"
                  name="specialis_igeny"
                  rows={4}
                  maxLength={1000}
                  value={form.specialis_igeny}
                  onChange={handleChange}
                  placeholder="Például: projektor, számítógépek, speciális teremelrendezés..."
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />

                <p className="mt-2 text-right text-xs text-slate-400">
                  {form.specialis_igeny.length}/1000 karakter
                </p>

              </div>
            </section>

          </div>

          {/* Booking summary */}
          <div className="space-y-6">

            <section className="sticky top-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

              <div className="border-b border-slate-100 px-5 py-5">
                <h2 className="font-semibold text-slate-900">
                  Foglalás összesítése
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Ellenőrizd az adatokat beküldés előtt.
                </p>
              </div>

              <div className="space-y-5 p-5">

                <div>
                  <p className="mb-1 text-xs font-medium text-slate-400">
                    FOGLALÓ
                  </p>

                  <p className="text-sm font-semibold text-slate-800">
                    {username || 'Bejelentkezett felhasználó'}
                  </p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-medium text-slate-400">
                    KIVÁLASZTOTT TEREM
                  </p>

                  <p className="text-sm font-semibold text-slate-800">
                    {selectedRoom?.teremszam || 'Nincs kiválasztva'}
                  </p>

                  {selectedRoom && (
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedRoom.epulet} · {selectedRoom.ferohely} fő
                    </p>
                  )}
                </div>

                <div>
                  <p className="mb-1 text-xs font-medium text-slate-400">
                    DÁTUM
                  </p>

                  <p className="text-sm font-semibold text-slate-800">
                    {form.datum
                      ? new Date(`${form.datum}T12:00:00`).toLocaleDateString('hu-HU')
                      : 'Nincs kiválasztva'}
                  </p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-medium text-slate-400">
                    IDŐTARTAM
                  </p>

                  <p className="text-sm font-semibold text-slate-800">
                    {form.kezdet && form.veg
                      ? `${form.kezdet} – ${form.veg}`
                      : 'Nincs megadva'}
                  </p>
                </div>

                <div className="border-t border-slate-100 pt-5">

                  <div className="mb-3 flex items-start gap-2 text-xs leading-5 text-slate-500">
                    <AlertCircle size={16} className="mt-0.5 shrink-0 text-blue-500" />
                    A foglalás csak akkor jön létre, ha a terem a kiválasztott időszakban szabad.
                  </div>

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      loadingRooms ||
                      rooms.length === 0
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Foglalás folyamatban...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={18} />
                        Foglalás létrehozása
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/foglalasok')}
                    disabled={submitting}
                    className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    Mégse
                  </button>

                </div>

              </div>
            </section>

          </div>

        </div>

      </form>

    </div>
  )
}
