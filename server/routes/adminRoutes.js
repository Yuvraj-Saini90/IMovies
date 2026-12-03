import express from 'express'
import {
  listUsers,
  listAllBookings,
  listPayments,
  getAdminStats,
  listAllReviews,
  moderateDeleteReview,
} from '../controllers/adminController.js'
import { verifyToken, requireRole } from '../middleware/auth.js'

const router = express.Router()

router.use(verifyToken, requireRole('admin'))

router.get('/users', listUsers)
router.get('/bookings', listAllBookings)
router.get('/payments', listPayments)
router.get('/stats', getAdminStats)
router.get('/reviews', listAllReviews)
router.delete('/reviews/:id', moderateDeleteReview)

export default router
