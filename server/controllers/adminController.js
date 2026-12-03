import User from '../models/userModel.js'
import Movie from '../models/movieModel.js'
import Theater from '../models/theaterModel.js'
import Show from '../models/showModel.js'
import Booking from '../models/bookingModel.js'
import Payment from '../models/paymentModel.js'
import Review from '../models/reviewModel.js'
import { assertValidObjectId, escapeRegex, parsePagination } from '../middleware/validate.js'

export async function listUsers(req, res, next) {
  try {
    const filter = {}
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i')
      filter.$or = [{ name: regex }, { email: regex }]
    }

    const { page, limit, skip } = parsePagination(req.query)
    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('_id name email phone role createdAt updatedAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ])

    return res.status(200).json({
      users,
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

export async function listAllBookings(req, res, next) {
  try {
    const filter = {}
    if (req.query.status) {
      if (!['pending', 'confirmed', 'cancelled', 'expired'].includes(req.query.status)) {
        return res.status(400).json({ message: 'Invalid booking status filter' })
      }
      filter.status = req.query.status
    }
    if (req.query.showId) {
      assertValidObjectId(req.query.showId, 'showId')
      filter.showId = req.query.showId
    }
    if (req.query.userId) {
      assertValidObjectId(req.query.userId, 'userId')
      filter.userId = req.query.userId
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      filter.bookingReference = new RegExp(escapeRegex(req.query.search.trim()), 'i')
    }

    const { page, limit, skip } = parsePagination(req.query)
    const [total, bookings] = await Promise.all([
      Booking.countDocuments(filter),
      Booking.find(filter)
        .populate('userId', 'name email role')
        .populate({
          path: 'showId',
          select: 'movieId theaterId screenNumber startTime status',
          populate: [
            { path: 'movieId', select: 'title' },
            { path: 'theaterId', select: 'name location.city' },
          ],
        })
        .populate('seatIds', 'seatNumber category price')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ])

    return res.status(200).json({
      bookings,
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

export async function listPayments(req, res, next) {
  try {
    const filter = {}
    if (req.query.status) {
      if (!['created', 'success', 'failed', 'refund_pending', 'refunded'].includes(req.query.status)) {
        return res.status(400).json({ message: 'Invalid payment status filter' })
      }
      filter.status = req.query.status
    }
    if (req.query.requiresReconciliation === 'true') {
      filter.requiresReconciliation = true
    }

    const { page, limit, skip } = parsePagination(req.query)
    const [total, payments] = await Promise.all([
      Payment.countDocuments(filter),
      Payment.find(filter)
        .populate('bookingId', 'bookingReference status paymentStatus userId showId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ])

    return res.status(200).json({
      payments,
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

export async function getAdminStats(req, res, next) {
  try {
    const [
      usersCount,
      moviesCount,
      theatersCount,
      showsCount,
      bookingBreakdown,
      paymentBreakdown,
    ] = await Promise.all([
      User.countDocuments(),
      Movie.countDocuments(),
      Theater.countDocuments(),
      Show.countDocuments(),
      Booking.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        {
          $match: {
            status: { $in: ['success', 'refund_pending', 'refunded'] },
          },
        },
        {
          $group: {
            _id: {
              status: '$status',
              isSimulated: { $ifNull: ['$isSimulated', false] },
            },
            totalPaise: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
    ])

    const bookingsByStatus = {
      pending: 0,
      confirmed: 0,
      cancelled: 0,
      expired: 0,
    }
    for (const row of bookingBreakdown) {
      if (row._id in bookingsByStatus) {
        bookingsByStatus[row._id] = row.count
      }
    }
    const totalBookings = Object.values(bookingsByStatus).reduce((sum, n) => sum + n, 0)

    const statusTotals = {
      success: { totalPaise: 0, count: 0 },
      refund_pending: { totalPaise: 0, count: 0 },
      refunded: { totalPaise: 0, count: 0 },
    }
    let demoCapturedPaise = 0
    let razorpayCapturedPaise = 0

    for (const row of paymentBreakdown) {
      const status = row._id?.status
      const isSimulated = Boolean(row._id?.isSimulated)
      if (status in statusTotals) {
        statusTotals[status].totalPaise += row.totalPaise
        statusTotals[status].count += row.count
      }
      if (isSimulated) {
        demoCapturedPaise += row.totalPaise
      } else {
        razorpayCapturedPaise += row.totalPaise
      }
    }

    const successStats = statusTotals.success
    const refundPendingStats = statusTotals.refund_pending
    const refundedStats = statusTotals.refunded

    const grossCapturedPaise =
      successStats.totalPaise + refundPendingStats.totalPaise + refundedStats.totalPaise
    const netRevenuePaise = grossCapturedPaise - refundedStats.totalPaise

    return res.status(200).json({
      counts: {
        users: usersCount,
        movies: moviesCount,
        theaters: theatersCount,
        shows: showsCount,
        bookings: {
          total: totalBookings,
          ...bookingsByStatus,
        },
      },
      revenue: {
        currency: 'INR',
        grossCapturedPaise,
        confirmedSuccessPaise: successStats.totalPaise,
        refundPendingPaise: refundPendingStats.totalPaise,
        refundedPaise: refundedStats.totalPaise,
        netRevenuePaise,
        settledPaymentCount: successStats.count,
        refundedPaymentCount: refundedStats.count,
        demoCapturedPaise,
        razorpayCapturedPaise,
        hasSimulatedRevenue: demoCapturedPaise > 0,
      },
    })
  } catch (error) {
    return next(error)
  }
}

export async function listAllReviews(req, res, next) {
  try {
    const filter = {}
    if (req.query.movieId) {
      assertValidObjectId(req.query.movieId, 'movieId')
      filter.movieId = req.query.movieId
    }
    if (req.query.rating !== undefined && req.query.rating !== '') {
      const rating = Number(req.query.rating)
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ message: 'Rating filter must be between 1 and 5' })
      }
      filter.rating = rating
    }

    const { page, limit, skip } = parsePagination(req.query)
    const [total, reviews] = await Promise.all([
      Review.countDocuments(filter),
      Review.find(filter)
        .populate('userId', 'name email')
        .populate('movieId', 'title')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ])

    return res.status(200).json({
      reviews,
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

export async function moderateDeleteReview(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'review ID')

    const deleted = await Review.findByIdAndDelete(req.params.id)
    if (!deleted) {
      return res.status(404).json({ message: 'Review not found' })
    }

    return res.status(200).json({ message: 'Review removed by moderator' })
  } catch (error) {
    return next(error)
  }
}
