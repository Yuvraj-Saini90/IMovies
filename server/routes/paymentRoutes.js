import express from 'express'
import rateLimit from 'express-rate-limit'
import {
  getPaymentConfig,
  createOrder,
  verifyPayment,
  completeDemo,
  failPayment,
  getBookingPayments,
  refundPayment,
  webhookHandler,
} from '../controllers/paymentController.js'
import { verifyToken, requireRole } from '../middleware/auth.js'

const router = express.Router()

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many payment requests, please try again later' },
})

router.get('/config', getPaymentConfig)
router.post('/create-order', verifyToken, paymentLimiter, createOrder)
router.post('/verify', verifyToken, paymentLimiter, verifyPayment)
router.post('/demo/complete', verifyToken, paymentLimiter, completeDemo)
router.post('/failure', verifyToken, paymentLimiter, failPayment)
router.get('/booking/:bookingId', verifyToken, getBookingPayments)
router.post('/:paymentId/refund', verifyToken, requireRole('admin'), refundPayment)
router.post('/webhook', webhookHandler)

export default router
