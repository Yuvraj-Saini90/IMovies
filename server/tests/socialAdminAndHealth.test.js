import test from 'node:test'
import assert from 'node:assert/strict'
import {
  setupTestServer,
  teardownTestServer,
  createTracker,
  createTestUser,
  loginAndGetToken,
} from './testHelper.js'
import Booking from '../models/bookingModel.js'
import Payment from '../models/paymentModel.js'
import Seat from '../models/seatModel.js'

const tracker = createTracker()
let ctx = null
let adminToken = null
let userAToken = null
let userBToken = null
let userAId = null
let userAEmail = null
let movieId = null

test.before(async () => {
  ctx = await setupTestServer()
  const admin = await createTestUser({ role: 'admin', tracker })
  const userA = await createTestUser({ role: 'user', tracker })
  const userB = await createTestUser({ role: 'user', tracker })
  userAId = userA.user._id
  userAEmail = userA.email

  adminToken = await loginAndGetToken(ctx.baseUrl, admin.email, admin.password)
  userAToken = await loginAndGetToken(ctx.baseUrl, userA.email, userA.password)
  userBToken = await loginAndGetToken(ctx.baseUrl, userB.email, userB.password)

  const movieRes = await fetch(`${ctx.baseUrl}/api/movies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: `Social Test Movie ${Date.now()}`,
      description: 'Test movie for favorites, reviews, and admin analytics.',
      genre: ['Drama'],
      language: ['Hindi'],
      duration: 115,
      director: 'Test Director',
      certification: 'U',
      releaseDate: new Date().toISOString(),
      posterUrl: 'https://example.com/social.jpg',
    }),
  })
  movieId = (await movieRes.json()).movie._id
  tracker.movieIds.push(movieId)
})

test.after(async () => {
  await teardownTestServer({ httpServer: ctx?.httpServer, tracker })
})

test('Favorites watchlist add, duplicate prevention, listing, and removal', async () => {
  const addRes = await fetch(`${ctx.baseUrl}/api/favorites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ movieId }),
  })
  assert.equal(addRes.status, 201)
  const fav = (await addRes.json()).favorite
  tracker.favoriteIds.push(fav._id)

  const dupRes = await fetch(`${ctx.baseUrl}/api/favorites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ movieId }),
  })
  assert.equal(dupRes.status, 409)

  const listRes = await fetch(`${ctx.baseUrl}/api/favorites`, {
    headers: { Authorization: `Bearer ${userAToken}` },
  })
  assert.equal(listRes.status, 200)
  assert.equal((await listRes.json()).favorites.length, 1)

  const delRes = await fetch(`${ctx.baseUrl}/api/favorites/${movieId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userAToken}` },
  })
  assert.equal(delRes.status, 200)
})

test('Reviews CRUD, rating bounds, one-per-user-per-movie, computed movie rating, and admin moderation', async () => {
  // Invalid rating rejected
  const badRatingRes = await fetch(`${ctx.baseUrl}/api/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ movieId, rating: 7, comment: 'Too high' }),
  })
  assert.equal(badRatingRes.status, 400)

  const revARes = await fetch(`${ctx.baseUrl}/api/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ movieId, rating: 4, comment: 'Great cinematography' }),
  })
  assert.equal(revARes.status, 201)
  const reviewA = (await revARes.json()).review
  tracker.reviewIds.push(reviewA._id)

  // Duplicate review by same user rejected
  const dupRevRes = await fetch(`${ctx.baseUrl}/api/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ movieId, rating: 5 }),
  })
  assert.equal(dupRevRes.status, 409)

  // User B cannot edit User A's review
  const forbidEdit = await fetch(`${ctx.baseUrl}/api/reviews/${reviewA._id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
    body: JSON.stringify({ rating: 1 }),
  })
  assert.equal(forbidEdit.status, 403)

  // User A edits own review to 5
  const editRes = await fetch(`${ctx.baseUrl}/api/reviews/${reviewA._id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ rating: 5, comment: 'Updated review' }),
  })
  assert.equal(editRes.status, 200)

  // Movie endpoint reflects calculated averageRating = 5
  const movieRes = await fetch(`${ctx.baseUrl}/api/movies/${movieId}`)
  assert.equal(movieRes.status, 200)
  const movieBody = await movieRes.json()
  assert.equal(movieBody.movie.averageRating, 5)
  assert.equal(movieBody.movie.reviewCount, 1)

  // Admin moderates review
  const modRes = await fetch(`${ctx.baseUrl}/api/admin/reviews/${reviewA._id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(modRes.status, 200)
})

test('Admin endpoints enforce RBAC, protect user secrets, and compute revenue accurately', async () => {
  // Normal user rejected on admin routes
  assert.equal(
    (
      await fetch(`${ctx.baseUrl}/api/admin/users`, {
        headers: { Authorization: `Bearer ${userAToken}` },
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fetch(`${ctx.baseUrl}/api/admin/stats`, {
        headers: { Authorization: `Bearer ${userAToken}` },
      })
    ).status,
    403
  )

  const usersRes = await fetch(`${ctx.baseUrl}/api/admin/users`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(usersRes.status, 200)
  const usersData = await usersRes.json()
  assert.ok(usersData.users.length > 0)
  for (const u of usersData.users) {
    assert.equal('passwordHash' in u, false)
  }

  // Create synthetic confirmed + failed + refunded bookings/payments in test DB to verify revenue math
  const theaterRes = await fetch(`${ctx.baseUrl}/api/theaters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: `Stats Theater ${Date.now()}`,
      location: { address: '1 Ave', city: 'Kochi', state: 'KL', pincode: '682001' },
      screens: [
        {
          screenNumber: 1,
          name: 'S1',
          totalSeats: 2,
          seatLayout: [
            { seatNumber: 'A1', category: 'regular' },
            { seatNumber: 'A2', category: 'regular' },
          ],
        },
      ],
    }),
  })
  const theater = (await theaterRes.json()).theater
  tracker.theaterIds.push(theater._id)

  const start = new Date(Date.now() + 72 * 60 * 60 * 1000)
  const showRes = await fetch(`${ctx.baseUrl}/api/shows`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      movieId,
      theaterId: theater._id,
      screenNumber: 1,
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + 7200000).toISOString(),
      ticketPrices: { regular: 20000 },
    }),
  })
  const show = (await showRes.json()).show
  tracker.showIds.push(show._id)

  const showSeats = await Seat.find({ showId: show._id }).lean()

  const b1 = await Booking.create({
    userId: userAId,
    showId: show._id,
    seatIds: [showSeats[0]._id],
    bookingReference: `IMV-STAT1-${Date.now()}`,
    totalAmount: 20000,
    status: 'confirmed',
    paymentStatus: 'paid',
  })
  tracker.bookingIds.push(b1._id)

  const b2 = await Booking.create({
    userId: userAId,
    showId: show._id,
    seatIds: [showSeats[1]._id],
    bookingReference: `IMV-STAT2-${Date.now()}`,
    totalAmount: 20000,
    status: 'cancelled',
    paymentStatus: 'refunded',
  })
  tracker.bookingIds.push(b2._id)

  const pSuccess = await Payment.create({
    bookingId: b1._id,
    gatewayOrderId: `ord_s_${Date.now()}`,
    gatewayPaymentId: `pay_s_${Date.now()}`,
    amount: 20000,
    status: 'success',
  })
  const pFailed = await Payment.create({
    bookingId: b1._id,
    gatewayOrderId: `ord_f_${Date.now()}`,
    amount: 20000,
    status: 'failed',
  })
  const pRefunded = await Payment.create({
    bookingId: b2._id,
    gatewayOrderId: `ord_r_${Date.now()}`,
    gatewayPaymentId: `pay_r_${Date.now()}`,
    amount: 20000,
    status: 'refunded',
  })
  tracker.paymentIds.push(pSuccess._id, pFailed._id, pRefunded._id)

  const statsRes = await fetch(`${ctx.baseUrl}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(statsRes.status, 200)
  const stats = await statsRes.json()
  assert.ok(stats.revenue.confirmedSuccessPaise >= 20000)
  assert.ok(stats.revenue.refundedPaise >= 20000)
  assert.equal(
    stats.revenue.netRevenuePaise,
    stats.revenue.grossCapturedPaise - stats.revenue.refundedPaise
  )

  const bookingsAdminRes = await fetch(
    `${ctx.baseUrl}/api/admin/bookings?status=confirmed&search=${encodeURIComponent(b1.bookingReference)}`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  )
  assert.equal(bookingsAdminRes.status, 200)
  const bookingsAdminBody = await bookingsAdminRes.json()
  assert.ok(bookingsAdminBody.bookings.some((b) => b._id === String(b1._id)))

  const usersSearchRes = await fetch(
    `${ctx.baseUrl}/api/admin/users?search=${encodeURIComponent(userAEmail)}`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  )
  assert.equal(usersSearchRes.status, 200)
  const usersSearchBody = await usersSearchRes.json()
  assert.ok(usersSearchBody.users.some((u) => u.email === userAEmail))

  const reviewsAdminRes = await fetch(`${ctx.baseUrl}/api/admin/reviews?movieId=${movieId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(reviewsAdminRes.status, 200)
  const reviewsAdminBody = await reviewsAdminRes.json()
  assert.ok(Array.isArray(reviewsAdminBody.reviews))
  assert.ok(reviewsAdminBody.pagination)

  const paymentsAdminRes = await fetch(`${ctx.baseUrl}/api/admin/payments?status=success`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(paymentsAdminRes.status, 200)
})
