import express from 'express'
import rateLimit from 'express-rate-limit'
import {
  register,
  login,
  logout,
  getCurrentUser,
} from '../controllers/authController.js'
import { verifyToken } from '../middleware/auth.js'

const router = express.Router()

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many authentication requests, please try again later',
  },
})

router.post('/register', authRateLimiter, register)
router.post('/login', authRateLimiter, login)
router.post('/logout', verifyToken, logout)
router.get('/me', verifyToken, getCurrentUser)

export default router
