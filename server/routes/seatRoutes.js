import express from 'express'
import rateLimit from 'express-rate-limit'
import { getShowSeats, lockSeats, releaseSeats } from '../controllers/seatController.js'
import { verifyToken } from '../middleware/auth.js'

const router = express.Router()

const seatActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many seat reservation requests, please try again later' },
})

router.get('/shows/:showId/seats', getShowSeats)
router.post('/seats/lock', verifyToken, seatActionLimiter, lockSeats)
router.post('/seats/release', verifyToken, seatActionLimiter, releaseSeats)

export default router
