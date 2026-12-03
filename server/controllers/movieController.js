import Movie from '../models/movieModel.js'
import Show from '../models/showModel.js'
import Theater from '../models/theaterModel.js'
import Review from '../models/reviewModel.js'
import {
  assertValidObjectId,
  escapeRegex,
  isPlainObject,
  parsePagination,
} from '../middleware/validate.js'

const ALLOWED_SORT_FIELDS = {
  releaseDate: 'releaseDate',
  title: 'title',
  createdAt: 'createdAt',
  averageRating: 'averageRating',
}

async function getRatingMapForMovies(movieIds) {
  if (!movieIds.length) return new Map()
  const stats = await Review.aggregate([
    { $match: { movieId: { $in: movieIds } } },
    {
      $group: {
        _id: '$movieId',
        averageRating: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ])
  const map = new Map()
  for (const row of stats) {
    map.set(String(row._id), {
      averageRating: Number(row.averageRating.toFixed(1)),
      reviewCount: row.reviewCount,
    })
  }
  return map
}

function buildMoviePayload(body, isPartial = false) {
  const allowedFields = [
    'title',
    'description',
    'genre',
    'language',
    'duration',
    'cast',
    'director',
    'certification',
    'releaseDate',
    'posterUrl',
    'trailerUrl',
  ]
  const payload = {}
  for (const field of allowedFields) {
    if (field in body) {
      payload[field] = body[field]
    }
  }
  if (!isPartial && Object.keys(payload).length === 0) {
    return null
  }
  return payload
}

export async function getMovies(req, res, next) {
  try {
    const { search, genre, language, location, city, releaseFrom, releaseTo, minRating, sortBy, order } =
      req.query

    const filter = {}

    if (typeof search === 'string' && search.trim()) {
      filter.title = new RegExp(escapeRegex(search.trim()), 'i')
    }

    if (typeof genre === 'string' && genre.trim()) {
      filter.genre = new RegExp(`^${escapeRegex(genre.trim())}$`, 'i')
    }

    if (typeof language === 'string' && language.trim()) {
      filter.language = new RegExp(`^${escapeRegex(language.trim())}$`, 'i')
    }

    if (releaseFrom || releaseTo) {
      filter.releaseDate = {}
      if (releaseFrom) {
        const fromDate = new Date(String(releaseFrom))
        if (Number.isNaN(fromDate.getTime())) {
          return res.status(400).json({ message: 'Invalid releaseFrom date' })
        }
        filter.releaseDate.$gte = fromDate
      }
      if (releaseTo) {
        const toDate = new Date(String(releaseTo))
        if (Number.isNaN(toDate.getTime())) {
          return res.status(400).json({ message: 'Invalid releaseTo date' })
        }
        filter.releaseDate.$lte = toDate
      }
    }

    const locationQuery = typeof location === 'string' && location.trim()
      ? location.trim()
      : typeof city === 'string' && city.trim()
        ? city.trim()
        : null

    if (locationQuery) {
      const locationRegex = new RegExp(escapeRegex(locationQuery), 'i')
      const matchingTheaters = await Theater.find({
        $or: [{ 'location.city': locationRegex }, { 'location.state': locationRegex }],
      }).select('_id')

      const theaterIds = matchingTheaters.map((t) => t._id)
      const matchingShowMovieIds = theaterIds.length
        ? await Show.distinct('movieId', {
            theaterId: { $in: theaterIds },
            status: 'scheduled',
          })
        : []

      filter._id = { $in: matchingShowMovieIds }
    }

    let parsedMinRating = null
    if (minRating !== undefined) {
      parsedMinRating = Number(minRating)
      if (!Number.isFinite(parsedMinRating) || parsedMinRating < 1 || parsedMinRating > 5) {
        return res.status(400).json({ message: 'minRating must be a number between 1 and 5' })
      }
    }

    const sortField = ALLOWED_SORT_FIELDS[sortBy] || 'releaseDate'
    const sortDirection = order === 'asc' ? 1 : -1
    const { page, limit, skip } = parsePagination(req.query)

    if (parsedMinRating !== null || sortField === 'averageRating') {
      const allMatching = await Movie.find(filter).sort({ releaseDate: -1 }).lean()
      const ratingMap = await getRatingMapForMovies(allMatching.map((m) => m._id))

      let enriched = allMatching.map((movie) => {
        const stats = ratingMap.get(String(movie._id)) || { averageRating: null, reviewCount: 0 }
        return { ...movie, ...stats }
      })

      if (parsedMinRating !== null) {
        enriched = enriched.filter(
          (m) => m.averageRating !== null && m.averageRating >= parsedMinRating
        )
      }

      if (sortField === 'averageRating') {
        enriched.sort((a, b) => {
          const ra = a.averageRating ?? -1
          const rb = b.averageRating ?? -1
          return sortDirection === 1 ? ra - rb : rb - ra
        })
      } else {
        enriched.sort((a, b) => {
          const va = a[sortField]
          const vb = b[sortField]
          if (va < vb) return sortDirection === 1 ? -1 : 1
          if (va > vb) return sortDirection === 1 ? 1 : -1
          return 0
        })
      }

      const total = enriched.length
      const paged = enriched.slice(skip, skip + limit)
      return res.status(200).json({
        movies: paged,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit) || 1,
        },
      })
    }

    const [total, rawMovies] = await Promise.all([
      Movie.countDocuments(filter),
      Movie.find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(limit)
        .lean(),
    ])

    const ratingMap = await getRatingMapForMovies(rawMovies.map((m) => m._id))
    const movies = rawMovies.map((movie) => {
      const stats = ratingMap.get(String(movie._id)) || { averageRating: null, reviewCount: 0 }
      return { ...movie, ...stats }
    })

    return res.status(200).json({
      movies,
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

export async function getMovieById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'movie ID')

    const movie = await Movie.findById(req.params.id).lean()
    if (!movie) {
      return res.status(404).json({ message: 'Movie not found' })
    }

    const ratingMap = await getRatingMapForMovies([movie._id])
    const stats = ratingMap.get(String(movie._id)) || { averageRating: null, reviewCount: 0 }

    return res.status(200).json({
      movie: { ...movie, ...stats },
    })
  } catch (error) {
    return next(error)
  }
}

export async function createMovie(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const payload = buildMoviePayload(req.body)
    if (!payload) {
      return res.status(400).json({ message: 'Movie details are required' })
    }

    const movie = await Movie.create(payload)
    return res.status(201).json({
      message: 'Movie created successfully',
      movie,
    })
  } catch (error) {
    return next(error)
  }
}

export async function updateMovie(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'movie ID')

    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const updates = buildMoviePayload(req.body, true)
    if (!updates || Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid movie fields provided for update' })
    }

    const movie = await Movie.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    )

    if (!movie) {
      return res.status(404).json({ message: 'Movie not found' })
    }

    return res.status(200).json({
      message: 'Movie updated successfully',
      movie,
    })
  } catch (error) {
    return next(error)
  }
}

export async function deleteMovie(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'movie ID')

    const movie = await Movie.findById(req.params.id)
    if (!movie) {
      return res.status(404).json({ message: 'Movie not found' })
    }

    const dependentShow = await Show.exists({ movieId: movie._id })
    if (dependentShow) {
      return res.status(409).json({
        message: 'Cannot delete movie because it has scheduled or historical shows',
      })
    }

    await Movie.deleteOne({ _id: movie._id })
    return res.status(200).json({ message: 'Movie deleted successfully' })
  } catch (error) {
    return next(error)
  }
}
