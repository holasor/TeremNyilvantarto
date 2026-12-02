import { useEffect, useState } from 'react'
import {
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { apiFetch } from '../api'

const emptyRoom = {
  id: '',
  teremszam: '',
  ferohely: '',
  epulet: '',
  felszereles: '',
}

export default function RoomManagement({ isAdmin = false }) {
  const [rooms, setRooms] = useState([])
  const [keys, setKeys] = useState([])
  const [keyEdits, setKeyEdits] = useState({})
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [isCreating, setIsCreating] = useState(false)
  const [form, setForm] = useState(emptyRoom)
  const [loading, setLoading] = useState(true)
  const [loadingKeyData, setLoadingKeyData] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savingKeyId, setSavingKeyId] = useState(null)
  const [deletingRoomId, setDeletingRoomId] = useState(null)
  const [deletingKeyId, setDeletingKeyId] = useState(null)
  const [addingKeyRoomId, setAddingKeyRoomId] = useState(null)
  const [error, setError] = useState('')
  const [keyDataError, setKeyDataError] = useState('')
  const [message, setMessage] = useState('')

  async function loadRooms() {
    setLoading(true)
    setError('')

    try {
      const response = await apiFetch('termek')
      if (!response.ok) {
        throw new Error('Nem sikerült betölteni a termeket.')
      }
      setRooms(await response.json())
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  async function loadKeyData() {
    setLoadingKeyData(true)
    setKeyDataError('')

    try {
      const response = await apiFetch('kulcsok')
      if (!response.ok) {
        throw new Error(
          `Nem sikerült betölteni a kulcsadatokat (${response.status}).`
        )
      }

      const keyData = await response.json()
      setKeys(keyData)
      setKeyEdits(Object.fromEntries(
        keyData.map((key) => [
          key.id,
          { nev: key.nev || '', teremid: key.teremid },
        ])
      ))
    } catch (loadError) {
      setKeyDataError(loadError.message)
    } finally {
      setLoadingKeyData(false)
    }
  }

  useEffect(() => {
    loadRooms()
    if (isAdmin) {
      loadKeyData()
    }
  }, [isAdmin])

  function startEditing(room) {
    setSelectedRoom(room)
    setIsCreating(false)
    setForm({
      id: room.id,
      teremszam: room.teremszam,
      ferohely: String(room.ferohely),
      epulet: room.epulet,
      felszereles: room.felszereles || '',
    })
    setError('')
    setMessage('')
  }

  function startCreating() {
    setSelectedRoom(null)
    setIsCreating(true)
    setForm(emptyRoom)
    setError('')
    setMessage('')
  }

  function cancelEditing() {
    setSelectedRoom(null)
    setIsCreating(false)
    setForm(emptyRoom)
  }

  async function saveRoom(event) {
    event.preventDefault()
    if (!selectedRoom && !isCreating) return
    const isEditing = Boolean(selectedRoom)

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const response = await apiFetch(
        isEditing
          ? `termek/${encodeURIComponent(selectedRoom.id)}`
          : 'termek',
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            ferohely: Number(form.ferohely),
          }),
        }
      )

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Nem sikerült módosítani a termet.')
      }

      const updatedRoom = await response.json()
      setRooms((previous) => isEditing
        ? previous.map((room) =>
            room.id === selectedRoom.id ? updatedRoom : room
          )
        : [...previous, updatedRoom]
      )
      if (isEditing && selectedRoom.id !== updatedRoom.id) {
        setKeys((previous) =>
          previous.map((key) =>
            key.teremid === selectedRoom.id
              ? { ...key, teremid: updatedRoom.id }
              : key
          )
        )
        setKeyEdits((previous) => Object.fromEntries(
          Object.entries(previous).map(([keyId, edit]) => [
            keyId,
            String(edit.teremid) === String(selectedRoom.id)
              ? { ...edit, teremid: updatedRoom.id }
              : edit,
          ])
        ))
      } else if (!isEditing && isAdmin) {
        await loadKeyData()
      }
      setMessage(isEditing
        ? `${updatedRoom.id} terem adatai frissültek.`
        : `${updatedRoom.id} terem és alapértelmezett kulcsa létrejött.`
      )
      cancelEditing()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function deleteRoom(room) {
    const confirmed = window.confirm(
      `Biztosan törlöd a(z) ${room.id} (${room.teremszam}) termet?`
    )
    if (!confirmed) return

    setDeletingRoomId(room.id)
    setError('')
    setMessage('')

    try {
      const response = await apiFetch(
        `termek/${encodeURIComponent(room.id)}`,
        { method: 'DELETE' }
      )

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Nem sikerült törölni a termet.')
      }

      setRooms((previous) =>
        previous.filter((item) => item.id !== room.id)
      )
      const deletedKeyIds = keys
        .filter((key) => key.teremid === room.id)
        .map((key) => key.id)
      setKeys((previous) =>
        previous.filter((key) => key.teremid !== room.id)
      )
      setKeyEdits((previous) => {
        const remaining = { ...previous }
        deletedKeyIds.forEach((keyId) => delete remaining[keyId])
        return remaining
      })
      if (selectedRoom?.id === room.id) {
        cancelEditing()
      }
      setMessage(`${room.id} terem törölve.`)
    } catch (deleteError) {
      setError(deleteError.message)
    } finally {
      setDeletingRoomId(null)
    }
  }

  async function addKey(room) {
    setAddingKeyRoomId(room.id)
    setError('')
    setMessage('')

    try {
      const response = await apiFetch('kulcsok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teremid: room.id }),
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Nem sikerült kulcsot létrehozni.')
      }

      const createdKey = await response.json()
      setKeys((previous) => [...previous, createdKey])
      setKeyEdits((previous) => ({
        ...previous,
        [createdKey.id]: {
          nev: createdKey.nev || '',
          teremid: createdKey.teremid,
        },
      }))
      setMessage(`Új kulcs jött létre a(z) ${room.id} teremhez.`)
    } catch (addKeyError) {
      setError(addKeyError.message)
    } finally {
      setAddingKeyRoomId(null)
    }
  }

  async function saveKey(event, key) {
    event.preventDefault()
    const edit = keyEdits[key.id]
    if (!edit) return

    setSavingKeyId(key.id)
    setError('')
    setMessage('')

    try {
      const response = await apiFetch(`kulcsok/${key.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(edit),
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Nem sikerült módosítani a kulcsot.')
      }

      const updatedKey = await response.json()
      setKeys((previous) =>
        previous.map((item) => item.id === key.id
          ? { ...updatedKey, statusz: item.statusz }
          : item
        )
      )
      setKeyEdits((previous) => ({
        ...previous,
        [key.id]: {
          nev: updatedKey.nev || '',
          teremid: updatedKey.teremid,
        },
      }))
      setMessage(`A K-${String(key.id).padStart(3, '0')} kulcs adatai frissültek.`)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSavingKeyId(null)
    }
  }

  function resetKeyEdit(key) {
    setKeyEdits((previous) => ({
      ...previous,
      [key.id]: { nev: key.nev || '', teremid: key.teremid },
    }))
  }

  async function deleteKey(key) {
    const confirmed = window.confirm(
      `Biztosan törlöd a K-${String(key.id).padStart(3, '0')} kulcsot?`
    )
    if (!confirmed) return

    setDeletingKeyId(key.id)
    setError('')
    setMessage('')

    try {
      const response = await apiFetch(`kulcsok/${key.id}`, {
        method: 'DELETE',
      })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Nem sikerült törölni a kulcsot.')
      }

      const result = await response.json()
      setKeys((previous) => previous.filter((item) => item.id !== key.id))
      setKeyEdits((previous) => {
        const remaining = { ...previous }
        delete remaining[key.id]
        return remaining
      })
      setMessage(result.message || `A K-${String(key.id).padStart(3, '0')} kulcs törölve.`)
    } catch (deleteError) {
      setError(deleteError.message)
    } finally {
      setDeletingKeyId(null)
    }
  }

  const normalizedRoomNumber = String(form.teremszam || '')
    .trim()
    .toLocaleLowerCase()
  const matchingRooms = normalizedRoomNumber
    ? rooms.filter((room) =>
        String(room.teremszam || '').trim().toLocaleLowerCase() ===
          normalizedRoomNumber &&
        room.id !== selectedRoom?.id
      )
    : []

  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm text-slate-500">Vezérlőpult / Termek</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Termek és kulcsok
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          A termek adatai és felszerelése.
          {isAdmin && ' Új termet adhatsz hozzá, vagy szerkesztheted a meglévőket.'}
        </p>
      </header>

      {error && (
        <div
          className="flex items-center justify-between rounded-xl bg-rose-50 p-4 text-sm text-rose-700"
          role="alert"
        >
          {error}
          <button type="button" onClick={loadRooms} aria-label="Újrapróbálás">
            <RefreshCw size={17} />
          </button>
        </div>
      )}

      {message && (
        <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700" role="status">
          {message}
        </p>
      )}

      {isAdmin && (
        <button
          type="button"
          onClick={startCreating}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={16} />
          Új terem hozzáadása
        </button>
      )}

      {(selectedRoom || isCreating) && (
        <form
          onSubmit={saveRoom}
          className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-slate-900">
              {isCreating ? 'Új terem hozzáadása' : `Terem szerkesztése · ${selectedRoom.id}`}
            </h2>
            <button
              type="button"
              onClick={cancelEditing}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Szerkesztés megszakítása"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm text-slate-600">
              Azonosító
              <input
                required
                value={form.id}
                onChange={(event) =>
                  setForm({ ...form, id: event.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-600">
              Teremszám
              <input
                required
                value={form.teremszam}
                onChange={(event) =>
                  setForm({ ...form, teremszam: event.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-600">
              Férőhely
              <input
                required
                min="1"
                type="number"
                value={form.ferohely}
                onChange={(event) =>
                  setForm({ ...form, ferohely: event.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-600">
              Épület
              <input
                required
                value={form.epulet}
                onChange={(event) =>
                  setForm({ ...form, epulet: event.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-600">
              Felszerelés
              <input
                value={form.felszereles}
                onChange={(event) =>
                  setForm({ ...form, felszereles: event.target.value })
                }
                placeholder="pl. projektor, labor"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
          </div>

          {matchingRooms.length > 0 && (
            <p
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
              role="status"
              aria-live="polite"
            >
              Figyelem: a(z) „{form.teremszam.trim()}” teremszám már szerepel
              {matchingRooms.length === 1 ? ' egy másik teremnél' : ` ${matchingRooms.length} másik teremnél`}.
              Mentés után legalább két teremnek lesz azonos teremszáma.
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Save size={16} />
            {saving
              ? 'Mentés...'
              : isCreating
                ? 'Terem hozzáadása'
                : 'Módosítások mentése'}
          </button>
        </form>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-4 font-semibold text-slate-900">
          Nyilvántartott termek
        </div>
        {loading ? (
          <p className="p-5 text-sm text-slate-500">Termek betöltése...</p>
        ) : rooms.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Még nincs rögzített terem.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Azonosító</th>
                  <th className="px-4 py-3">Teremszám</th>
                  <th className="px-4 py-3">Épület</th>
                  <th className="px-4 py-3">Férőhely</th>
                  <th className="px-4 py-3">Felszerelés</th>
                  {isAdmin && <th className="px-4 py-3">Művelet</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rooms.map((room) => (
                  <tr key={room.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{room.id}</td>
                    <td className="px-4 py-3 text-slate-600">{room.teremszam}</td>
                    <td className="px-4 py-3 text-slate-600">{room.epulet}</td>
                    <td className="px-4 py-3 text-slate-600">{room.ferohely}</td>
                    <td className="px-4 py-3 text-slate-600">{room.felszereles || '—'}</td>
                    {isAdmin && (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => startEditing(room)}
                            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-blue-700 hover:bg-blue-50"
                          >
                            <Pencil size={15} />
                            Szerkesztés
                          </button>
                          <button
                            type="button"
                            onClick={() => addKey(room)}
                            disabled={addingKeyRoomId !== null}
                            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
                          >
                            <KeyRound size={15} />
                            {addingKeyRoomId === room.id
                              ? 'Kulcs létrehozása...'
                              : 'Kulcs hozzáadása'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRoom(room)}
                            disabled={deletingRoomId === room.id}
                            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                          >
                            <Trash2 size={15} />
                            {deletingRoomId === room.id ? 'Törlés...' : 'Törlés'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isAdmin && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <div>
              <h2 className="font-semibold text-slate-900">Kulcsszerkesztő</h2>
              <p className="mt-1 text-sm text-slate-500">
                A kulcs neve és teremhez rendelése itt módosítható. Előzménnyel rendelkező kulcsot nem lehet törölni.
              </p>
            </div>
            <button
              type="button"
              onClick={loadKeyData}
              disabled={loadingKeyData}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={15} />
              Frissítés
            </button>
          </div>

          {keyDataError && (
            <p className="m-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700" role="alert">
              {keyDataError}
            </p>
          )}

          {loadingKeyData || loading ? (
            <p className="p-5 text-sm text-slate-500">Kulcsadatok betöltése...</p>
          ) : keys.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Nincs nyilvántartott kulcs.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Kulcs</th>
                    <th className="px-4 py-3">Állapot</th>
                    <th className="px-4 py-3">Név és terem</th>
                    <th className="px-4 py-3">Művelet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {keys.map((key) => {
                    const edit = keyEdits[key.id] || {
                      nev: key.nev || '',
                      teremid: key.teremid,
                    }
                    const hasChanges = edit.nev !== (key.nev || '') ||
                      String(edit.teremid) !== String(key.teremid)

                    return (
                      <tr key={key.id} className="align-top">
                        <td className="space-y-1 px-4 py-4">
                          <p className="font-semibold text-slate-900">
                            K-{String(key.id).padStart(3, '0')}
                          </p>
                          <p className="text-slate-500">ID: {key.id}</p>
                        </td>
                        <td className="px-4 py-4 text-slate-600">{key.statusz}</td>
                        <td className="px-4 py-4">
                          <form
                            onSubmit={(event) => saveKey(event, key)}
                            className="grid gap-3 sm:grid-cols-2"
                          >
                            <label className="space-y-1 text-xs text-slate-600">
                              Kulcs neve
                              <input
                                maxLength="100"
                                value={edit.nev}
                                onChange={(event) =>
                                  setKeyEdits((previous) => ({
                                    ...previous,
                                    [key.id]: {
                                      ...edit,
                                      nev: event.target.value,
                                    },
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              />
                            </label>
                            <label className="space-y-1 text-xs text-slate-600">
                              Hozzárendelt terem
                              <select
                                required
                                value={edit.teremid}
                                onChange={(event) =>
                                  setKeyEdits((previous) => ({
                                    ...previous,
                                    [key.id]: {
                                      ...edit,
                                      teremid: event.target.value,
                                    },
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              >
                                {rooms.map((room) => (
                                  <option key={room.id} value={room.id}>
                                    {room.teremszam} ({room.epulet}) · {room.id}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <div className="flex flex-wrap gap-2 sm:col-span-2">
                              <button
                                type="submit"
                                disabled={!hasChanges || savingKeyId === key.id}
                                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                <Save size={14} />
                                {savingKeyId === key.id ? 'Mentés...' : 'Mentés'}
                              </button>
                              {hasChanges && (
                                <button
                                  type="button"
                                  onClick={() => resetKeyEdit(key)}
                                  disabled={savingKeyId === key.id}
                                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  Mégse
                                </button>
                              )}
                            </div>
                          </form>
                        </td>
                        <td className="px-4 py-4">
                          <button
                            type="button"
                            onClick={() => deleteKey(key)}
                            disabled={deletingKeyId === key.id}
                            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                            {deletingKeyId === key.id ? 'Törlés...' : 'Törlés'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
