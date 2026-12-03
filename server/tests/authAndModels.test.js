import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import {
  setupTestServer,
  teardownTestServer,
  createTracker,
  loginAndGetToken,
} from './testHelper.js'
import User from '../models/userModel.js'
import Movie from '../models/movieModel.js'
import Theater from '../models/theaterModel.js'
import Show from '../models/showModel.js'
import Seat from '../models/seatModel.js'
import Booking from '../models/bookingModel.js'
import Payment from '../models/paymentModel.js'
import Review from '../models/reviewModel.js'
import Favorite from '../models/favoriteModel.js'

const tracker = createTracker()
let ctx = null

test.before(async () => {
  ctx = await setupTestServer()
})

test.after(async () => {
  await teardownTestServer({ httpServer: ctx?.httpServer, tracker })
})

test('Existing health, welcome, 404, malformed JSON, and CORS endpoints', async () => {
  const welcomeRes = await fetch(`${ctx.baseUrl}/`)
  assert.equal(welcomeRes.status, 200)
  assert.deepEqual(await welcomeRes.json(), { message: 'Welcome to the IMovies API' })

  const healthRes = await fetch(`${ctx.baseUrl}/api/health`, {
    headers: { Origin: 'http://localhost:5173' },
  })
  assert.equal(healthRes.status, 200)
  assert.equal(healthRes.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.deepEqual(await healthRes.json(), {
    status: 'ok',
    message: 'IMovies server is running',
  })

  const notFoundRes = await fetch(`${ctx.baseUrl}/api/does-not-exist`)
  assert.equal(notFoundRes.status, 404)

  const malformedRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad-json',
  })
  assert.equal(malformedRes.status, 400)
})

test('Database models validate schemas, integer paise, ratings, and unique indexes', async () => {
  await assert.rejects(() => Movie.create({ title: 'Incomplete' }))

  await assert.rejects(() =>
    Theater.create({
      name: 'Invalid Theater',
      location: { address: '1 Rd', city: 'Hyd', state: 'TS', pincode: '500001' },
      screens: [
        {
          screenNumber: 1,
          name: 'S1',
          totalSeats: 2,
          seatLayout: [
            { seatNumber: 'A1', category: 'regular' },
            { seatNumber: 'A1', category: 'regular' },
          ],
        },
      ],
    })
  )

  await assert.rejects(() =>
    Seat.create({
      showId: new mongoose.Types.ObjectId(),
      seatNumber: 'A1',
      category: 'regular',
      price: 150.5,
    })
  )

  await assert.rejects(() =>
    Show.create({
      movieId: new mongoose.Types.ObjectId(),
      theaterId: new mongoose.Types.ObjectId(),
      screenNumber: 1,
      startTime: new Date(Date.now() + 3600000),
      endTime: new Date(Date.now() + 1000),
      ticketPrices: { regular: 15000 },
    })
  )

  await assert.rejects(() =>
    Review.create({
      userId: new mongoose.Types.ObjectId(),
      movieId: new mongoose.Types.ObjectId(),
      rating: 6,
    })
  )

  const uid = new mongoose.Types.ObjectId()
  const mid = new mongoose.Types.ObjectId()
  const sid = new mongoose.Types.ObjectId()
  const bid = new mongoose.Types.ObjectId()

  const seat = await Seat.create({ showId: sid, seatNumber: 'B1', category: 'regular', price: 15000 })
  try {
    await assert.rejects(
      () => Seat.create({ showId: sid, seatNumber: 'B1', category: 'regular', price: 15000 }),
      { code: 11000 }
    )
  } finally {
    await Seat.deleteOne({ _id: seat._id })
  }

  const fav = await Favorite.create({ userId: uid, movieId: mid })
  tracker.favoriteIds.push(fav._id)
  await assert.rejects(() => Favorite.create({ userId: uid, movieId: mid }), { code: 11000 })

  const rev = await Review.create({ userId: uid, movieId: mid, rating: 4, comment: 'Good' })
  tracker.reviewIds.push(rev._id)
  await assert.rejects(() => Review.create({ userId: uid, movieId: mid, rating: 5 }), { code: 11000 })

  const p1 = await Payment.create({
    bookingId: bid,
    gatewayOrderId: `ord_idx_${Date.now()}`,
    amount: 15000,
    status: 'success',
  })
  tracker.paymentIds.push(p1._id)
  await assert.rejects(
    () =>
      Payment.create({
        bookingId: bid,
        gatewayOrderId: `ord_idx2_${Date.now()}`,
        amount: 15000,
        status: 'refund_pending',
      }),
    { code: 11000 }
  )

  await assert.rejects(() =>
    Booking.create({
      userId: uid,
      showId: sid,
      seatIds: [seat._id, seat._id],
      bookingReference: `IMV-DUP-${Date.now()}`,
      totalAmount: 15000,
    })
  )
})

test('Auth registration, login, profile updates, JWT verification, and rate limiting', async () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  const email = `auth.${unique}@example.com`
  const secondEmail = `auth2.${unique}@example.com`
  const password = `Pass!${unique}`

  // Registration forces role=user and excludes sensitive fields
  const regRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Auth Tester',
      email,
      phone: '9876543210',
      password,
      role: 'admin',
    }),
  })
  assert.equal(regRes.status, 201)
  const regData = await regRes.json()
  assert.equal(regData.user.role, 'user')
  assert.equal('password' in regData.user, false)
  assert.equal('passwordHash' in regData.user, false)
  tracker.userIds.push(regData.user._id)

  const dbUser = await User.findById(regData.user._id).select('+passwordHash')
  assert.ok(await bcrypt.compare(password, dbUser.passwordHash))

  // Duplicate email
  const dupRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Dup', email, phone: '9876543210', password }),
  })
  assert.equal(dupRes.status, 409)

  // Invalid credentials
  const wrongPwRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'WrongPassword!' }),
  })
  assert.equal(wrongPwRes.status, 401)

  const token = await loginAndGetToken(ctx.baseUrl, email, password)

  // Protected /me & /users/profile
  const meRes = await fetch(`${ctx.baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  assert.equal(meRes.status, 200)

  const profRes = await fetch(`${ctx.baseUrl}/api/users/profile`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  assert.equal(profRes.status, 200)
  assert.equal((await profRes.json()).user.email, email.toLowerCase())

  // Reject privileged fields in profile update
  const privRes = await fetch(`${ctx.baseUrl}/api/users/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Hacker', role: 'admin' }),
  })
  assert.equal(privRes.status, 400)

  // Valid profile update
  const updateProfRes = await fetch(`${ctx.baseUrl}/api/users/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Updated Tester', email: secondEmail }),
  })
  assert.equal(updateProfRes.status, 200)
  assert.equal((await updateProfRes.json()).user.email, secondEmail.toLowerCase())

  // Missing, invalid, and expired JWT
  assert.equal((await fetch(`${ctx.baseUrl}/api/users/profile`)).status, 401)
  assert.equal(
    (
      await fetch(`${ctx.baseUrl}/api/users/profile`, {
        headers: { Authorization: 'Bearer bad.token.here' },
      })
    ).status,
    401
  )
  const expiredToken = jwt.sign(
    { sub: String(regData.user._id), role: 'user' },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: -5 }
  )
  assert.equal(
    (
      await fetch(`${ctx.baseUrl}/api/users/profile`, {
        headers: { Authorization: `Bearer ${expiredToken}` },
      })
    ).status,
    401
  )

  // Rate limiting on auth endpoints (max 25 per window)
  let hit429 = false
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: secondEmail, password: 'WrongPassword!' }),
    })
    if (res.status === 429) {
      hit429 = true
      break
    }
  }
  assert.equal(hit429, true)
})
