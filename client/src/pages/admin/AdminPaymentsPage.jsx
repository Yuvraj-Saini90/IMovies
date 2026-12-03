import { useCallback, useEffect, useState } from 'react'
import { fetchAdminPayments, refundAdminPayment } from '../../services/adminService.js'
import { extractErrorMessage } from '../../services/api.js'
import { formatCurrencyPaise, formatDateTimeIST } from '../../utils/formatters.js'
import Loader from '../../components/Loader.jsx'
import ErrorMessage from '../../components/ErrorMessage.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import Pagination from '../../components/Pagination.jsx'
import ConfirmationDialog from '../../components/ConfirmationDialog.jsx'

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [status, setStatus] = useState('')
  const [reconcileFilter, setReconcileFilter] = useState('')
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  const [refundTarget, setRefundTarget] = useState(null)
  const [refunding, setRefunding] = useState(false)

  const loadPayments = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const data = await fetchAdminPayments(
          {
            status: status || undefined,
            requiresReconciliation: reconcileFilter || undefined,
            page,
            limit: 10,
          },
          signal
        )
        setPayments(data.payments || [])
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 })
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load payments.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [status, reconcileFilter, page]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadPayments(controller.signal)
    return () => controller.abort()
  }, [loadPayments])

  const handleConfirmRefund = async () => {
    if (!refundTarget) return
    setRefunding(true)
    setActionError('')
    setActionSuccess('')
    try {
      const res = await refundAdminPayment(refundTarget._id)
      setActionSuccess(res.message || 'Refund processed successfully.')
      setRefundTarget(null)
      await loadPayments()
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to process refund.'))
      setRefundTarget(null)
    } finally {
      setRefunding(false)
    }
  }

  return (
    <div>
      <div className="mb-3">
        <h1 className="h3 mb-1">Payment Logs</h1>
        <p className="im-muted small mb-0">
          Inspect gateway orders, reconciliation flags, and trigger refunds ({pagination.total || 0} total).
        </p>
      </div>

      {actionSuccess && (
        <div className="alert alert-success py-2 small" role="status">
          {actionSuccess}
        </div>
      )}
      <ErrorMessage message={actionError} />

      <div className="im-card p-3 mb-3">
        <div className="row g-2">
          <div className="col-md-6">
            <label htmlFor="admin-payment-status" className="form-label small im-muted">
              Payment Status
            </label>
            <select
              id="admin-payment-status"
              className="form-select form-select-sm"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              <option value="initiated">initiated</option>
              <option value="success">success</option>
              <option value="failed">failed</option>
              <option value="refund_pending">refund_pending</option>
              <option value="refunded">refunded</option>
            </select>
          </div>
          <div className="col-md-6">
            <label htmlFor="admin-payment-reconcile" className="form-label small im-muted">
              Reconciliation Flag
            </label>
            <select
              id="admin-payment-reconcile"
              className="form-select form-select-sm"
              value={reconcileFilter}
              onChange={(e) => {
                setReconcileFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All records</option>
              <option value="true">Requires reconciliation</option>
              <option value="false">Normal records</option>
            </select>
          </div>
        </div>
      </div>

      {loading && <Loader message="Loading payment logs..." />}
      {!loading && error && <ErrorMessage message={error} onRetry={() => loadPayments()} />}

      {!loading && !error && payments.length === 0 && (
        <EmptyState title="No payments found" description="No payment logs match the current filters." />
      )}

      {!loading && !error && payments.length > 0 && (
        <div className="im-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Booking Ref</th>
                  <th>Gateway Order / Payment ID</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Timestamp (IST)</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment._id}>
                    <td className="small fw-semibold">
                      {payment.bookingId?.bookingReference || '—'}
                    </td>
                    <td className="small">
                      <div>Order: {payment.gatewayOrderId}</div>
                      <div className="im-muted">Payment: {payment.gatewayPaymentId || '—'}</div>
                      {payment.requiresReconciliation && (
                        <span className="badge bg-warning text-dark mt-1">Reconciliation Needed</span>
                      )}
                    </td>
                    <td className="small fw-semibold">{formatCurrencyPaise(payment.amount)}</td>
                    <td>
                      <span className="badge bg-secondary text-uppercase">{payment.status}</span>
                    </td>
                    <td className="small">{formatDateTimeIST(payment.createdAt)}</td>
                    <td className="text-end">
                      {payment.status === 'refund_pending' ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-warning"
                          onClick={() => setRefundTarget(payment)}
                        >
                          Process Refund
                        </button>
                      ) : (
                        <span className="im-muted small">—</span>
                      )}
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
        open={Boolean(refundTarget)}
        title="Process Gateway Refund"
        message={`Issue Razorpay refund of ${formatCurrencyPaise(refundTarget?.amount ?? 0)} for booking ${
          refundTarget?.bookingId?.bookingReference || ''
        }?`}
        confirmLabel="Issue Refund"
        confirmVariant="warning"
        loading={refunding}
        onConfirm={handleConfirmRefund}
        onCancel={() => setRefundTarget(null)}
      />
    </div>
  )
}
