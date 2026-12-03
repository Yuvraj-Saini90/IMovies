import mongoose from 'mongoose'

function isValidHttpUrl(value) {
  if (!value) return true
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function hasNonEmptyStrings(values) {
  return (
    Array.isArray(values) &&
    values.length > 0 &&
    values.every((item) => typeof item === 'string' && item.trim().length > 0)
  )
}

const movieSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Movie title is required'],
      trim: true,
      minlength: [1, 'Movie title is required'],
      maxlength: [200, 'Movie title must not exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Movie description is required'],
      trim: true,
      maxlength: [2000, 'Description must not exceed 2000 characters'],
    },
    genre: {
      type: [String],
      required: [true, 'At least one genre is required'],
      validate: {
        validator: hasNonEmptyStrings,
        message: 'Genre must contain at least one non-empty string',
      },
    },
    language: {
      type: [String],
      required: [true, 'At least one language is required'],
      validate: {
        validator: hasNonEmptyStrings,
        message: 'Language must contain at least one non-empty string',
      },
    },
    duration: {
      type: Number,
      required: [true, 'Duration in minutes is required'],
      min: [1, 'Duration must be at least 1 minute'],
      validate: {
        validator: Number.isInteger,
        message: 'Duration must be a whole number of minutes',
      },
    },
    cast: {
      type: [String],
      default: [],
    },
    director: {
      type: String,
      required: [true, 'Director is required'],
      trim: true,
      maxlength: [120, 'Director name must not exceed 120 characters'],
    },
    certification: {
      type: String,
      required: [true, 'Certification is required'],
      trim: true,
      uppercase: true,
      maxlength: [20, 'Certification must not exceed 20 characters'],
    },
    releaseDate: {
      type: Date,
      required: [true, 'Release date is required'],
    },
    posterUrl: {
      type: String,
      required: [true, 'Poster URL is required'],
      trim: true,
      validate: {
        validator: (value) => Boolean(value) && isValidHttpUrl(value),
        message: 'Poster URL must be a valid HTTP or HTTPS URL',
      },
    },
    trailerUrl: {
      type: String,
      trim: true,
      default: null,
      validate: {
        validator: (value) => value === null || isValidHttpUrl(value),
        message: 'Trailer URL must be a valid HTTP or HTTPS URL',
      },
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
)

movieSchema.index({ title: 1 })
movieSchema.index({ genre: 1 })
movieSchema.index({ language: 1 })
movieSchema.index({ releaseDate: 1 })

const Movie = mongoose.model('Movie', movieSchema)

export default Movie
