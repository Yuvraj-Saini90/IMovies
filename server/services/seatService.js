import mongoose from 'mongoose'
import Seat from '../models/seatModel.js'
import Show from '../models/showModel.js'
import Booking from '../models/bookingModel.js'
import { emitShowSeatsUpdated, formatPublicSeat } from '../config/socket.js'
import { assertValidObjectId, createHttpError } from '../middleware/validate.js'

export function getSeatLockMinutes() {
  const parsed = Number(process.env.SEAT_LOCK_MINUTES)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5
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
      throw createHttpError(400, 'Duplicate seatIds are not allowed in a single request')
    }
    seen.add(id)
  }

  return normalized.sort()
}

export async function releaseExpiredLocks(showId = null) {
  const now = new Date()
  const query = {
    status: 'locked',
    lockExpiresAt: { $lte: now },
  }
  if (showId) {
    query.showId = showId
  }

  const expiredSeats = await Seat.find(query).select('_id showId bookingId').lean()
  if (expiredSeats.length === 0) {
    return []
  }

  const seatIds = expiredSeats.map((s) => s._id)
  const affectedShowIds = [...new Set(expiredSeats.map((s) => String(s.showId)))]
  const bookingIds = [
    ...new Set(expiredSeats.map((s) => s.bookingId).filter(Boolean).map(String)),
  ]

  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      await Seat.updateMany(
        {
          _id: { $in: seatIds },
          status: 'locked',
          lockExpiresAt: { $lte: now },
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

      if (bookingIds.length > 0) {
        await Booking.updateMany(
          {
            _id: { $in: bookingIds },
            status: 'pending',
            paymentStatus: { $ne: 'paid' },
          },
          {
            $set: { status: 'expired' },
          },
          { session }
        )
      }
    })
  } finally {
    await session.endSession()
  }

  for (const affectedShowId of affectedShowIds) {
    const updatedSeats = await Seat.find({ showId: affectedShowId }).sort({ seatNumber: 1 }).lean()
    emitShowSeatsUpdated(affectedShowId, updatedSeats)
  }

  return expiredSeats
}

export async function getSeatsForShow(showId) {
  assertValidObjectId(showId, 'showId')

  const show = await Show.findById(showId).select('_id status startTime endTime').lean()
  if (!show) {
    throw createHttpError(404, 'Show not found')
  }

  await releaseExpiredLocks(showId)

  const seats = await Seat.find({ showId }).sort({ seatNumber: 1 }).lean()
  return seats.map(formatPublicSeat)
}

export async function lockSeatsForUser({ showId, seatIds, userId, bookingId = null }) {
  assertValidObjectId(showId, 'showId')
  const sortedSeatIds = normalizeUniqueSeatIds(seatIds)

  const show = await Show.findById(showId).lean()
  if (!show) {
    throw createHttpError(404, 'Show not found')
  }
  if (show.status !== 'scheduled') {
    throw createHttpError(400, 'Seats cannot be locked for a cancelled or completed show')
  }

  const now = new Date()
  if (new Date(show.endTime) <= now) {
    throw createHttpError(400, 'Show has already ended')
  }

  const lockExpiresAt = new Date(now.getTime() + getSeatLockMinutes() * 60 * 1000)
  const session = await mongoose.startSession()
  let lockedSeats = []

  try {
    await session.withTransaction(async () => {
      const validCount = await Seat.countDocuments({
        _id: { $in: sortedSeatIds },
        showId,
      }).session(session)

      if (validCount !== sortedSeatIds.length) {
        throw createHttpError(400, 'All selected seats must belong to the specified show')
      }

      const existingBeforeLock = await Seat.find({
        _id: { $in: sortedSeatIds },
        showId,
        status: 'locked',
        lockExpiresAt: { $lte: now },
        bookingId: { $ne: null },
      })
        .select('bookingId')
        .session(session)
        .lean()

      const expiredBookingIds = [
        ...new Set(existingBeforeLock.map((s) => s.bookingId).filter(Boolean).map(String)),
      ]

      if (expiredBookingIds.length > 0) {
        await Booking.updateMany(
          {
            _id: { $in: expiredBookingIds },
            status: 'pending',
            paymentStatus: { $ne: 'paid' },
          },
          { $set: { status: 'expired' } },
          { session }
        )
      }

      lockedSeats = []
      // Lock seats deterministically within a transaction so partial locks never persist
      for (const seatId of sortedSeatIds) {
        const updatedSeat = await Seat.findOneAndUpdate(
          {
            _id: seatId,
            showId,
            $or: [
              { status: 'available' },
              { status: 'locked', lockExpiresAt: { $lte: now } },
            ],
          },
          {
            $set: {
              status: 'locked',
              lockedBy: userId,
              lockExpiresAt,
              bookingId,
            },
          },
          { returnDocument: 'after', session }
        )

        if (!updatedSeat) {
          throw createHttpError(409, 'One or more selected seats are already locked or booked')
        }

        lockedSeats.push(updatedSeat)
      }
    })
  } finally {
    await session.endSession()
  }

  const showSeats = await Seat.find({ showId }).sort({ seatNumber: 1 }).lean()
  emitShowSeatsUpdated(showId, showSeats)

  return {
    lockExpiresAt,
    seats: lockedSeats.map(formatPublicSeat),
  }
}

export async function releaseSeatsForUser({ showId, seatIds, userId }) {
  assertValidObjectId(showId, 'showId')
  const sortedSeatIds = normalizeUniqueSeatIds(seatIds)

  const session = await mongoose.startSession()
  let releasedCount = 0

  try {
    await session.withTransaction(async () => {
      const seats = await Seat.find({
        _id: { $in: sortedSeatIds },
        showId,
      }).session(session)

      if (seats.length !== sortedSeatIds.length) {
        throw createHttpError(400, 'All seats must belong to the specified show')
      }

      const now = new Date()
      const linkedBookingIds = new Set()

      for (const seat of seats) {
        if (seat.status === 'booked') {
          throw createHttpError(409, 'Booked seats cannot be released directly')
        }
        if (seat.status !== 'locked') {
          throw createHttpError(400, `Seat ${seat.seatNumber} is not currently locked`)
        }
        if (String(seat.lockedBy) !== String(userId)) {
          throw createHttpError(403, 'You can only release your own seat locks')
        }
        if (seat.lockExpiresAt && seat.lockExpiresAt > now && seat.bookingId) {
          linkedBookingIds.add(String(seat.bookingId))
        }
      }

      const updateResult = await Seat.updateMany(
        {
          _id: { $in: sortedSeatIds },
          showId,
          status: 'locked',
          lockedBy: userId,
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

      releasedCount = updateResult.modifiedCount

      if (linkedBookingIds.size > 0) {
        await Booking.updateMany(
          {
            _id: { $in: [...linkedBookingIds] },
            userId,
            status: 'pending',
          },
          { $set: { status: 'cancelled' } },
          { session }
        )
      }
    })
  } finally {
    await session.endSession()
  }

  const showSeats = await Seat.find({ showId }).sort({ seatNumber: 1 }).lean()
  emitShowSeatsUpdated(showId, showSeats)

  return { releasedCount }
}
