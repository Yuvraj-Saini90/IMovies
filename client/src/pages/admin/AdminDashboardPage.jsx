import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { fetchAdminStats } from '../../services/adminService.js'
import { useAsyncResource } from '../../hooks/useAsyncResource.js'
import { formatCurrencyPaise } from '../../utils/formatters.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'

export default function AdminDashboardPage() {
  const fetcher = useCallback((signal) => fetchAdminStats(signal), [])
  const {
    data: stats,
    loading,
    error,
    refetch: loadStats,
  } = useAsyncResource(fetcher, 'admin-stats', {
    fallbackError: 'Unable to load platform statistics.',
  })

  const counts = stats?.counts || {}
  const bookings = counts.bookings || {}
  const revenue = stats?.revenue || {}

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="h3 mb-1">Admin Dashboard</h1>
          <p className="im-muted small mb-0">
            Live database counts, booking status breakdown, and payment settlement figures.
          </p>
        </div>
        <button type="button" className="btn btn-sm btn-outline-light" onClick={() => loadStats()}>
          Refresh Stats
        </button>
      </div>

      {loading && <Loader message="Loading dashboard statistics..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadStats()} />}

      {!loading && !error && stats && (
        <div className="d-flex flex-column gap-4">
          <section aria-labelledby="admin-catalog-counts">
            <h2 id="admin-catalog-counts" className="h5 mb-3">
              Platform Entities
            </h2>
            <div className="row g-3">
              {[
                { label: 'Registered Users', value: counts.users ?? 0, to: '/admin/users', linkText: 'View users' },
                { label: 'Movies', value: counts.movies ?? 0, to: '/admin/movies', linkText: 'Manage movies' },
                { label: 'Theaters', value: counts.theaters ?? 0, to: '/admin/theaters', linkText: 'Manage theaters' },
                { label: 'Shows', value: counts.shows ?? 0, to: '/admin/shows', linkText: 'Manage shows' },
              ].map((item) => (
                <div key={item.label} className="col-6 col-xl-3">
                  <div className="im-card p-3 h-100 d-flex flex-column justify-content-between">
                    <div>
                      <p className="im-muted small mb-1">{item.label}</p>
                      <p className="h3 mb-2">{item.value}</p>
                    </div>
                    <Link to={item.to} className="small text-decoration-none text-danger fw-semibold">
                      {item.linkText}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="admin-booking-breakdown">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 id="admin-booking-breakdown" className="h5 mb-0">
                Booking Status Breakdown
              </h2>
              <Link to="/admin/bookings" className="small text-decoration-none text-danger fw-semibold">
                View all bookings
              </Link>
            </div>
            <div className="row g-3">
              {[
                { label: 'Total Bookings', value: bookings.total ?? 0 },
                { label: 'Confirmed', value: bookings.confirmed ?? 0 },
                { label: 'Pending', value: bookings.pending ?? 0 },
                { label: 'Cancelled', value: bookings.cancelled ?? 0 },
                { label: 'Expired', value: bookings.expired ?? 0 },
              ].map((item) => (
                <div key={item.label} className="col-6 col-md-4 col-xl">
                  <div className="im-card p-3 h-100">
                    <p className="im-muted small mb-1">{item.label}</p>
                    <p className="h4 mb-0">{item.value}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="admin-revenue-summary">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 id="admin-revenue-summary" className="h5 mb-0">
                Revenue &amp; Settlements ({revenue.currency || 'INR'})
                {revenue.hasSimulatedRevenue && (
                  <span className="badge bg-info text-dark ms-2 small">Includes Demo / Simulated</span>
                )}
              </h2>
              <Link to="/admin/payments" className="small text-decoration-none text-danger fw-semibold">
                View payment logs
              </Link>
            </div>
            <div className="row g-3">
              <div className="col-12 col-md-6 col-xl-4">
                <div className="im-card p-3 h-100">
                  <p className="im-muted small mb-1">Net Revenue</p>
                  <p className="h3 mb-1">{formatCurrencyPaise(revenue.netRevenuePaise ?? 0)}</p>
                  <p className="im-muted small mb-0">
                    Gross captured minus refunded amounts
                  </p>
                </div>
              </div>
              <div className="col-12 col-md-6 col-xl-4">
                <div className="im-card p-3 h-100">
                  <p className="im-muted small mb-1">Gross Captured</p>
                  <p className="h4 mb-1">{formatCurrencyPaise(revenue.grossCapturedPaise ?? 0)}</p>
                  <p className="im-muted small mb-0">
                    Settled payments: {revenue.settledPaymentCount ?? 0}
                  </p>
                </div>
              </div>
              <div className="col-12 col-md-6 col-xl-4">
                <div className="im-card p-3 h-100">
                  <p className="im-muted small mb-1">Confirmed Success Revenue</p>
                  <p className="h4 mb-1">{formatCurrencyPaise(revenue.confirmedSuccessPaise ?? 0)}</p>
                  <p className="im-muted small mb-0">
                    Active confirmed &amp; paid transactions
                  </p>
                </div>
              </div>
              <div className="col-12 col-md-6">
                <div className="im-card p-3 h-100">
                  <p className="im-muted small mb-1">Refund Pending</p>
                  <p className="h4 mb-0">{formatCurrencyPaise(revenue.refundPendingPaise ?? 0)}</p>
                </div>
              </div>
              <div className="col-12 col-md-6">
                <div className="im-card p-3 h-100">
                  <p className="im-muted small mb-1">Refunded</p>
                  <p className="h4 mb-1">{formatCurrencyPaise(revenue.refundedPaise ?? 0)}</p>
                  <p className="im-muted small mb-0">
                    Refunded transactions: {revenue.refundedPaymentCount ?? 0}
                  </p>
                </div>
              </div>
              <div className="col-12">
                <div className="im-card p-3">
                  <p className="im-muted small mb-1">Gateway vs. Simulated Breakdown</p>
                  <div className="d-flex flex-wrap gap-4 small">
                    <span>
                      Razorpay Settled/Refunded Flow: <strong>{formatCurrencyPaise(revenue.razorpayCapturedPaise ?? 0)}</strong>
                    </span>
                    <span>
                      Demo Simulated (No Real Money): <strong>{formatCurrencyPaise(revenue.demoCapturedPaise ?? 0)}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
