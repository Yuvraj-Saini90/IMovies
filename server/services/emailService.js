import Booking from '../models/bookingModel.js'
import { createHttpError } from '../middleware/validate.js'

const RESEND_ENDPOINT = 'https://api.resend.com/emails'
let customEmailTransport = null

export function setEmailTransport(transportFn) {
  customEmailTransport = transportFn
}

export function getEmailConfigStatus() {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  const configured = Boolean(customEmailTransport || (apiKey && from))
  return {
    configured,
    provider: customEmailTransport ? 'custom_test' : apiKey && from ? 'resend' : 'none',
  }
}

function formatAmountInr(paise) {
  return `INR ${(Number(paise || 0) / 100).toFixed(2)}`
}

function formatShowTimeIst(dateValue) {
  if (!dateValue) return 'Scheduled showtime'
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return 'Scheduled showtime'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

async function dispatchTransactionalEmail({ to, subject, text }) {
  if (customEmailTransport) {
    return customEmailTransport({ to, subject, text })
  }

  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()

  if (!apiKey || !from) {
    throw createHttpError(503, 'Email credentials are not configured')
  }

  const response = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
    }),
  })

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    throw new Error(`Email provider rejected delivery (${response.status}): ${bodyText.slice(0, 120)}`)
  }

  return response.json().catch(() => ({ ok: true }))
}

async function loadNotificationContext(bookingId) {
  return Booking.findById(bookingId)
    .populate('userId', 'name email')
    .populate({
      path: 'showId',
      select: 'movieId theaterId screenNumber startTime',
      populate: [
        { path: 'movieId', select: 'title' },
        { path: 'theaterId', select: 'name location.city' },
      ],
    })
    .populate('seatIds', 'seatNumber')
    .lean()
}

async function sendIdempotentBookingEmail({
  bookingId,
  sentField,
  isEligible,
  buildEmail,
}) {
  const config = getEmailConfigStatus()
  if (!config.configured) {
    return {
      attempted: false,
      accepted: false,
      status: 'not_configured',
      provider: 'none',
      reason: 'Transactional email credentials are not configured',
    }
  }

  // Atomically claim the notification slot so concurrent or repeated triggers never send duplicates
  const claimed = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      [`notifications.${sentField}`]: null,
    },
    {
      $set: {
        [`notifications.${sentField}`]: new Date(),
      },
    },
    { returnDocument: 'before' }
  ).lean()

  if (!claimed) {
    return {
      attempted: false,
      accepted: false,
      status: 'already_sent',
      provider: config.provider,
    }
  }

  const context = await loadNotificationContext(bookingId)
  if (!context || !isEligible(context) || !context.userId?.email) {
    await Booking.updateOne(
      { _id: bookingId },
      { $set: { [`notifications.${sentField}`]: null } }
    )
    return {
      attempted: false,
      accepted: false,
      status: 'not_eligible',
      provider: config.provider,
    }
  }

  try {
    const { subject, text } = buildEmail(context)
    await dispatchTransactionalEmail({
      to: context.userId.email,
      subject,
      text,
    })
    return {
      attempted: true,
      accepted: true,
      status: 'accepted',
      provider: config.provider,
    }
  } catch (error) {
    // Roll back timestamp claim on transient failure and never fail the booking transaction
    await Booking.updateOne(
      { _id: bookingId },
      { $set: { [`notifications.${sentField}`]: null } }
    ).catch(() => {})
    console.warn(`Email notification failed for ${context.bookingReference}: ${error?.message || 'Unknown error'}`)
    return {
      attempted: true,
      accepted: false,
      status: 'failed',
      provider: config.provider,
      reason: error?.message || 'Email delivery failed',
    }
  }
}

export async function sendBookingConfirmationEmail({ bookingId, isSimulated = false }) {
  return sendIdempotentBookingEmail({
    bookingId,
    sentField: 'confirmationSentAt',
    isEligible: (booking) => booking.status === 'confirmed' && booking.paymentStatus === 'paid',
    buildEmail: (booking) => {
      const movieTitle = booking.showId?.movieId?.title || 'Movie'
      const theaterName = booking.showId?.theaterId?.name || 'Cinema'
      const seats = (booking.seatIds || []).map((s) => s.seatNumber).join(', ')
      const demoLine = isSimulated ? '\nNotice: Demo Payment - No real money involved.\n' : ''
      return {
        subject: `IMovies Booking Confirmed - ${booking.bookingReference}`,
        text: [
          `Hello ${booking.userId?.name || 'Guest'},`,
          '',
          `Your IMovies booking is confirmed.${demoLine}`,
          `Reference: ${booking.bookingReference}`,
          `Movie: ${movieTitle}`,
          `Theater: ${theaterName} (Screen ${booking.showId?.screenNumber || '-'})`,
          `Showtime (IST): ${formatShowTimeIst(booking.showId?.startTime)}`,
          `Seats: ${seats}`,
          `Amount Paid: ${formatAmountInr(booking.totalAmount)}`,
        ].join('\n'),
      }
    },
  })
}

export async function sendBookingCancellationEmail({ bookingId, refundPending = false }) {
  return sendIdempotentBookingEmail({
    bookingId,
    sentField: 'cancellationSentAt',
    isEligible: (booking) => booking.status === 'cancelled',
    buildEmail: (booking) => ({
      subject: `IMovies Booking Cancelled - ${booking.bookingReference}`,
      text: [
        `Hello ${booking.userId?.name || 'Guest'},`,
        '',
        `Your booking (${booking.bookingReference}) has been cancelled and the seats have been released.`,
        refundPending
          ? `Your payment status is marked refund_pending for ${formatAmountInr(booking.totalAmount)}.`
          : 'No charge was settled for this unpaid reservation.',
      ].join('\n'),
    }),
  })
}

export async function sendRefundProcessedEmail({ bookingId, amountPaise, refundId }) {
  return sendIdempotentBookingEmail({
    bookingId,
    sentField: 'refundSentAt',
    isEligible: (booking) => booking.paymentStatus === 'refunded',
    buildEmail: (booking) => ({
      subject: `IMovies Refund Processed - ${booking.bookingReference}`,
      text: [
        `Hello ${booking.userId?.name || 'Guest'},`,
        '',
        `A refund of ${formatAmountInr(amountPaise ?? booking.totalAmount)} for booking ${booking.bookingReference} has been processed.`,
        refundId ? `Refund Reference: ${refundId}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }),
  })
}
