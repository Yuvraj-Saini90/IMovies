import {
  getSeatsForShow,
  lockSeatsForUser,
  releaseSeatsForUser,
} from '../services/seatService.js'
import { isPlainObject } from '../middleware/validate.js'

export async function getShowSeats(req, res, next) {
  try {
    const seats = await getSeatsForShow(req.params.showId)
    return res.status(200).json({ seats })
  } catch (error) {
    return next(error)
  }
}

export async function lockSeats(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { showId, seatIds } = req.body
    const result = await lockSeatsForUser({
      showId,
      seatIds,
      userId: req.user._id,
    })

    return res.status(200).json({
      message: 'Seats locked successfully',
      lockExpiresAt: result.lockExpiresAt,
      seats: result.seats,
    })
  } catch (error) {
    return next(error)
  }
}

export async function releaseSeats(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { showId, seatIds } = req.body
    const result = await releaseSeatsForUser({
      showId,
      seatIds,
      userId: req.user._id,
    })

    return res.status(200).json({
      message: 'Seats released successfully',
      releasedCount: result.releasedCount,
    })
  } catch (error) {
    return next(error)
  }
}
