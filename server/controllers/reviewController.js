import mongoose from 'mongoose'
import Review from '../models/reviewModel.js'
import Movie from '../models/movieModel.js'
import { assertValidObjectId, isPlainObject, parsePagination } from '../middleware/validate.js'

export async function getReviewsByMovie(req, res, next) {
  try {
    const { movieId } = req.params
    assertValidObjectId(movieId, 'movieId')

    const movieExists = await Movie.exists({ _id: movieId })
    if (!movieExists) {
      return res.status(404).json({ message: 'Movie not found' })
    }

    const { page, limit, skip } = parsePagination(req.query)

    const [total, reviews, summary] = await Promise.all([
      Review.countDocuments({ movieId }),
      Review.find({ movieId })
        .populate('userId', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Review.aggregate([
        { $match: { movieId: new mongoose.Types.ObjectId(movieId) } },
        {
          $group: {
            _id: '$movieId',
            averageRating: { $avg: '$rating' },
            reviewCount: { $sum: 1 },
          },
        },
      ]),
    ])

    const stats = summary[0]
      ? {
          averageRating: Number(summary[0].averageRating.toFixed(1)),
          reviewCount: summary[0].reviewCount,
        }
      : { averageRating: null, reviewCount: 0 }

    return res.status(200).json({
      reviews,
      summary: stats,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    })
  } catch (error) {
    return next(error)
  }
}

export async function createReview(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { movieId, rating, comment } = req.body
    assertValidObjectId(movieId, 'movieId')

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be an integer between 1 and 5' })
    }

    if (comment !== undefined && typeof comment !== 'string') {
      return res.status(400).json({ message: 'Comment must be a string' })
    }

    const trimmedComment = typeof comment === 'string' ? comment.trim() : ''
    if (trimmedComment.length > 1000) {
      return res.status(400).json({ message: 'Comment must not exceed 1000 characters' })
    }

    const movieExists = await Movie.exists({ _id: movieId })
    if (!movieExists) {
      return res.status(404).json({ message: 'Movie not found' })
    }

    const existing = await Review.findOne({ userId: req.user._id, movieId }).lean()
    if (existing) {
      return res.status(409).json({ message: 'You have already reviewed this movie' })
    }

    const review = await Review.create({
      userId: req.user._id,
      movieId,
      rating,
      comment: trimmedComment,
    })

    return res.status(201).json({
      message: 'Review submitted successfully',
      review,
    })
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'You have already reviewed this movie' })
    }
    return next(error)
  }
}

export async function updateReview(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'review ID')

    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const review = await Review.findById(req.params.id)
    if (!review) {
      return res.status(404).json({ message: 'Review not found' })
    }

    if (String(review.userId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Access denied: you can only edit your own review' })
    }

    const updates = {}
    if ('rating' in req.body) {
      if (!Number.isInteger(req.body.rating) || req.body.rating < 1 || req.body.rating > 5) {
        return res.status(400).json({ message: 'Rating must be an integer between 1 and 5' })
      }
      updates.rating = req.body.rating
    }

    if ('comment' in req.body) {
      if (typeof req.body.comment !== 'string') {
        return res.status(400).json({ message: 'Comment must be a string' })
      }
      const trimmedComment = req.body.comment.trim()
      if (trimmedComment.length > 1000) {
        return res.status(400).json({ message: 'Comment must not exceed 1000 characters' })
      }
      updates.comment = trimmedComment
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Provide rating or comment to update' })
    }

    Object.assign(review, updates)
    await review.save()

    return res.status(200).json({
      message: 'Review updated successfully',
      review,
    })
  } catch (error) {
    return next(error)
  }
}

export async function deleteReview(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'review ID')

    const review = await Review.findById(req.params.id)
    if (!review) {
      return res.status(404).json({ message: 'Review not found' })
    }

    const isOwner = String(review.userId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied: insufficient permissions' })
    }

    await Review.deleteOne({ _id: review._id })
    return res.status(200).json({ message: 'Review deleted successfully' })
  } catch (error) {
    return next(error)
  }
}
