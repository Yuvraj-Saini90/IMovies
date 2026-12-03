import express from 'express'
import rateLimit from 'express-rate-limit'
import {
  createBooking,
  getMyBookings,
  getBookingById,
  cancelBooking,
} from '../controllers/bookingController.js'
import { verifyToken } from '../middleware/auth.js'

const router = express.Router()

const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many booking requests, please try again later' },
})

router.post('/', verifyToken, bookingLimiter, createBooking)
router.get('/', verifyToken, getMyBookings)
router.get('/:id', verifyToken, getBookingById)
router.post('/:id/cancel', verifyToken, bookingLimiter, cancelBooking)

export default router
