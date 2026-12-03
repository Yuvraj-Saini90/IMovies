import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FaCircle } from 'react-icons/fa'
import { fetchShowById } from '../services/theaterShowService.js'
import { createBooking, fetchShowSeats } from '../services/bookingPaymentService.js'
import { getSocketClient } from '../services/socket.js'
import { extractErrorMessage } from '../services/api.js'
import {
  formatCurrencyPaise,
  formatDateIST,
  formatTimeIST,
} from '../utils/formatters.js'
import SeatLayout from '../components/SeatLayout.jsx'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function SeatSelectionPage() {
  const { id: showId } = useParams()
  const navigate = useNavigate()

  const [show, setShow] = useState(null)
  const [seats, setSeats] = useState([])
  const [selectedSeatIds, setSelectedSeatIds] = useState([])
  const [socketConnected, setSocketConnected] = useState(false)
  const [socketNotice, setSocketNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [nowTs] = useState(() => Date.now())

  const refreshSeats = useCallback(
    async (signal) => {
      const data = await fetchShowSeats(showId, signal)
      const fetchedSeats = data.seats || []
      setSeats(fetchedSeats)
      setSelectedSeatIds((prev) => {
        const availableSet = new Set(
          fetchedSeats.filter((s) => s.status === 'available').map((s) => String(s._id))
        )
        return prev.filter((seatId) => availableSet.has(String(seatId)))
      })
    },
    [showId]
  )

  const loadShowAndSeats = useCallback(
    async (signal) => {
      setLoading(true)
      setError('')
      try {
        const [showData] = await Promise.all([
          fetchShowById(showId, signal),
          refreshSeats(signal),
        ])
        setShow(showData.show)
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load show seat layout.')
        if (msg) setError(msg)
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [showId, refreshSeats]
  )

  useEffect(() => {
    const controller = new AbortController()
    loadShowAndSeats(controller.signal)
    return () => controller.abort()
  }, [loadShowAndSeats])

  useEffect(() => {
    const socket = getSocketClient()
    let hasConnectedOnce = false

    const handleConnect = () => {
      setSocketConnected(true)
      setSocketNotice('')
      socket.emit('joinShow', showId)
      if (hasConnectedOnce) {
        refreshSeats().catch(() => {})
      }
      hasConnectedOnce = true
    }

    const handleDisconnect = () => {
      setSocketConnected(false)
      setSocketNotice('Live seat updates disconnected. Availability can still be refreshed manually.')
    }

    const handleConnectError = () => {
      setSocketConnected(false)
      setSocketNotice('Live Socket.io connection unavailable. Using standard HTTP updates.')
    }

    const handleSeatsUpdated = (payload) => {
      if (!payload || String(payload.showId) !== String(showId)) return
      const nextSeats = payload.seats || []
      setSeats(nextSeats)
      setSelectedSeatIds((prev) => {
        const availableSet = new Set(
          nextSeats.filter((s) => s.status === 'available').map((s) => String(s._id))
        )
        return prev.filter((seatId) => availableSet.has(String(seatId)))
      })
    }

    const handleSeatError = (payload) => {
      if (payload?.message) {
        setSocketNotice(payload.message)
      }
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectError)
    socket.on('seatsUpdated', handleSeatsUpdated)
    socket.on('seatError', handleSeatError)

    if (!socket.connected) {
      socket.connect()
    } else {
      handleConnect()
    }

    return () => {
      if (socket.connected) {
        socket.emit('leaveShow', showId)
      }
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectError)
      socket.off('seatsUpdated', handleSeatsUpdated)
      socket.off('seatError', handleSeatError)
    }
  }, [showId, refreshSeats])

  const handleToggleSeat = (seat) => {
    if (seat.status !== 'available') return
    setActionError('')
    const idStr = String(seat._id)
    setSelectedSeatIds((prev) =>
      prev.includes(idStr) ? prev.filter((item) => item !== idStr) : [...prev, idStr]
    )
  }

  const selectedSeats = useMemo(() => {
    const idSet = new Set(selectedSeatIds.map(String))
    return seats.filter((s) => idSet.has(String(s._id)))
  }, [seats, selectedSeatIds])

  const estimatedTotal = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + s.price, 0),
    [selectedSeats]
  )

  const handleContinueToCheckout = async () => {
    if (submitting || selectedSeatIds.length === 0) return

    setActionError('')
    setSubmitting(true)
    try {
      const data = await createBooking(showId, selectedSeatIds)
      navigate(`/checkout/${data.booking._id}`)
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to reserve the selected seats.')
      setActionError(msg)
      await refreshSeats().catch(() => {})
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Loader message="Loading seat availability..." />
  if (error) return <ErrorMessage message={error} onRetry={() => loadShowAndSeats()} />
  if (!show) return <EmptyState title="Show not found" />

  const isShowBookable = show.status === 'scheduled' && new Date(show.endTime).getTime() > nowTs

  return (
    <div className="d-flex flex-column gap-4">
      <div className="im-card p-3 p-md-4 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
        <div>
          <h1 className="h4 mb-1">{show.movieId?.title}</h1>
          <p className="im-muted small mb-0">
            {show.theaterId?.name} ({show.theaterId?.location?.city}) • Screen {show.screenNumber} •{' '}
            {formatDateIST(show.startTime)} at {formatTimeIST(show.startTime)}
          </p>
        </div>

        <div className="d-flex align-items-center gap-2 small">
          <FaCircle
            size={10}
            className={socketConnected ? 'text-success' : 'text-warning'}
            aria-hidden="true"
          />
          <span className="im-muted">
            {socketConnected ? 'Live updates active' : 'Live updates offline'}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-outline-light ms-2"
            onClick={() => refreshSeats().catch(() => {})}
          >
            Refresh
          </button>
        </div>
      </div>

      {socketNotice && (
        <div className="alert alert-warning py-2 small mb-0" role="status">
          {socketNotice}
        </div>
      )}

      {!isShowBookable && (
        <div className="alert alert-danger mb-0" role="alert">
          This show is {show.status === 'cancelled' ? 'cancelled' : 'no longer available'} for booking.{' '}
          <Link to={`/movies/${show.movieId?._id}`} className="alert-link">
            Browse other showtimes
          </Link>
        </div>
      )}

      <ErrorMessage message={actionError} />

      {seats.length === 0 ? (
        <EmptyState title="No seat layout available for this show" />
      ) : (
        <SeatLayout
          seats={seats}
          selectedSeatIds={selectedSeatIds}
          onToggleSeat={isShowBookable ? handleToggleSeat : () => {}}
        />
      )}

      <div className="im-card p-3 p-md-4 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
        <div>
          <div className="small im-muted">Selected Seats ({selectedSeats.length})</div>
          <div className="fw-semibold">
            {selectedSeats.length > 0
              ? selectedSeats.map((s) => s.seatNumber).join(', ')
              : 'Select available seats above to proceed'}
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-3">
          <div className="text-md-end">
            <div className="small im-muted">Estimated Total</div>
            <div className="h5 mb-0 text-light">{formatCurrencyPaise(estimatedTotal)}</div>
          </div>
          <button
            type="button"
            className="btn im-btn-primary px-4"
            disabled={!isShowBookable || selectedSeats.length === 0 || submitting}
            onClick={handleContinueToCheckout}
          >
            {submitting ? 'Locking Seats...' : 'Continue to Checkout'}
          </button>
        </div>
      </div>
    </div>
  )
}
