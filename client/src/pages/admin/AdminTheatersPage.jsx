import { useCallback, useEffect, useState } from 'react'
import {
  createTheater,
  deleteTheater,
  fetchTheaters,
  updateTheater,
} from '../../services/theaterShowService.js'
import { extractErrorMessage } from '../../services/api.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import Pagination from '../../components/Pagination.jsx'
import ConfirmationDialog from '../../components/ConfirmationDialog.jsx'

function buildRowDefinitions(seatLayout = []) {
  if (!Array.isArray(seatLayout) || seatLayout.length === 0) {
    return [
      { rowLabel: 'A', seatCount: 6, category: 'regular' },
      { rowLabel: 'B', seatCount: 6, category: 'premium' },
    ]
  }

  const rowMap = new Map()
  for (const seat of seatLayout) {
    const match = String(seat.seatNumber || '').match(/^([A-Za-z]+)(\d+)$/)
    const rowLabel = match ? match[1].toUpperCase() : 'R'
    const cat = String(seat.category || 'regular').toLowerCase()
    const current = rowMap.get(rowLabel) || { rowLabel, seatCount: 0, category: cat }
    current.seatCount += 1
    rowMap.set(rowLabel, current)
  }

  return Array.from(rowMap.values())
}

function expandRowsToLayout(rowDefs) {
  const layout = []
  for (const row of rowDefs) {
    const label = String(row.rowLabel || '').trim().toUpperCase()
    const count = Number(row.seatCount)
    const category = String(row.category || 'regular').trim().toLowerCase()
    if (!label || !Number.isInteger(count) || count < 1) continue
    for (let i = 1; i <= count; i += 1) {
      layout.push({ seatNumber: `${label}${i}`, category })
    }
  }
  return layout
}

function createEmptyForm() {
  return {
    name: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    screens: [
      {
        screenNumber: 1,
        name: 'Screen 1',
        rowDefs: [
          { rowLabel: 'A', seatCount: 6, category: 'regular' },
          { rowLabel: 'B', seatCount: 6, category: 'premium' },
        ],
      },
    ],
  }
}

export default function AdminTheatersPage() {
  const [theaters, setTheaters] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(createEmptyForm)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadTheaters = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const data = await fetchTheaters(
          { search: debouncedSearch || undefined, page, limit: 10 },
          signal
        )
        setTheaters(data.theaters || [])
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 })
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load theaters.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [debouncedSearch, page]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadTheaters(controller.signal)
    return () => controller.abort()
  }, [loadTheaters])

  const openCreateForm = () => {
    setEditingId(null)
    setForm(createEmptyForm())
    setFormError('')
    setActionError('')
    setActionSuccess('')
    setFormOpen(true)
  }

  const openEditForm = (theater) => {
    setEditingId(theater._id)
    setForm({
      name: theater.name || '',
      address: theater.location?.address || '',
      city: theater.location?.city || '',
      state: theater.location?.state || '',
      pincode: theater.location?.pincode || '',
      screens: (theater.screens || []).map((scr) => ({
        screenNumber: scr.screenNumber,
        name: scr.name,
        rowDefs: buildRowDefinitions(scr.seatLayout),
      })),
    })
    setFormError('')
    setActionError('')
    setActionSuccess('')
    setFormOpen(true)
  }

  const addScreen = () => {
    setForm((prev) => {
      const nextNum =
        prev.screens.reduce((max, s) => Math.max(max, Number(s.screenNumber) || 0), 0) + 1
      return {
        ...prev,
        screens: [
          ...prev.screens,
          {
            screenNumber: nextNum,
            name: `Screen ${nextNum}`,
            rowDefs: [{ rowLabel: 'A', seatCount: 6, category: 'regular' }],
          },
        ],
      }
    })
  }

  const removeScreen = (index) => {
    setForm((prev) => ({
      ...prev,
      screens: prev.screens.filter((_, idx) => idx !== index),
    }))
  }

  const updateScreenField = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      screens: prev.screens.map((scr, idx) => (idx === index ? { ...scr, [field]: value } : scr)),
    }))
  }

  const addRowDef = (screenIndex) => {
    setForm((prev) => ({
      ...prev,
      screens: prev.screens.map((scr, idx) => {
        if (idx !== screenIndex) return scr
        const nextCharCode = 65 + scr.rowDefs.length
        const nextLabel = nextCharCode <= 90 ? String.fromCharCode(nextCharCode) : `R${scr.rowDefs.length + 1}`
        return {
          ...scr,
          rowDefs: [...scr.rowDefs, { rowLabel: nextLabel, seatCount: 6, category: 'regular' }],
        }
      }),
    }))
  }

  const updateRowDef = (screenIndex, rowIndex, field, value) => {
    setForm((prev) => ({
      ...prev,
      screens: prev.screens.map((scr, idx) => {
        if (idx !== screenIndex) return scr
        return {
          ...scr,
          rowDefs: scr.rowDefs.map((row, rIdx) => (rIdx === rowIndex ? { ...row, [field]: value } : row)),
        }
      }),
    }))
  }

  const removeRowDef = (screenIndex, rowIndex) => {
    setForm((prev) => ({
      ...prev,
      screens: prev.screens.map((scr, idx) => {
        if (idx !== screenIndex) return scr
        return {
          ...scr,
          rowDefs: scr.rowDefs.filter((_, rIdx) => rIdx !== rowIndex),
        }
      }),
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    setActionError('')
    setActionSuccess('')

    if (!form.name.trim() || !form.address.trim() || !form.city.trim() || !form.state.trim() || !form.pincode.trim()) {
      setFormError('Theater name and full location details are required.')
      return
    }
    if (form.screens.length === 0) {
      setFormError('At least one screen is required.')
      return
    }

    const screensPayload = []
    for (const scr of form.screens) {
      const screenNumber = Number(scr.screenNumber)
      if (!Number.isInteger(screenNumber) || screenNumber < 1 || !scr.name.trim()) {
        setFormError('Each screen needs a valid integer screen number and name.')
        return
      }
      const seatLayout = expandRowsToLayout(scr.rowDefs)
      if (seatLayout.length === 0) {
        setFormError(`Screen ${screenNumber} must generate at least 1 seat.`)
        return
      }
      screensPayload.push({
        screenNumber,
        name: scr.name.trim(),
        totalSeats: seatLayout.length,
        seatLayout,
      })
    }

    const payload = {
      name: form.name.trim(),
      location: {
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
      },
      screens: screensPayload,
    }

    setSubmitting(true)
    try {
      if (editingId) {
        await updateTheater(editingId, payload)
        setActionSuccess(`Updated theater "${payload.name}".`)
      } else {
        await createTheater(payload)
        setActionSuccess(`Created theater "${payload.name}".`)
      }
      setFormOpen(false)
      await loadTheaters()
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Unable to save theater.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setActionError('')
    setActionSuccess('')
    try {
      await deleteTheater(deleteTarget._id)
      setActionSuccess(`Deleted theater "${deleteTarget.name}".`)
      setDeleteTarget(null)
      await loadTheaters()
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to delete theater.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">Manage Theaters &amp; Screens</h1>
          <p className="im-muted small mb-0">
            Configure venues, embedded screens, and seat layouts ({pagination.total || 0} total).
          </p>
        </div>
        <button type="button" className="btn btn-sm im-btn-primary" onClick={openCreateForm}>
          + Add Theater
        </button>
      </div>

      {actionSuccess && (
        <div className="alert alert-success py-2 small" role="status">
          {actionSuccess}
        </div>
      )}
      <ErrorMessage message={actionError} />

      {formOpen && (
        <section className="im-card p-3 p-md-4 mb-4" aria-labelledby="theater-form-title">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <h2 id="theater-form-title" className="h5 mb-0">
              {editingId ? 'Edit Theater' : 'Add New Theater'}
            </h2>
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              onClick={() => setFormOpen(false)}
              disabled={submitting}
            >
              Close
            </button>
          </div>

          <ErrorMessage message={formError} />

          <form onSubmit={handleSubmit} noValidate>
            <div className="row g-3 mb-4">
              <div className="col-md-6">
                <label htmlFor="theater-name" className="form-label">
                  Theater Name
                </label>
                <input
                  id="theater-name"
                  type="text"
                  className="form-control"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  required
                />
              </div>
              <div className="col-md-6">
                <label htmlFor="theater-address" className="form-label">
                  Street Address
                </label>
                <input
                  id="theater-address"
                  type="text"
                  className="form-control"
                  value={form.address}
                  onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                  required
                />
              </div>
              <div className="col-md-4">
                <label htmlFor="theater-city" className="form-label">
                  City
                </label>
                <input
                  id="theater-city"
                  type="text"
                  className="form-control"
                  value={form.city}
                  onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                  required
                />
              </div>
              <div className="col-md-4">
                <label htmlFor="theater-state" className="form-label">
                  State
                </label>
                <input
                  id="theater-state"
                  type="text"
                  className="form-control"
                  value={form.state}
                  onChange={(e) => setForm((prev) => ({ ...prev, state: e.target.value }))}
                  required
                />
              </div>
              <div className="col-md-4">
                <label htmlFor="theater-pincode" className="form-label">
                  Pincode
                </label>
                <input
                  id="theater-pincode"
                  type="text"
                  className="form-control"
                  value={form.pincode}
                  onChange={(e) => setForm((prev) => ({ ...prev, pincode: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="d-flex align-items-center justify-content-between mb-2">
              <h3 className="h6 mb-0">Screens &amp; Seat Layouts</h3>
              <button type="button" className="btn btn-sm btn-outline-light" onClick={addScreen}>
                + Add Screen
              </button>
            </div>
            {editingId && (
              <p className="im-muted small">
                Note: Screen modifications are blocked by the server if scheduled shows or active bookings exist.
              </p>
            )}

            <div className="d-flex flex-column gap-3 mb-3">
              {form.screens.map((scr, sIdx) => {
                const seatCountPreview = expandRowsToLayout(scr.rowDefs).length
                return (
                  <div key={sIdx} className="p-3 rounded border border-secondary bg-dark">
                    <div className="row g-2 align-items-end mb-3">
                      <div className="col-md-3">
                        <label className="form-label small">Screen Number</label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          className="form-control form-control-sm"
                          value={scr.screenNumber}
                          onChange={(e) => updateScreenField(sIdx, 'screenNumber', e.target.value)}
                        />
                      </div>
                      <div className="col-md-5">
                        <label className="form-label small">Screen Name</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={scr.name}
                          onChange={(e) => updateScreenField(sIdx, 'name', e.target.value)}
                        />
                      </div>
                      <div className="col-md-4 d-flex justify-content-between align-items-center gap-2">
                        <span className="small im-muted">Seats: {seatCountPreview}</span>
                        {form.screens.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => removeScreen(sIdx)}
                          >
                            Remove Screen
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="small fw-semibold">Seat Rows</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-light"
                        onClick={() => addRowDef(sIdx)}
                      >
                        + Add Row
                      </button>
                    </div>

                    <div className="d-flex flex-column gap-2">
                      {scr.rowDefs.map((row, rIdx) => (
                        <div key={rIdx} className="row g-2 align-items-center">
                          <div className="col-4 col-md-3">
                            <input
                              type="text"
                              aria-label="Row label"
                              placeholder="Row (e.g. A)"
                              className="form-control form-control-sm"
                              value={row.rowLabel}
                              onChange={(e) => updateRowDef(sIdx, rIdx, 'rowLabel', e.target.value)}
                            />
                          </div>
                          <div className="col-4 col-md-3">
                            <input
                              type="number"
                              min={1}
                              max={30}
                              aria-label="Seats in row"
                              placeholder="Seats"
                              className="form-control form-control-sm"
                              value={row.seatCount}
                              onChange={(e) => updateRowDef(sIdx, rIdx, 'seatCount', e.target.value)}
                            />
                          </div>
                          <div className="col-4 col-md-4">
                            <select
                              aria-label="Seat category"
                              className="form-select form-select-sm"
                              value={row.category}
                              onChange={(e) => updateRowDef(sIdx, rIdx, 'category', e.target.value)}
                            >
                              <option value="regular">regular</option>
                              <option value="premium">premium</option>
                              <option value="recliner">recliner</option>
                            </select>
                          </div>
                          <div className="col-12 col-md-2 text-end">
                            {scr.rowDefs.length > 1 && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => removeRowDef(sIdx, rIdx)}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-outline-light"
                onClick={() => setFormOpen(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button type="submit" className="btn im-btn-primary" disabled={submitting}>
                {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Theater'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="im-card p-3 mb-3">
        <label htmlFor="admin-theater-search" className="form-label small im-muted">
          Search theaters
        </label>
        <input
          id="admin-theater-search"
          type="search"
          className="form-control"
          placeholder="Search by theater name..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
      </div>

      {loading && <Loader message="Loading theaters..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadTheaters()} />}

      {!loading && !error && theaters.length === 0 && (
        <EmptyState title="No theaters found" description="Try another search query or add a theater." />
      )}

      {!loading && !error && theaters.length > 0 && (
        <div className="im-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Location</th>
                  <th>Screens</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {theaters.map((theater) => (
                  <tr key={theater._id}>
                    <td className="fw-semibold">{theater.name}</td>
                    <td className="small">
                      <div>{theater.location?.address}</div>
                      <div className="im-muted">
                        {theater.location?.city}, {theater.location?.state} - {theater.location?.pincode}
                      </div>
                    </td>
                    <td className="small">
                      {(theater.screens || []).map((scr) => (
                        <div key={scr.screenNumber}>
                          Screen {scr.screenNumber} ({scr.name}): {scr.totalSeats} seats
                        </div>
                      ))}
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-light"
                          onClick={() => openEditForm(theater)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => setDeleteTarget(theater)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={pagination.page} totalPages={pagination.totalPages} onPageChange={setPage} />

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete Theater"
        message={`Delete "${deleteTarget?.name || ''}"? Theaters with scheduled shows cannot be deleted.`}
        confirmLabel="Delete Theater"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
