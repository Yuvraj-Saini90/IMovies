import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { connectDB } from '../config/db.js'
import { initSocket, closeSocket } from '../config/socket.js'
import { createApp } from '../server.js'
import User from '../models/userModel.js'
import Movie from '../models/movieModel.js'
import Theater from '../models/theaterModel.js'
import Show from '../models/showModel.js'
import Seat from '../models/seatModel.js'
import Booking from '../models/bookingModel.js'
import Payment from '../models/paymentModel.js'
import Review from '../models/reviewModel.js'
import Favorite from '../models/favoriteModel.js'

dotenv.config()

export const TEST_DB_NAME = 'imovies_test'

export async function setupTestServer() {
  process.env.MONGODB_DB_NAME = TEST_DB_NAME
  if (!process.env.JWT_SECRET?.trim()) {
    throw new Error('JWT_SECRET must be set in server/.env before running tests')
  }

  await connectDB()
  assert.equal(
    mongoose.connection.name,
    TEST_DB_NAME,
    `Refusing to run tests on non-test database: ${mongoose.connection.name}`
  )

  const models = [User, Movie, Theater, Show, Seat, Booking, Payment, Review, Favorite]
  for (const model of models) {
    await model.syncIndexes()
  }

  const app = createApp()
  const httpServer = createServer(app)
  initSocket(httpServer, process.env.CLIENT_URL || 'http://localhost:5173')

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
  const address = httpServer.address()
  const baseUrl = `http://127.0.0.1:${address.port}`

  return {
    baseUrl,
    port: address.port,
    httpServer,
  }
}

export async function teardownTestServer({ httpServer, tracker }) {
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === TEST_DB_NAME && tracker) {
    if (tracker.paymentIds.length) {
      await Payment.deleteMany({ _id: { $in: tracker.paymentIds } })
    }
    if (tracker.bookingIds.length) {
      await Payment.deleteMany({ bookingId: { $in: tracker.bookingIds } })
      await Booking.deleteMany({ _id: { $in: tracker.bookingIds } })
    }
    if (tracker.showIds.length) {
      await Seat.deleteMany({ showId: { $in: tracker.showIds } })
      await Show.deleteMany({ _id: { $in: tracker.showIds } })
    }
    if (tracker.reviewIds.length) {
      await Review.deleteMany({ _id: { $in: tracker.reviewIds } })
    }
    if (tracker.favoriteIds.length) {
      await Favorite.deleteMany({ _id: { $in: tracker.favoriteIds } })
    }
    if (tracker.movieIds.length) {
      await Review.deleteMany({ movieId: { $in: tracker.movieIds } })
      await Favorite.deleteMany({ movieId: { $in: tracker.movieIds } })
      await Movie.deleteMany({ _id: { $in: tracker.movieIds } })
    }
    if (tracker.theaterIds.length) {
      await Theater.deleteMany({ _id: { $in: tracker.theaterIds } })
    }
    if (tracker.userIds.length) {
      await User.deleteMany({ _id: { $in: tracker.userIds } })
    }
  }

  await closeSocket()
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve))
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect()
  }
}

export function createTracker() {
  return {
    userIds: [],
    movieIds: [],
    theaterIds: [],
    showIds: [],
    bookingIds: [],
    paymentIds: [],
    reviewIds: [],
    favoriteIds: [],
  }
}

export async function createTestUser({ role = 'user', suffix = Date.now(), tracker }) {
  const email = `test.${role}.${suffix}.${Math.random().toString(36).slice(2, 7)}@example.com`
  const password = `TestPass!${suffix}`
  const passwordHash = await bcrypt.hash(password, 10)
  const user = await User.create({
    name: `Test ${role}`,
    email,
    phone: '9876543210',
    passwordHash,
    role,
  })
  if (tracker) tracker.userIds.push(user._id)
  return { user, email, password }
}

export async function loginAndGetToken(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const data = await res.json()
  assert.equal(res.status, 200, `Login failed: ${JSON.stringify(data)}`)
  return data.token
}
