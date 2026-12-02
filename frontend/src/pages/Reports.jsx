
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Search,
  RefreshCw,
  ShieldCheck,
  Users,
  CalendarDays,
  Clock,
  Filter,
  AlertCircle,
  UserRound,
} from 'lucide-react'
import { apiFetch } from '../api'

function parseDate(value) {
  if (!value) return null

  const date = new Date(
    /[zZ]|[+-]\d{2}:\d{2}$/.test(value)
      ? value
      : `${value}Z`
  )

  return Number.isNaN(date.getTime()) ? null : date
}

function formatDate(value) {
  const date = parseDate(value)

  if (!date) return '—'

  return date.toLocaleDateString('hu-HU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

function formatTime(value) {
  const date = parseDate(value)

  if (!date) return '—'

  return date.toLocaleTimeString('hu-HU', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getActionStyle(action) {
  const value = action.toLowerCase()

  if (value.includes('törlés') || value.includes('visszavonás')) {
    return 'bg-rose-50 text-rose-700'
  }

  if (value.includes('létrehozás') || value.includes('regisztráció')) {
    return 'bg-emerald-50 text-emerald-700'
  }

  if (value.includes('bejelentkezés')) {
    return 'bg-blue-50 text-blue-700'
  }

  if (value.includes('kulcs')) {
    return 'bg-amber-50 text-amber-700'
  }

  return 'bg-slate-100 text-slate-700'
}

export default function Reports() {
  const [logs, setLogs] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('all')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [logsResponse, usersResponse] = await Promise.all([
        apiFetch('audit-log'),
        apiFetch('felhasznalok'),
      ])

      if (!logsResponse.ok) {
        if (logsResponse.status === 403) {
          throw new Error('Nincs jogosultságod az audit napló megtekintéséhez.')
        }

        throw new Error(`Audit API hiba: ${logsResponse.status}`)
      }

      if (!usersResponse.ok) {
        throw new Error(`Felhasználói API hiba: ${usersResponse.status}`)
      }

      const [logsData, usersData] = await Promise.all([
        logsResponse.json(),
        usersResponse.json(),
      ])

      setLogs(logsData.sort(
        (a, b) => b.id - a.id
      ))

      setUsers(usersData)
    } catch (err) {
      console.error('Audit log loading failed:', err)
      setError(err.message || 'Nem sikerült betölteni az audit naplót.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const userMap = useMemo(
    () => new Map(users.map(user => [user.id, user.nev])),
    [users]
  )

  const actionTypes = useMemo(
    () => [...new Set(logs.map(log => {
      const action = log.muvelet.split(':')[0].trim()
      return action
    }))].sort(),
    [logs]
  )

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const userName = userMap.get(log.felhasznaloid) ||
        `Felhasználó #${log.felhasznaloid}`

      const matchesSearch = [
        log.muvelet,
        userName,
        String(log.felhasznaloid),
        String(log.id),
      ].some(value =>
        value.toLowerCase().includes(search.toLowerCase())
      )

      const action = log.muvelet.split(':')[0].trim()
      const matchesAction =
        actionFilter === 'all' || action === actionFilter

      return matchesSearch && matchesAction
    })
  }, [logs, userMap, search, actionFilter])

  const todayLogs = logs.filter(log => {
    const date = parseDate(log.idobelyeg)
    const today = new Date()

    return date &&
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate()
  })

  const uniqueUsers = new Set(
    logs.map(log => log.felhasznaloid)
  ).size

  const stats = [
    {
      label: 'Összes esemény',
      value: logs.length,
      icon: Activity,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Mai események',
      value: todayLogs.length,
      icon: CalendarDays,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Aktív felhasználók',
      value: uniqueUsers,
      icon: Users,
      color: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'Eseménytípusok',
      value: actionTypes.length,
      icon: Filter,
      color: 'bg-amber-50 text-amber-600',
    },
  ]

  return (
    <div className="space-y-7">

      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-slate-500">
            Vezérlőpult / Riportok és audit
          </p>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Audit napló
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            A rendszerben végrehajtott műveletek és események
            visszakövethető áttekintése.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={loading ? 'animate-spin' : ''}
          />
          Frissítés
        </button>
      </section>

      {/* Admin information */}
      <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <ShieldCheck className="shrink-0 text-blue-600" size={21} />
        <div>
          <p className="text-sm font-semibold text-blue-900">
            Adminisztrátori audit felület
          </p>
          <p className="mt-0.5 text-xs text-blue-700">
            A napló a rendszerben rögzített műveleteket tartalmazza.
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

      {/* Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(stat => {
          const Icon = stat.icon

          return (
            <article
              key={stat.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/5"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">
                  {stat.label}
                </p>

                <div className={`rounded-xl p-3 ${stat.color}`}>
                  <Icon size={20} />
                </div>
              </div>

              <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
                {loading ? '—' : stat.value}
              </p>
            </article>
          )
        })}
      </section>

      {/* Audit table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/5">

        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              Eseménynapló
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              A backend által rögzített audit események.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Keresés művelet vagy felhasználó alapján..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              value={actionFilter}
              onChange={e => setActionFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-400"
            >
              <option value="all">Minden művelet</option>
              {actionTypes.map(action => (
                <option key={action} value={action}>
                  {action}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead className="bg-slate-50/80">
              <tr className="text-xs font-semibold text-slate-500">
                <th className="px-6 py-4">Azonosító</th>
                <th className="px-4 py-4">Felhasználó</th>
                <th className="px-4 py-4">Művelet</th>
                <th className="px-4 py-4">Dátum</th>
                <th className="px-4 py-4">Időpont</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map(log => {
                const userName = userMap.get(log.felhasznaloid) ||
                  `Felhasználó #${log.felhasznaloid}`

                return (
                  <tr
                    key={log.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        #{log.id}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                          <UserRound size={17} />
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {userName}
                          </p>
                          <p className="text-xs text-slate-400">
                            ID: {log.felhasznaloid}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${getActionStyle(log.muvelet)}`}>
                        {log.muvelet}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-600">
                      {formatDate(log.idobelyeg)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <Clock size={15} className="text-slate-400" />
                        {formatTime(log.idobelyeg)}
                      </div>
                    </td>
                  </tr>
                )
              })}

              {!loading && !error && filteredLogs.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center"
                  >
                    <Activity
                      size={30}
                      className="mx-auto mb-3 text-slate-300"
                    />

                    <p className="text-sm font-semibold text-slate-700">
                      Nem található esemény
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Próbálj más keresési feltételeket használni.
                    </p>
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    Audit napló betöltése...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col justify-between gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <p className="text-xs text-slate-500">
            Megjelenített események: {filteredLogs.length} / {logs.length}
          </p>

          <p className="text-xs text-slate-400">
            Rendezés: legújabb események elöl
          </p>
        </div>
      </section>
    </div>
  )
}
