import {
  createPendingBooking,
  getUserBookings,
  getBookingDetails,
  cancelUserBooking,
} from '../services/bookingService.js'
import { isPlainObject } from '../middleware/validate.js'

export async function createBooking(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { showId, seatIds } = req.body
    const result = await createPendingBooking({
      userId: req.user._id,
      showId,
      seatIds,
    })

    if (result.alreadyExists) {
      return res.status(200).json({
        message: 'Existing pending booking returned',
        booking: result.booking,
      })
    }

    return res.status(201).json({
      message: 'Pending booking created successfully',
      booking: result.booking,
    })
  } catch (error) {
    return next(error)
  }
}

export async function getMyBookings(req, res, next) {
  try {
    const bookings = await getUserBookings(req.user._id)
    return res.status(200).json({ bookings })
  } catch (error) {
    return next(error)
  }
}

export async function getBookingById(req, res, next) {
  try {
    const booking = await getBookingDetails({
      bookingId: req.params.id,
      requestingUser: req.user,
    })
    return res.status(200).json({ booking })
  } catch (error) {
    return next(error)
  }
}

export async function cancelBooking(req, res, next) {
  try {
    const booking = await cancelUserBooking({
      bookingId: req.params.id,
      requestingUser: req.user,
    })
    return res.status(200).json({
      message: 'Booking cancelled successfully',
      booking,
    })
  } catch (error) {
    return next(error)
  }
}
