import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  cancelBooking,
  completeDemoPayment,
  createPaymentOrder,
  fetchBookingById,
  fetchBookingPayments,
  fetchPaymentConfig,
  recordPaymentFailure,
  verifyPayment,
} from '../services/bookingPaymentService.js'
import { loadRazorpayCheckoutScript } from '../services/razorpay.js'
import { extractErrorMessage } from '../services/api.js'
import { useAsyncResource } from '../hooks/useAsyncResource.js'
import {
  formatCurrencyPaise,
  formatDateIST,
  formatTimeIST,
} from '../utils/formatters.js'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import ConfirmationDialog from '../components/ConfirmationDialog.jsx'

function formatCountdown(msRemaining) {
  if (msRemaining <= 0) return '00:00'
  const totalSec = Math.floor(msRemaining / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function CheckoutPage() {
  const { bookingId } = useParams()
  const navigate = useNavigate()

  const [actionError, setActionError] = useState('')
  const [demoFeedback, setDemoFeedback] = useState('')
  const [gatewayUnavailableMsg, setGatewayUnavailableMsg] = useState('')
  const [paying, setPaying] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const fetcher = useCallback(async (signal) => {
    const [bookingData, paymentsData, configData] = await Promise.all([
      fetchBookingById(bookingId, signal),
      fetchBookingPayments(bookingId, signal),
      fetchPaymentConfig(signal).catch(() => null),
    ])
    return {
      booking: bookingData.booking,
      payments: paymentsData.payments || [],
      paymentConfig: configData,
    }
  }, [bookingId])

  const {
    data,
    loading,
    error,
    refetch: loadCheckoutData,
  } = useAsyncResource(fetcher, `checkout:${bookingId}`, {
    fallbackError: 'Unable to load booking checkout details.',
  })

  const booking = data?.booking || null
  const payments = data?.payments || []
  const paymentConfig = data?.paymentConfig || null
  const isDemoMode = Boolean(paymentConfig?.isDemoEnabled)

  const lockExpiryMs = useMemo(() => {
    if (!booking?.seatIds?.length) return null
    const timestamps = booking.seatIds
      .map((s) => (s.lockExpiresAt ? new Date(s.lockExpiresAt).getTime() : null))
      .filter((t) => Number.isFinite(t))
    return timestamps.length > 0 ? Math.min(...timestamps) : null
  }, [booking])

  useEffect(() => {
    if (booking?.status !== 'pending' || !lockExpiryMs) return undefined
    const timer = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => clearInterval(timer)
  }, [booking?.status, lockExpiryMs])

  const remainingMs = lockExpiryMs ? Math.max(0, lockExpiryMs - nowMs) : 0
  const isReservationExpired =
    booking?.status === 'expired' ||
    (booking?.status === 'pending' && lockExpiryMs !== null && remainingMs <= 0)

  const handleDemoOutcome = async (outcome) => {
    if (paying || !booking || booking.status !== 'pending' || isReservationExpired) return

    setActionError('')
    setDemoFeedback('')
    setGatewayUnavailableMsg('')
    setPaying(true)

    try {
      const orderData = await createPaymentOrder(booking._id)
      const res = await completeDemoPayment({
        bookingId: booking._id,
        orderId: orderData.orderId,
        outcome,
      })

      if (outcome === 'success') {
        navigate(`/bookings/${booking._id}/confirmation`, {
          replace: true,
          state: { notification: res.notification || null },
        })
        return
      }

      setDemoFeedback(res.message || `Demo payment ${outcome}. Your seats remain held until expiry.`)
      loadCheckoutData()
    } catch (err) {
      if (err?.response?.status === 503) {
        setGatewayUnavailableMsg(
          err.response.data?.message || 'Demo payment mode is unavailable on this server.'
        )
      } else {
        setActionError(extractErrorMessage(err, 'Unable to process demo payment.'))
        loadCheckoutData()
      }
    } finally {
      setPaying(false)
    }
  }

  const handlePayNow = async () => {
    if (paying || !booking || booking.status !== 'pending' || isReservationExpired) return

    setActionError('')
    setDemoFeedback('')
    setGatewayUnavailableMsg('')
    setPaying(true)

    try {
      const orderData = await createPaymentOrder(booking._id)

      if (orderData.mode === 'demo' || orderData.isSimulated) {
        setPaying(false)
        setDemoFeedback('Demo order created. Choose a simulated payment outcome below.')
        loadCheckoutData()
        return
      }

      if (!orderData.keyId) {
        setGatewayUnavailableMsg(
          'Online payment checkout is currently unavailable because Razorpay public configuration is missing.'
        )
        setPaying(false)
        return
      }

      const RazorpayCheckout = await loadRazorpayCheckoutScript()

      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'IMovies',
        description: `Tickets for ${booking.showId?.movieId?.title || 'Movie'} (${booking.bookingReference})`,
        order_id: orderData.orderId,
        handler: async (gatewayResponse) => {
          try {
            await verifyPayment({
              razorpay_order_id: gatewayResponse.razorpay_order_id,
              razorpay_payment_id: gatewayResponse.razorpay_payment_id,
              razorpay_signature: gatewayResponse.razorpay_signature,
            })
            navigate(`/bookings/${booking._id}/confirmation`, { replace: true })
          } catch (verifyErr) {
            setActionError(
              extractErrorMessage(verifyErr, 'Payment verification failed. Please check booking status.')
            )
            loadCheckoutData()
          } finally {
            setPaying(false)
          }
        },
        modal: {
          ondismiss: async () => {
            await recordPaymentFailure({
              razorpay_order_id: orderData.orderId,
              reason: 'Checkout dismissed before completion',
            }).catch(() => {})
            loadCheckoutData()
            setPaying(false)
          },
        },
      }

      const razorpayInstance = new RazorpayCheckout(options)
      razorpayInstance.on('payment.failed', async (failEvt) => {
        await recordPaymentFailure({
          razorpay_order_id: orderData.orderId,
          reason: failEvt?.error?.description || 'Payment failed at gateway',
        }).catch(() => {})
        setActionError(failEvt?.error?.description || 'Payment failed. You may retry while the lock is active.')
        loadCheckoutData()
        setPaying(false)
      })
      razorpayInstance.open()
    } catch (err) {
      if (err?.response?.status === 503) {
        setGatewayUnavailableMsg(
          err.response.data?.message ||
            'Razorpay Test Mode payment gateway is not configured on the server yet.'
        )
      } else {
        setActionError(extractErrorMessage(err, 'Unable to initiate payment.'))
        loadCheckoutData()
      }
      setPaying(false)
    }
  }

  const handleConfirmCancel = async () => {
    setCancelling(true)
    setActionError('')
    try {
      await cancelBooking(booking._id)
      setConfirmCancelOpen(false)
      navigate(`/bookings/${booking._id}`, { replace: true })
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Unable to cancel reservation.'))
      setConfirmCancelOpen(false)
    } finally {
      setCancelling(false)
    }
  }

  if (loading) return <Loader message="Loading checkout..." />
  if (error) return <ErrorMessage message={error} onRetry={() => loadCheckoutData()} />
  if (!booking) return null

  const show = booking.showId

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-lg-8">
        <div className="im-card p-3 p-md-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom border-secondary">
            <div>
              <h1 className="h4 mb-1">Booking Checkout</h1>
              <div className="small im-muted">Reference: {booking.bookingReference}</div>
            </div>
            {booking.status === 'pending' && lockExpiryMs && (
              <div className={`badge fs-6 ${isReservationExpired ? 'bg-danger' : 'bg-warning text-dark'}`}>
                {isReservationExpired
                  ? 'Reservation Expired'
                  : `Hold Expires in ${formatCountdown(remainingMs)}`}
              </div>
            )}
          </div>

          {booking.status === 'confirmed' && (
            <div className="alert alert-success">
              This booking is already confirmed.{' '}
              <Link to={`/bookings/${booking._id}/confirmation`} className="alert-link">
                View Digital Ticket
              </Link>
            </div>
          )}

          {isReservationExpired && (
            <div className="alert alert-danger">
              Your temporary seat lock has expired. Please return to the seat map to select available seats.{' '}
              <Link to={`/shows/${show?._id}/seats`} className="alert-link">
                Select Seats Again
              </Link>
            </div>
          )}

          {booking.status === 'cancelled' && (
            <div className="alert alert-secondary">This reservation has been cancelled.</div>
          )}

          {isDemoMode && booking.status === 'pending' && !isReservationExpired && (
            <div className="alert alert-info" role="status">
              <strong>Demo Payment - No real money involved.</strong> Choose a simulated checkout outcome below. Card numbers, CVV, UPI PINs, and bank details are never collected.
            </div>
          )}

          {demoFeedback && (
            <div className="alert alert-warning" role="status">
              {demoFeedback}
            </div>
          )}

          {gatewayUnavailableMsg && (
            <div className="alert alert-warning" role="status">
              <strong>Payment Gateway Unavailable:</strong> {gatewayUnavailableMsg} Your pending
              reservation remains intact until the seat hold expires or you cancel it.
            </div>
          )}

          <ErrorMessage message={actionError} />

          <div className="p-3 rounded border border-secondary mb-3">
            <h2 className="h5 mb-1">{show?.movieId?.title}</h2>
            <p className="im-muted small mb-2">
              {show?.theaterId?.name} ({show?.theaterId?.location?.city}) • Screen {show?.screenNumber}
            </p>
            <p className="small mb-0">
              {formatDateIST(show?.startTime)} at {formatTimeIST(show?.startTime)} (IST)
            </p>
          </div>

          <h3 className="h6 mb-2">Selected Seats</h3>
          <div className="table-responsive mb-3">
            <table className="table im-table table-sm align-middle mb-0">
              <thead>
                <tr>
                  <th>Seat</th>
                  <th>Category</th>
                  <th className="text-end">Price</th>
                </tr>
              </thead>
              <tbody>
                {(booking.seatIds || []).map((seat) => (
                  <tr key={seat._id}>
                    <td className="fw-semibold">{seat.seatNumber}</td>
                    <td className="text-capitalize">{seat.category}</td>
                    <td className="text-end">{formatCurrencyPaise(seat.price)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan="2">Server-Calculated Total</th>
                  <th className="text-end text-danger fs-5">
                    {formatCurrencyPaise(booking.totalAmount)}
                  </th>
                </tr>
              </tfoot>
            </table>
          </div>

          {payments.length > 0 && (
            <div className="mb-4">
              <h3 className="h6 mb-2">Payment Attempts</h3>
              <div className="d-flex flex-column gap-2 small">
                  {payments.map((p) => (
                  <div key={p._id} className="p-2 rounded border border-secondary d-flex justify-content-between align-items-center gap-2">
                    <span>
                      Order: {p.gatewayOrderId}
                      {(p.isSimulated || p.mode === 'demo') && (
                        <span className="badge bg-info text-dark ms-2">DEMO</span>
                      )}
                    </span>
                    <span className="text-uppercase fw-semibold">{p.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="d-flex flex-wrap justify-content-between gap-2 pt-2">
            {booking.status === 'pending' && (
              <>
                <button
                  type="button"
                  className="btn btn-outline-danger"
                  disabled={cancelling || paying}
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  Cancel Reservation
                </button>
                {isDemoMode ? (
                  <div className="d-flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-outline-warning"
                      disabled={paying || isReservationExpired}
                      onClick={() => handleDemoOutcome('failed')}
                    >
                      Simulate Failure
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-light"
                      disabled={paying || isReservationExpired}
                      onClick={() => handleDemoOutcome('cancelled')}
                    >
                      Cancel Demo Payment
                    </button>
                    <button
                      type="button"
                      className="btn im-btn-primary px-4"
                      disabled={paying || isReservationExpired}
                      onClick={() => handleDemoOutcome('success')}
                    >
                      {paying
                        ? 'Processing Demo Payment...'
                        : `Complete Demo Payment (${formatCurrencyPaise(booking.totalAmount)})`}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn im-btn-primary px-4"
                    disabled={paying || isReservationExpired}
                    onClick={handlePayNow}
                  >
                    {paying ? 'Processing Payment...' : `Pay ${formatCurrencyPaise(booking.totalAmount)}`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmationDialog
        open={confirmCancelOpen}
        title="Cancel Pending Reservation"
        message="Are you sure you want to cancel this reservation and release the locked seats?"
        confirmLabel="Yes, Cancel"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setConfirmCancelOpen(false)}
      />
    </div>
  )
}
