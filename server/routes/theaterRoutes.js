import express from 'express'
import {
  getTheaters,
  getTheaterById,
  createTheater,
  updateTheater,
  deleteTheater,
} from '../controllers/theaterController.js'
import { verifyToken, requireRole } from '../middleware/auth.js'

const router = express.Router()

router.get('/', getTheaters)
router.get('/:id', getTheaterById)
router.post('/', verifyToken, requireRole('admin'), createTheater)
router.patch('/:id', verifyToken, requireRole('admin'), updateTheater)
router.delete('/:id', verifyToken, requireRole('admin'), deleteTheater)

export default router
