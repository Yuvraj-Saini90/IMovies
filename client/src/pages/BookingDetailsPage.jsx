import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  cancelBooking,
  fetchBookingById,
  fetchBookingPayments,
} from '../services/bookingPaymentService.js'
import { extractErrorMessage } from '../services/api.js'
import {
  formatCurrencyPaise,
  formatDateIST,
  formatDateTimeIST,
  formatTimeIST,
} from '../utils/formatters.js'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import ConfirmationDialog from '../components/ConfirmationDialog.jsx'

export default function BookingDetailsPage() {
  const { id } = useParams()
  const [booking, setBooking] = useState(null)
  const [payments, setPayments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [nowTs] = useState(() => Date.now())

  const loadDetails = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const [bData, pData] = await Promise.all([
          fetchBookingById(id, signal),
          fetchBookingPayments(id, signal),
        ])
        setBooking(bData.booking)
        setPayments(pData.payments || [])
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load booking details.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [id]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadDetails(controller.signal)
    return () => controller.abort()
  }, [loadDetails])

  const handleCancel = async () => {
    setCancelling(true)
    setActionError('')
    try {
      const data = await cancelBooking(booking._id)
      setBooking(data.booking)
      const pData = await fetchBookingPayments(booking._id)
      setPayments(pData.payments || [])
      setConfirmOpen(false)
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to cancel booking.'))
      setConfirmOpen(false)
    } finally {
      setCancelling(false)
    }
  }

  if (loading) return <Loader message="Loading booking details..." />
  if (error) return <ErrorMessage message={error} onRetry={() => loadDetails()} />
  if (!booking) return null

  const show = booking.showId
  const canCancel =
    booking.status === 'pending' ||
    (booking.status === 'confirmed' && show?.startTime && new Date(show.startTime).getTime() > nowTs)

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-lg-8">
        <div className="im-card p-3 p-md-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 mb-3 border-bottom border-secondary">
            <div>
              <h1 className="h4 mb-1">Booking Details</h1>
              <div className="small im-muted">Reference: {booking.bookingReference}</div>
            </div>
            <div className="d-flex gap-2">
              <span className="badge bg-secondary text-uppercase">{booking.status}</span>
              <span className="badge bg-dark border border-secondary text-uppercase">
                Payment: {booking.paymentStatus}
              </span>
            </div>
          </div>

          <ErrorMessage message={actionError} />

          <div className="p-3 rounded border border-secondary mb-3">
            <h2 className="h5 mb-1">{show?.movieId?.title}</h2>
            <p className="im-muted small mb-1">
              {show?.theaterId?.name} ({show?.theaterId?.location?.city}) • Screen {show?.screenNumber}
            </p>
            <p className="small mb-2">
              Showtime: {formatDateIST(show?.startTime)} at {formatTimeIST(show?.startTime)} (IST)
            </p>
            <div className="small">
              <strong>Seats:</strong> {(booking.seatIds || []).map((s) => s.seatNumber).join(', ')} •{' '}
              <strong>Total:</strong> {formatCurrencyPaise(booking.totalAmount)}
            </div>
          </div>

          {payments.length > 0 && (
            <div className="mb-4">
              <h3 className="h6 mb-2">Payment &amp; Refund History</h3>
              <div className="d-flex flex-column gap-2">
                {payments.map((p) => (
                  <div key={p._id} className="p-2 rounded border border-secondary small">
                    <div className="d-flex justify-content-between">
                      <span>Order: {p.gatewayOrderId}</span>
                      <strong className="text-uppercase">{p.status}</strong>
                    </div>
                    <div className="im-muted">
                      Amount: {formatCurrencyPaise(p.amount)} • Created: {formatDateTimeIST(p.createdAt)}
                      {p.refundedAt ? ` • Refunded: ${formatDateTimeIST(p.refundedAt)}` : ''}
                    </div>
                    {p.reconciliationNote && (
                      <div className="im-muted mt-1">{p.reconciliationNote}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="d-flex flex-wrap justify-content-between gap-2">
            <Link to="/bookings" className="btn btn-outline-light">
              Back to My Bookings
            </Link>
            <div className="d-flex flex-wrap gap-2">
              {booking.status === 'pending' && (
                <Link to={`/checkout/${booking._id}`} className="btn im-btn-primary">
                  Continue to Checkout
                </Link>
              )}
              {booking.status === 'confirmed' && booking.paymentStatus === 'paid' && (
                <Link to={`/bookings/${booking._id}/confirmation`} className="btn im-btn-primary">
                  View Digital Ticket
                </Link>
              )}
              {canCancel && (
                <button
                  type="button"
                  className="btn btn-outline-danger"
                  disabled={cancelling}
                  onClick={() => setConfirmOpen(true)}
                >
                  Cancel Booking
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmationDialog
        open={confirmOpen}
        title="Cancel Booking"
        message={
          booking.status === 'confirmed'
            ? 'Cancelling a confirmed booking releases your seats and initiates a refund (marked refund_pending until gateway confirmation). Continue?'
            : 'Cancel this pending reservation and release the locked seats?'
        }
        confirmLabel="Yes, Cancel Booking"
        loading={cancelling}
        onConfirm={handleCancel}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}
