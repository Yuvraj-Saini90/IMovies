import express from 'express'
import {
  getReviewsByMovie,
  createReview,
  updateReview,
  deleteReview,
} from '../controllers/reviewController.js'
import { verifyToken } from '../middleware/auth.js'

const router = express.Router()

router.get('/movie/:movieId', getReviewsByMovie)
router.post('/', verifyToken, createReview)
router.patch('/:id', verifyToken, updateReview)
router.delete('/:id', verifyToken, deleteReview)

export default router
