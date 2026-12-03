import express from 'express'
import {
  getShows,
  getShowById,
  createShow,
  updateShow,
  deleteShow,
} from '../controllers/showController.js'
import { verifyToken, requireRole } from '../middleware/auth.js'

const router = express.Router()

router.get('/', getShows)
router.get('/:id', getShowById)
router.post('/', verifyToken, requireRole('admin'), createShow)
router.patch('/:id', verifyToken, requireRole('admin'), updateShow)
router.delete('/:id', verifyToken, requireRole('admin'), deleteShow)

export default router
