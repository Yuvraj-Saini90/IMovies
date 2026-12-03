import { useCallback, useEffect, useState } from 'react'
import { fetchAdminUsers } from '../../services/adminService.js'
import { extractErrorMessage } from '../../services/api.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import { formatDateIST } from '../../utils/formatters.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import Pagination from '../../components/Pagination.jsx'

export default function AdminUsersPage() {
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadUsers = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const data = await fetchAdminUsers(
          { search: debouncedSearch || undefined, page, limit: 10 },
          signal
        )
        setUsers(data.users || [])
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 })
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load users.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [debouncedSearch, page]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadUsers(controller.signal)
    return () => controller.abort()
  }, [loadUsers])

  return (
    <div>
      <div className="mb-3">
        <h1 className="h3 mb-1">Registered Users</h1>
        <p className="im-muted small mb-0">
          Directory of customer and administrator accounts ({pagination.total || 0} total).
        </p>
      </div>

      <div className="im-card p-3 mb-3">
        <label htmlFor="admin-user-search" className="form-label small im-muted">
          Search by name or email
        </label>
        <input
          id="admin-user-search"
          type="search"
          className="form-control form-control-sm"
          placeholder="Search users..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
      </div>

      {loading && <Loader message="Loading users..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadUsers()} />}

      {!loading && !error && users.length === 0 && (
        <EmptyState title="No users found" description="No accounts matched your search." />
      )}

      {!loading && !error && users.length > 0 && (
        <div className="im-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Role</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id}>
                    <td className="fw-semibold">{u.name}</td>
                    <td className="small">{u.email}</td>
                    <td className="small im-muted">{u.phone || '—'}</td>
                    <td>
                      <span
                        className={`badge text-uppercase ${
                          u.role === 'admin' ? 'bg-danger' : 'bg-secondary'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="small">{formatDateIST(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={pagination.page} totalPages={pagination.totalPages} onPageChange={setPage} />
    </div>
  )
}
