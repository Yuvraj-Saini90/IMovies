import mongoose from 'mongoose'
import Show from '../models/showModel.js'
import Movie from '../models/movieModel.js'
import Theater from '../models/theaterModel.js'
import Seat from '../models/seatModel.js'
import Booking from '../models/bookingModel.js'
import {
  assertValidObjectId,
  createHttpError,
  escapeRegex,
  isPlainObject,
  parsePagination,
} from '../middleware/validate.js'

function validatePricingAgainstLayout(screen, ticketPrices) {
  if (!isPlainObject(ticketPrices) || Object.keys(ticketPrices).length === 0) {
    throw createHttpError(400, 'ticketPrices must map categories to integer paise values')
  }

  for (const [category, price] of Object.entries(ticketPrices)) {
    if (!category.trim() || !Number.isInteger(price) || price < 0) {
      throw createHttpError(400, `Invalid ticket price for category "${category}"`)
    }
  }

  const normalizedPrices = {}
  for (const [category, price] of Object.entries(ticketPrices)) {
    normalizedPrices[category.trim().toLowerCase()] = price
  }

  for (const seat of screen.seatLayout) {
    const cat = String(seat.category).trim().toLowerCase()
    if (!(cat in normalizedPrices)) {
      throw createHttpError(400, `Missing ticket price for seat category "${cat}"`)
    }
  }

  return normalizedPrices
}

export async function getShows(req, res, next) {
  try {
    const { movieId, theaterId, date, location, city, status } = req.query
    const filter = {}

    if (movieId) {
      assertValidObjectId(movieId, 'movieId')
      filter.movieId = movieId
    }

    if (theaterId) {
      assertValidObjectId(theaterId, 'theaterId')
      filter.theaterId = theaterId
    }

    if (status) {
      if (!['scheduled', 'cancelled', 'completed'].includes(status)) {
        return res.status(400).json({ message: 'Invalid show status filter' })
      }
      filter.status = status
    } else {
      filter.status = 'scheduled'
    }

    if (date) {
      const parsed = new Date(`${String(date)}T00:00:00.000Z`)
      if (Number.isNaN(parsed.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
        return res.status(400).json({ message: 'Date filter must be in YYYY-MM-DD format' })
      }
      const nextDay = new Date(parsed.getTime() + 24 * 60 * 60 * 1000)
      filter.startTime = { $gte: parsed, $lt: nextDay }
    }

    const locationQuery = typeof location === 'string' && location.trim()
      ? location.trim()
      : typeof city === 'string' && city.trim()
        ? city.trim()
        : null

    if (locationQuery) {
      const regex = new RegExp(escapeRegex(locationQuery), 'i')
      const matchingTheaters = await Theater.find({
        $or: [{ 'location.city': regex }, { 'location.state': regex }],
      }).select('_id')
      const ids = matchingTheaters.map((t) => t._id)
      if (filter.theaterId) {
        if (!ids.some((id) => String(id) === String(filter.theaterId))) {
          return res.status(200).json({
            shows: [],
            pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
          })
        }
      } else {
        filter.theaterId = { $in: ids }
      }
    }

    const { page, limit, skip } = parsePagination(req.query)
    const [total, shows] = await Promise.all([
      Show.countDocuments(filter),
      Show.find(filter)
        .populate('movieId', 'title duration language genre certification posterUrl')
        .populate('theaterId', 'name location')
        .sort({ startTime: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ])

    return res.status(200).json({
      shows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    })
  } catch (error) {
    return next(error)
  }
}

export async function getShowById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'show ID')

    const show = await Show.findById(req.params.id)
      .populate('movieId', 'title duration language genre certification posterUrl')
      .populate('theaterId', 'name location screens')
      .lean()

    if (!show) {
      return res.status(404).json({ message: 'Show not found' })
    }

    return res.status(200).json({ show })
  } catch (error) {
    return next(error)
  }
}

export async function createShow(req, res, next) {
  const session = await mongoose.startSession()
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { movieId, theaterId, screenNumber, startTime, endTime, ticketPrices } = req.body

    assertValidObjectId(movieId, 'movieId')
    assertValidObjectId(theaterId, 'theaterId')

    if (!Number.isInteger(screenNumber) || screenNumber < 1) {
      return res.status(400).json({ message: 'screenNumber must be a positive integer' })
    }

    const start = new Date(startTime)
    const end = new Date(endTime)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ message: 'Valid startTime and endTime (endTime > startTime) are required' })
    }

    let createdShow = null
    let seatCount = 0

    await session.withTransaction(async () => {
      // Touch the theater document inside the transaction to serialize concurrent show creation per theater
      const theater = await Theater.findOneAndUpdate(
        { _id: theaterId },
        { $inc: { __v: 1 } },
        { returnDocument: 'after', session }
      )
      if (!theater) {
        throw createHttpError(404, 'Theater not found')
      }

      const movieExists = await Movie.exists({ _id: movieId }).session(session)
      if (!movieExists) {
        throw createHttpError(404, 'Movie not found')
      }

      const screen = theater.screens.find((s) => s.screenNumber === screenNumber)
      if (!screen) {
        throw createHttpError(400, `Screen ${screenNumber} does not exist in this theater`)
      }

      const normalizedPrices = validatePricingAgainstLayout(screen, ticketPrices)

      const overlappingShow = await Show.findOne({
        theaterId,
        screenNumber,
        status: 'scheduled',
        startTime: { $lt: end },
        endTime: { $gt: start },
      }).session(session)

      if (overlappingShow) {
        throw createHttpError(409, 'Show overlaps with an existing scheduled show on this screen')
      }

      const [show] = await Show.create(
        [
          {
            movieId,
            theaterId,
            screenNumber,
            startTime: start,
            endTime: end,
            ticketPrices: normalizedPrices,
            status: 'scheduled',
          },
        ],
        { session }
      )

      const seatDocs = screen.seatLayout.map((seat) => {
        const category = String(seat.category).trim().toLowerCase()
        return {
          showId: show._id,
          seatNumber: String(seat.seatNumber).trim().toUpperCase(),
          category,
          price: normalizedPrices[category],
          status: 'available',
          lockedBy: null,
          lockExpiresAt: null,
          bookingId: null,
        }
      })

      await Seat.insertMany(seatDocs, { session })
      createdShow = show
      seatCount = seatDocs.length
    })

    return res.status(201).json({
      message: 'Show scheduled successfully',
      show: createdShow,
      seatsGenerated: seatCount,
    })
  } catch (error) {
    return next(error)
  } finally {
    await session.endSession()
  }
}

export async function updateShow(req, res, next) {
  const session = await mongoose.startSession()
  try {
    assertValidObjectId(req.params.id, 'show ID')

    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const allowedFields = ['startTime', 'endTime', 'ticketPrices', 'status', 'screenNumber']
    const hasUpdate = allowedFields.some((f) => f in req.body)
    if (!hasUpdate) {
      return res.status(400).json({ message: 'No valid show fields provided for update' })
    }

    let updatedShow = null

    await session.withTransaction(async () => {
      const show = await Show.findById(req.params.id).session(session)
      if (!show) {
        throw createHttpError(404, 'Show not found')
      }

      const [activeBookingCount, activeSeatCount] = await Promise.all([
        Booking.countDocuments({
          showId: show._id,
          status: { $in: ['pending', 'confirmed'] },
        }).session(session),
        Seat.countDocuments({
          showId: show._id,
          status: { $in: ['locked', 'booked'] },
        }).session(session),
      ])

      if (activeBookingCount > 0 || activeSeatCount > 0) {
        throw createHttpError(
          409,
          'Cannot modify a show that has active seat reservations or confirmed bookings'
        )
      }

      const nextScreenNumber =
        'screenNumber' in req.body ? req.body.screenNumber : show.screenNumber
      const nextStart = 'startTime' in req.body ? new Date(req.body.startTime) : show.startTime
      const nextEnd = 'endTime' in req.body ? new Date(req.body.endTime) : show.endTime
      const nextStatus = 'status' in req.body ? req.body.status : show.status

      if (!Number.isInteger(nextScreenNumber) || nextScreenNumber < 1) {
        throw createHttpError(400, 'screenNumber must be a positive integer')
      }

      if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime()) || nextEnd <= nextStart) {
        throw createHttpError(400, 'Valid startTime and endTime (endTime > startTime) are required')
      }

      const theater = await Theater.findOneAndUpdate(
        { _id: show.theaterId },
        { $inc: { __v: 1 } },
        { returnDocument: 'after', session }
      )
      if (!theater) {
        throw createHttpError(404, 'Associated theater not found')
      }

      const screen = theater.screens.find((s) => s.screenNumber === nextScreenNumber)
      if (!screen) {
        throw createHttpError(400, `Screen ${nextScreenNumber} does not exist in this theater`)
      }

      if (nextStatus === 'scheduled') {
        const overlappingShow = await Show.findOne({
          _id: { $ne: show._id },
          theaterId: show.theaterId,
          screenNumber: nextScreenNumber,
          status: 'scheduled',
          startTime: { $lt: nextEnd },
          endTime: { $gt: nextStart },
        }).session(session)

        if (overlappingShow) {
          throw createHttpError(409, 'Show overlaps with an existing scheduled show on this screen')
        }
      }

      const nextPrices =
        'ticketPrices' in req.body
          ? validatePricingAgainstLayout(screen, req.body.ticketPrices)
          : show.ticketPrices

      const needsSeatRebuild =
        nextScreenNumber !== show.screenNumber || 'ticketPrices' in req.body

      show.screenNumber = nextScreenNumber
      show.startTime = nextStart
      show.endTime = nextEnd
      show.ticketPrices = nextPrices
      show.status = nextStatus

      await show.save({ session })

      if (needsSeatRebuild) {
        await Seat.deleteMany({ showId: show._id }).session(session)
        const seatDocs = screen.seatLayout.map((seat) => {
          const category = String(seat.category).trim().toLowerCase()
          return {
            showId: show._id,
            seatNumber: String(seat.seatNumber).trim().toUpperCase(),
            category,
            price: nextPrices[category],
            status: 'available',
            lockedBy: null,
            lockExpiresAt: null,
            bookingId: null,
          }
        })
        await Seat.insertMany(seatDocs, { session })
      }

      updatedShow = show
    })

    return res.status(200).json({
      message: 'Show updated successfully',
      show: updatedShow,
    })
  } catch (error) {
    return next(error)
  } finally {
    await session.endSession()
  }
}

export async function deleteShow(req, res, next) {
  const session = await mongoose.startSession()
  try {
    assertValidObjectId(req.params.id, 'show ID')

    await session.withTransaction(async () => {
      const show = await Show.findById(req.params.id).session(session)
      if (!show) {
        throw createHttpError(404, 'Show not found')
      }

      const [activeBookingCount, activeSeatCount] = await Promise.all([
        Booking.countDocuments({
          showId: show._id,
          status: { $in: ['pending', 'confirmed'] },
        }).session(session),
        Seat.countDocuments({
          showId: show._id,
          status: { $in: ['locked', 'booked'] },
        }).session(session),
      ])

      if (activeBookingCount > 0 || activeSeatCount > 0) {
        throw createHttpError(
          409,
          'Cannot delete show with active reservations or confirmed bookings'
        )
      }

      await Seat.deleteMany({ showId: show._id }).session(session)
      await Show.deleteOne({ _id: show._id }).session(session)
    })

    return res.status(200).json({ message: 'Show deleted successfully' })
  } catch (error) {
    return next(error)
  } finally {
    await session.endSession()
  }
}
