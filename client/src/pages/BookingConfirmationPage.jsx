import { useCallback } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { FaCheckCircle, FaPrint } from 'react-icons/fa'
import { fetchBookingById, fetchBookingPayments } from '../services/bookingPaymentService.js'
import { useAsyncResource } from '../hooks/useAsyncResource.js'
import {
  formatCurrencyPaise,
  formatDateIST,
  formatDateTimeIST,
  formatTimeIST,
} from '../utils/formatters.js'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'

export default function BookingConfirmationPage() {
  const { id } = useParams()
  const location = useLocation()
  const notification = location.state?.notification || null

  const fetcher = useCallback(async (signal) => {
    const [bookingData, paymentData] = await Promise.all([
      fetchBookingById(id, signal),
      fetchBookingPayments(id, signal),
    ])
    return { booking: bookingData.booking, payments: paymentData.payments || [] }
  }, [id])

  const {
    data,
    loading,
    error,
    refetch: loadConfirmation,
  } = useAsyncResource(fetcher, `confirmation:${id}`, {
    fallbackError: 'Unable to load booking confirmation.',
  })

  const booking = data?.booking || null
  const payments = data?.payments || []

  if (loading) return <Loader message="Loading ticket confirmation..." />
  if (error) return <ErrorMessage message={error} onRetry={loadConfirmation} />
  if (!booking) return null

  const isConfirmedPaid = booking.status === 'confirmed' && booking.paymentStatus === 'paid'
  const show = booking.showId
  const successPayment = payments.find((p) => p.status === 'success')

  if (!isConfirmedPaid) {
    return (
      <div className="im-card p-4 mx-auto" style={{ maxWidth: '600px' }}>
        <h1 className="h4 mb-2">Booking Not Confirmed</h1>
        <p className="im-muted mb-3">
          Digital tickets are only issued for confirmed and paid bookings. Current booking status:{' '}
          <strong className="text-light text-uppercase">{booking.status}</strong> (payment:{' '}
          <strong className="text-light text-uppercase">{booking.paymentStatus}</strong>).
        </p>
        <div className="d-flex flex-wrap gap-2">
          {booking.status === 'pending' && (
            <Link to={`/checkout/${booking._id}`} className="btn im-btn-primary">
              Go to Checkout
            </Link>
          )}
          <Link to={`/bookings/${booking._id}`} className="btn btn-outline-light">
            View Booking Details
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-md-9 col-lg-7">
        <div className="im-card p-4 p-md-5">
          <div className="text-center mb-4">
            <FaCheckCircle size={40} className="text-success mb-2" aria-hidden="true" />
            <h1 className="h3 mb-1">Booking Confirmed</h1>
            <p className="im-muted small mb-2">Booking Reference: {booking.bookingReference}</p>
            {(successPayment?.isSimulated || successPayment?.mode === 'demo') && (
              <span className="badge bg-info text-dark">
                Demo Ticket — Simulated Payment (No real money involved)
              </span>
            )}
          </div>

          {notification?.accepted && (
            <div className="alert alert-success small py-2 mb-3">
              Confirmation email notification was accepted for delivery.
            </div>
          )}

          <div className="p-3 rounded border border-secondary mb-3">
            <h2 className="h4 mb-1">{show?.movieId?.title}</h2>
            <p className="im-muted small mb-2">
              {show?.theaterId?.name} • {show?.theaterId?.location?.address},{' '}
              {show?.theaterId?.location?.city}
            </p>
            <div className="row g-2 small mt-2">
              <div className="col-6">
                <span className="im-muted d-block">Date &amp; Time (IST)</span>
                <strong>
                  {formatDateIST(show?.startTime)} • {formatTimeIST(show?.startTime)}
                </strong>
              </div>
              <div className="col-6">
                <span className="im-muted d-block">Screen</span>
                <strong>Screen {show?.screenNumber}</strong>
              </div>
              <div className="col-6">
                <span className="im-muted d-block">Seats ({booking.seatIds?.length || 0})</span>
                <strong>{(booking.seatIds || []).map((s) => s.seatNumber).join(', ')}</strong>
              </div>
              <div className="col-6">
                <span className="im-muted d-block">Total Paid</span>
                <strong>{formatCurrencyPaise(booking.totalAmount)}</strong>
              </div>
              <div className="col-6">
                <span className="im-muted d-block">Booking Status</span>
                <strong className="text-uppercase text-success">{booking.status}</strong>
              </div>
              <div className="col-6">
                <span className="im-muted d-block">Payment Status</span>
                <strong className="text-uppercase text-success">{booking.paymentStatus}</strong>
              </div>
            </div>
            {successPayment?.paidAt && (
              <div className="im-muted small mt-3 pt-2 border-top border-secondary">
                Paid on {formatDateTimeIST(successPayment.paidAt)} (Order: {successPayment.gatewayOrderId}
                {successPayment.gatewayPaymentId ? ` • Ref: ${successPayment.gatewayPaymentId}` : ''})
              </div>
            )}
          </div>

          <div className="d-flex flex-wrap justify-content-between gap-2 no-print">
            <button
              type="button"
              className="btn im-btn-primary d-inline-flex align-items-center gap-2"
              onClick={() => window.print()}
            >
              <FaPrint aria-hidden="true" />
              <span>Print / Save Ticket</span>
            </button>
            <div className="d-flex gap-2">
              <Link to="/bookings" className="btn btn-outline-light">
                My Bookings
              </Link>
              <Link to="/movies" className="btn btn-outline-secondary">
                Browse Movies
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
