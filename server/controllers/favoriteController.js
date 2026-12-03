import Favorite from '../models/favoriteModel.js'
import Movie from '../models/movieModel.js'
import { assertValidObjectId, isPlainObject } from '../middleware/validate.js'

export async function getFavorites(req, res, next) {
  try {
    const favorites = await Favorite.find({ userId: req.user._id })
      .populate('movieId', 'title genre language duration certification releaseDate posterUrl')
      .sort({ createdAt: -1 })
      .lean()

    return res.status(200).json({ favorites })
  } catch (error) {
    return next(error)
  }
}

export async function addFavorite(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { movieId } = req.body
    assertValidObjectId(movieId, 'movieId')

    const movieExists = await Movie.exists({ _id: movieId })
    if (!movieExists) {
      return res.status(404).json({ message: 'Movie not found' })
    }

    const existing = await Favorite.findOne({ userId: req.user._id, movieId }).lean()
    if (existing) {
      return res.status(409).json({ message: 'Movie is already in your watchlist' })
    }

    const created = await Favorite.create({ userId: req.user._id, movieId })
    const favorite = await Favorite.findById(created._id)
      .populate('movieId', 'title genre language duration certification releaseDate posterUrl')
      .lean()

    return res.status(201).json({
      message: 'Movie added to watchlist',
      favorite,
    })
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Movie is already in your watchlist' })
    }
    return next(error)
  }
}

export async function removeFavorite(req, res, next) {
  try {
    assertValidObjectId(req.params.movieId, 'movieId')

    const deleted = await Favorite.findOneAndDelete({
      userId: req.user._id,
      movieId: req.params.movieId,
    })

    if (!deleted) {
      return res.status(404).json({ message: 'Movie was not found in your watchlist' })
    }

    return res.status(200).json({ message: 'Movie removed from watchlist' })
  } catch (error) {
    return next(error)
  }
}
