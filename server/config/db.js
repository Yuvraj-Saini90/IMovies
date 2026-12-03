import mongoose from 'mongoose'
import User from '../models/userModel.js'
import Movie from '../models/movieModel.js'
import Theater from '../models/theaterModel.js'
import Show from '../models/showModel.js'
import Seat from '../models/seatModel.js'
import Booking from '../models/bookingModel.js'
import Payment from '../models/paymentModel.js'
import Review from '../models/reviewModel.js'
import Favorite from '../models/favoriteModel.js'

const ALL_MODELS = [User, Movie, Theater, Show, Seat, Booking, Payment, Review, Favorite]
let listenersRegistered = false

function sanitizeErrorMessage(error) {
  return (error?.message || 'Unknown database error').replace(
    /mongodb(\+srv)?:\/\/\S+/gi,
    '[REDACTED_URI]'
  )
}

function resolveDbName(mongoUri) {
  if (process.env.MONGODB_DB_NAME?.trim()) {
    return process.env.MONGODB_DB_NAME.trim()
  }

  try {
    const parsed = new URL(mongoUri)
    const pathDbName = parsed.pathname.replace(/^\/+/, '')
    return pathDbName || 'imovies'
  } catch {
    return 'imovies'
  }
}

function registerConnectionListeners() {
  if (listenersRegistered) return
  listenersRegistered = true

  mongoose.connection.on('error', (error) => {
    console.error(`MongoDB connection error: ${sanitizeErrorMessage(error)}`)
  })

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected')
  })

  mongoose.connection.on('reconnected', () => {
    console.log(`MongoDB reconnected: ${mongoose.connection.host} (db: ${mongoose.connection.name})`)
  })
}

export async function ensureDatabaseIndexes() {
  // Non-destructive index creation ensures required unique/compound indexes exist before requests arrive
  await Promise.all(ALL_MODELS.map((model) => model.createIndexes()))
}

export async function connectDB() {
  const mongoUri = process.env.MONGODB_URI

  if (!mongoUri || !mongoUri.trim()) {
    console.error('MongoDB connection failed: MONGODB_URI environment variable is missing')
    process.exit(1)
  }

  const dbName = resolveDbName(mongoUri)
  registerConnectionListeners()

  try {
    const connection = await mongoose.connect(mongoUri, {
      dbName,
      serverSelectionTimeoutMS: 10000,
    })
    console.log(`MongoDB connected: ${connection.connection.host} (db: ${connection.connection.name})`)
  } catch (error) {
    console.error(`MongoDB connection failed: ${sanitizeErrorMessage(error)}`)
    process.exit(1)
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect()
  }
}
