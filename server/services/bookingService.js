import crypto from 'node:crypto'
import mongoose from 'mongoose'
import Booking from '../models/bookingModel.js'
import Seat from '../models/seatModel.js'
import Show from '../models/showModel.js'
import Payment from '../models/paymentModel.js'
import { getSeatLockMinutes, releaseExpiredLocks } from './seatService.js'
import { emitShowSeatsUpdated } from '../config/socket.js'
import { assertValidObjectId, createHttpError } from '../middleware/validate.js'
import { sendBookingCancellationEmail } from './emailService.js'

function generateBookingReference() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase()
  return `IMV-${datePart}-${randomPart}`
}

function normalizeUniqueSeatIds(seatIds) {
  if (!Array.isArray(seatIds) || seatIds.length === 0) {
    throw createHttpError(400, 'seatIds must be a non-empty array')
  }

  const normalized = seatIds.map((id) => String(id))
  const seen = new Set()
  for (const id of normalized) {
    assertValidObjectId(id, 'seatId')
    if (seen.has(id)) {
      throw createHttpError(400, 'Duplicate seatIds are not allowed in a booking')
    }
    seen.add(id)
  }

  return normalized.sort()
}

async function populateBookingById(bookingId) {
  return Booking.findById(bookingId)
    .populate({
      path: 'showId',
      select: 'movieId theaterId screenNumber startTime endTime ticketPrices status',
      populate: [
        { path: 'movieId', select: 'title duration language genre certification posterUrl' },
        { path: 'theaterId', select: 'name location' },
      ],
    })
    .populate('seatIds', 'seatNumber category price status lockExpiresAt')
    .lean()
}

export async function createPendingBooking({ userId, showId, seatIds }) {
  assertValidObjectId(showId, 'showId')
  const sortedSeatIds = normalizeUniqueSeatIds(seatIds)

  const show = await Show.findById(showId).lean()
  if (!show) {
    throw createHttpError(404, 'Show not found')
  }
  if (show.status !== 'scheduled') {
    throw createHttpError(400, 'Bookings are only allowed for scheduled shows')
  }

  const now = new Date()
  if (new Date(show.endTime) <= now) {
    throw createHttpError(400, 'Show has already ended')
  }

  // Expire any stale locks for this show before checking existing reservations
  await releaseExpiredLocks(showId)

  // Idempotent retry check for an existing active pending booking with the exact same seats
  const existingPending = await Booking.findOne({
    userId,
    showId,
    status: 'pending',
  }).lean()

  if (existingPending) {
    const existingSeatIds = existingPending.seatIds.map(String).sort()
    const isSameSelection =
      existingSeatIds.length === sortedSeatIds.length &&
      existingSeatIds.every((id, idx) => id === sortedSeatIds[idx])

    if (isSameSelection) {
      const validLocksCount = await Seat.countDocuments({
        _id: { $in: sortedSeatIds },
        showId,
        status: 'locked',
        lockedBy: userId,
        bookingId: existingPending._id,
        lockExpiresAt: { $gt: now },
      })

      if (validLocksCount === sortedSeatIds.length) {
        return {
          alreadyExists: true,
          booking: await populateBookingById(existingPending._id),
        }
      }
    }
  }

  const lockExpiresAt = new Date(now.getTime() + getSeatLockMinutes() * 60 * 1000)
  const session = await mongoose.startSession()
  let createdBookingId = null

  try {
    await session.withTransaction(async () => {
      const validSeatCount = await Seat.countDocuments({
        _id: { $in: sortedSeatIds },
        showId,
      }).session(session)

      if (validSeatCount !== sortedSeatIds.length) {
        throw createHttpError(400, 'All selected seats must belong to the specified show')
      }

      const claimedSeats = []
      for (const seatId of sortedSeatIds) {
        const claimed = await Seat.findOneAndUpdate(
          {
            _id: seatId,
            showId,
            $or: [
              { status: 'available' },
              { status: 'locked', lockExpiresAt: { $lte: now } },
              {
                status: 'locked',
                lockedBy: userId,
                lockExpiresAt: { $gt: now },
                bookingId: null,
              },
            ],
          },
          {
            $set: {
              status: 'locked',
              lockedBy: userId,
              lockExpiresAt,
            },
          },
          { returnDocument: 'after', session }
        )

        if (!claimed) {
          throw createHttpError(409, 'One or more selected seats are already reserved or booked')
        }

        claimedSeats.push(claimed)
      }

      const totalAmount = claimedSeats.reduce((sum, seat) => sum + seat.price, 0)
      if (!Number.isInteger(totalAmount) || totalAmount <= 0) {
        throw createHttpError(400, 'Calculated booking amount must be greater than zero')
      }

      const [booking] = await Booking.create(
        [
          {
            userId,
            showId,
            seatIds: sortedSeatIds,
            bookingReference: generateBookingReference(),
            totalAmount,
            status: 'pending',
            paymentStatus: 'pending',
          },
        ],
        { session }
      )

      await Seat.updateMany(
        { _id: { $in: sortedSeatIds }, showId },
        { $set: { bookingId: booking._id } },
        { session }
      )

      createdBookingId = booking._id
    })
  } finally {
    await session.endSession()
  }

  const showSeats = await Seat.find({ showId }).sort({ seatNumber: 1 }).lean()
  emitShowSeatsUpdated(showId, showSeats)

  return {
    alreadyExists: false,
    booking: await populateBookingById(createdBookingId),
  }
}

export async function getUserBookings(userId) {
  await releaseExpiredLocks()

  return Booking.find({ userId })
    .populate({
      path: 'showId',
      select: 'movieId theaterId screenNumber startTime endTime status',
      populate: [
        { path: 'movieId', select: 'title duration language genre certification posterUrl' },
        { path: 'theaterId', select: 'name location' },
      ],
    })
    .populate('seatIds', 'seatNumber category price status')
    .sort({ createdAt: -1 })
    .lean()
}

export async function getBookingDetails({ bookingId, requestingUser }) {
  assertValidObjectId(bookingId, 'bookingId')

  const booking = await Booking.findById(bookingId).select('userId showId').lean()
  if (!booking) {
    throw createHttpError(404, 'Booking not found')
  }

  const isOwner = String(booking.userId) === String(requestingUser._id)
  if (!isOwner && requestingUser.role !== 'admin') {
    throw createHttpError(403, 'Access denied: you cannot view another user booking')
  }

  await releaseExpiredLocks(booking.showId)

  return populateBookingById(bookingId)
}

export async function cancelUserBooking({ bookingId, requestingUser }) {
  assertValidObjectId(bookingId, 'bookingId')

  const session = await mongoose.startSession()
  let showId = null
  let cancelledConfirmedBooking = false

  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(bookingId).session(session)
      if (!booking) {
        throw createHttpError(404, 'Booking not found')
      }

      const isOwner = String(booking.userId) === String(requestingUser._id)
      if (!isOwner && requestingUser.role !== 'admin') {
        throw createHttpError(403, 'Access denied: you cannot cancel another user booking')
      }

      if (booking.status === 'cancelled') {
        throw createHttpError(400, 'Booking is already cancelled')
      }
      if (booking.status === 'expired') {
        throw createHttpError(400, 'Expired bookings cannot be cancelled')
      }

      const show = await Show.findById(booking.showId).session(session)
      if (!show) {
        throw createHttpError(404, 'Associated show not found')
      }

      if (new Date(show.startTime) <= new Date() && booking.status === 'confirmed') {
        throw createHttpError(400, 'Confirmed bookings cannot be cancelled after the show starts')
      }

      showId = booking.showId
      const previousStatus = booking.status
      cancelledConfirmedBooking = previousStatus === 'confirmed'
      booking.status = 'cancelled'
      await booking.save({ session })

      await Seat.updateMany(
        {
          _id: { $in: booking.seatIds },
          showId: booking.showId,
          bookingId: booking._id,
        },
        {
          $set: {
            status: 'available',
            lockedBy: null,
            lockExpiresAt: null,
            bookingId: null,
          },
        },
        { session }
      )

      if (previousStatus === 'confirmed') {
        await Payment.updateOne(
          { bookingId: booking._id, status: 'success' },
          {
            $set: {
              status: 'refund_pending',
              reconciliationNote: 'Booking cancelled; awaiting gateway refund confirmation',
            },
          },
          { session }
        )
      }
    })
  } finally {
    await session.endSession()
  }

  if (showId) {
    const showSeats = await Seat.find({ showId }).sort({ seatNumber: 1 }).lean()
    emitShowSeatsUpdated(showId, showSeats)
  }

  const booking = await populateBookingById(bookingId)
  await sendBookingCancellationEmail({
    bookingId,
    refundPending: cancelledConfirmedBooking,
  })

  return booking
}
