import Theater from '../models/theaterModel.js'
import Show from '../models/showModel.js'
import Seat from '../models/seatModel.js'
import Booking from '../models/bookingModel.js'
import {
  assertValidObjectId,
  escapeRegex,
  isPlainObject,
  parsePagination,
} from '../middleware/validate.js'

export async function getTheaters(req, res, next) {
  try {
    const filter = {}
    if (typeof req.query.city === 'string' && req.query.city.trim()) {
      filter['location.city'] = new RegExp(escapeRegex(req.query.city.trim()), 'i')
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      filter.name = new RegExp(escapeRegex(req.query.search.trim()), 'i')
    }

    const { page, limit, skip } = parsePagination(req.query)
    const [total, theaters] = await Promise.all([
      Theater.countDocuments(filter),
      Theater.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    ])

    return res.status(200).json({
      theaters,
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

export async function getTheaterById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'theater ID')

    const theater = await Theater.findById(req.params.id).lean()
    if (!theater) {
      return res.status(404).json({ message: 'Theater not found' })
    }

    return res.status(200).json({ theater })
  } catch (error) {
    return next(error)
  }
}

export async function createTheater(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { name, location, screens } = req.body
    const theater = await Theater.create({ name, location, screens })

    return res.status(201).json({
      message: 'Theater created successfully',
      theater,
    })
  } catch (error) {
    return next(error)
  }
}

export async function updateTheater(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'theater ID')

    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const theater = await Theater.findById(req.params.id)
    if (!theater) {
      return res.status(404).json({ message: 'Theater not found' })
    }

    const updates = {}
    if ('name' in req.body) updates.name = req.body.name
    if ('location' in req.body) updates.location = req.body.location

    if ('screens' in req.body) {
      if (!Array.isArray(req.body.screens) || req.body.screens.length === 0) {
        return res.status(400).json({ message: 'Screens must be a non-empty array' })
      }

      // Protect active shows and reserved/booked seats from breaking layout changes
      const activeShows = await Show.find({
        theaterId: theater._id,
        status: 'scheduled',
      }).lean()

      const activeShowIds = activeShows.map((s) => s._id)
      const [activeBookingsCount, protectedSeats] = activeShowIds.length
        ? await Promise.all([
            Booking.countDocuments({
              showId: { $in: activeShowIds },
              status: { $in: ['pending', 'confirmed'] },
            }),
            Seat.find({
              showId: { $in: activeShowIds },
              status: { $in: ['locked', 'booked'] },
            })
              .select('showId seatNumber category')
              .lean(),
          ])
        : [0, []]

      const newScreensByNumber = new Map()
      for (const scr of req.body.screens) {
        newScreensByNumber.set(scr.screenNumber, scr)
      }

      for (const show of activeShows) {
        const nextScreen = newScreensByNumber.get(show.screenNumber)
        if (!nextScreen) {
          return res.status(409).json({
            message: `Cannot remove screen ${show.screenNumber} because active shows depend on it`,
          })
        }

        const oldScreen = theater.screens.find((s) => s.screenNumber === show.screenNumber)
        if (oldScreen && (activeBookingsCount > 0 || protectedSeats.length > 0)) {
          const nextSeatsMap = new Map(
            (nextScreen.seatLayout || []).map((seat) => [
              String(seat.seatNumber).trim().toUpperCase(),
              String(seat.category).trim().toLowerCase(),
            ])
          )

          for (const oldSeat of oldScreen.seatLayout) {
            const key = String(oldSeat.seatNumber).trim().toUpperCase()
            const newCategory = nextSeatsMap.get(key)
            if (!newCategory || newCategory !== String(oldSeat.category).trim().toLowerCase()) {
              return res.status(409).json({
                message: `Cannot modify seat ${key} on screen ${show.screenNumber} while active shows or bookings exist`,
              })
            }
          }
        }
      }

      updates.screens = req.body.screens
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid theater fields provided for update' })
    }

    const updated = await Theater.findByIdAndUpdate(
      theater._id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    )

    return res.status(200).json({
      message: 'Theater updated successfully',
      theater: updated,
    })
  } catch (error) {
    return next(error)
  }
}

export async function deleteTheater(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'theater ID')

    const theater = await Theater.findById(req.params.id)
    if (!theater) {
      return res.status(404).json({ message: 'Theater not found' })
    }

    const dependentShow = await Show.exists({ theaterId: theater._id })
    if (dependentShow) {
      return res.status(409).json({
        message: 'Cannot delete theater because it has scheduled or historical shows',
      })
    }

    await Theater.deleteOne({ _id: theater._id })
    return res.status(200).json({ message: 'Theater deleted successfully' })
  } catch (error) {
    return next(error)
  }
}
