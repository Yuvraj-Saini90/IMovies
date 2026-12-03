import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import {
  setupTestServer,
  teardownTestServer,
  createTracker,
  createTestUser,
  loginAndGetToken,
} from './testHelper.js'
import { setPaymentGateway } from '../config/razorpay.js'
import Seat from '../models/seatModel.js'
import Booking from '../models/bookingModel.js'
import Payment from '../models/paymentModel.js'

const tracker = createTracker()
let ctx = null
let adminToken = null
let userAToken = null
let userBToken = null
let showId = null
let seats = []

const MOCK_KEY_SECRET = 'mock_test_secret_key_for_unit_suite'
const MOCK_WEBHOOK_SECRET = 'mock_webhook_secret_for_unit_suite'
let orderSeq = 1
const mockCapturedPayments = new Map()

function signRazorpay(orderId, paymentId) {
  return crypto
    .createHmac('sha256', MOCK_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
}

function connectSocketAndJoinShow(port, targetShowId) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`)
    const receivedEvents = []
    let joined = false

    const timer = setTimeout(() => {
      ws.close()
      reject(new Error('Socket.io connection/join timed out'))
    }, 8000)

    ws.onmessage = (event) => {
      const msg = String(event.data)
      if (msg.startsWith('0')) {
        // Connect to default Socket.io namespace
        ws.send('40')
        return
      }
      if (msg === '2') {
        ws.send('3')
        return
      }
      if (msg.startsWith('40')) {
        ws.send(`42${JSON.stringify(['joinShow', targetShowId])}`)
        return
      }
      if (msg.startsWith('42')) {
        const parsed = JSON.parse(msg.slice(2))
        receivedEvents.push(parsed)
        if (!joined && (parsed[0] === 'joinedShow' || parsed[0] === 'seatError')) {
          joined = true
          clearTimeout(timer)
          resolve({ ws, receivedEvents })
        }
      }
    }

    ws.onerror = (err) => {
      clearTimeout(timer)
      reject(err)
    }
  })
}

test.before(async () => {
  process.env.RAZORPAY_KEY_ID = 'rzp_test_mock_key'
  process.env.RAZORPAY_KEY_SECRET = MOCK_KEY_SECRET
  process.env.RAZORPAY_WEBHOOK_SECRET = MOCK_WEBHOOK_SECRET

  setPaymentGateway({
    orders: {
      create: async ({ amount, currency }) => ({
        id: `order_mock_${Date.now()}_${orderSeq++}`,
        amount,
        currency,
      }),
    },
    payments: {
      fetch: async (paymentId) => {
        const entry = mockCapturedPayments.get(paymentId)
        if (!entry) throw new Error('Mock payment not found')
        return entry
      },
      refund: async (paymentId, { amount }) => ({
        id: `rfnd_mock_${Date.now()}`,
        payment_id: paymentId,
        amount,
        status: 'processed',
      }),
    },
  })

  ctx = await setupTestServer()
  const admin = await createTestUser({ role: 'admin', tracker })
  const userA = await createTestUser({ role: 'user', tracker })
  const userB = await createTestUser({ role: 'user', tracker })

  adminToken = await loginAndGetToken(ctx.baseUrl, admin.email, admin.password)
  userAToken = await loginAndGetToken(ctx.baseUrl, userA.email, userA.password)
  userBToken = await loginAndGetToken(ctx.baseUrl, userB.email, userB.password)

  const unique = Date.now()
  const movieRes = await fetch(`${ctx.baseUrl}/api/movies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: `Seat Race Movie ${unique}`,
      description: 'Test movie for concurrency and payments.',
      genre: ['Action'],
      language: ['English'],
      duration: 120,
      director: 'Test Director',
      certification: 'UA',
      releaseDate: new Date().toISOString(),
      posterUrl: 'https://example.com/seat-race.jpg',
    }),
  })
  const movie = (await movieRes.json()).movie
  tracker.movieIds.push(movie._id)

  const theaterRes = await fetch(`${ctx.baseUrl}/api/theaters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: `Socket Theater ${unique}`,
      location: { address: '5 Park Ave', city: 'Chennai', state: 'TN', pincode: '600001' },
      screens: [
        {
          screenNumber: 1,
          name: 'Audi 1',
          totalSeats: 5,
          seatLayout: [
            { seatNumber: 'A1', category: 'regular' },
            { seatNumber: 'A2', category: 'regular' },
            { seatNumber: 'A3', category: 'regular' },
            { seatNumber: 'B1', category: 'premium' },
            { seatNumber: 'B2', category: 'premium' },
          ],
        },
      ],
    }),
  })
  const theater = (await theaterRes.json()).theater
  tracker.theaterIds.push(theater._id)

  const start = new Date(Date.now() + 48 * 60 * 60 * 1000)
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000)

  const showRes = await fetch(`${ctx.baseUrl}/api/shows`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      movieId: movie._id,
      theaterId: theater._id,
      screenNumber: 1,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      ticketPrices: { regular: 15000, premium: 25000 },
    }),
  })
  const show = (await showRes.json()).show
  showId = show._id
  tracker.showIds.push(showId)

  const seatsRes = await fetch(`${ctx.baseUrl}/api/shows/${showId}/seats`)
  seats = (await seatsRes.json()).seats
})

test.after(async () => {
  setPaymentGateway(null)
  await teardownTestServer({ httpServer: ctx?.httpServer, tracker })
})

test('Socket.io rejects invalid show rooms and broadcasts seat updates on lock and release', async () => {
  const invalidRoom = await connectSocketAndJoinShow(ctx.port, 'not-an-object-id')
  assert.equal(invalidRoom.receivedEvents[0][0], 'seatError')
  invalidRoom.ws.close()

  const validRoom = await connectSocketAndJoinShow(ctx.port, showId)
  assert.equal(validRoom.receivedEvents[0][0], 'joinedShow')

  const lockRes = await fetch(`${ctx.baseUrl}/api/seats/lock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ showId, seatIds: [seats[0]._id] }),
  })
  assert.equal(lockRes.status, 200)

  // Wait briefly for broadcast event
  await new Promise((r) => setTimeout(r, 300))
  const seatUpdateEvent = validRoom.receivedEvents.find((evt) => evt[0] === 'seatsUpdated')
  assert.ok(seatUpdateEvent, 'Expected seatsUpdated broadcast event')
  const updatedA1 = seatUpdateEvent[1].seats.find((s) => s._id === seats[0]._id)
  assert.equal(updatedA1.status, 'locked')
  assert.equal('lockedBy' in updatedA1, false)
  assert.equal('bookingId' in updatedA1, false)

  // User B cannot release User A's seat lock
  const unauthRelease = await fetch(`${ctx.baseUrl}/api/seats/release`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
    body: JSON.stringify({ showId, seatIds: [seats[0]._id] }),
  })
  assert.equal(unauthRelease.status, 403)

  // User A releases own seat lock
  const releaseRes = await fetch(`${ctx.baseUrl}/api/seats/release`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ showId, seatIds: [seats[0]._id] }),
  })
  assert.equal(releaseRes.status, 200)

  validRoom.ws.close()
})

test('Concurrent seat locks prevent double allocation and multi-seat transaction rolls back atomically', async () => {
  // User A and User B race for A1
  const [resA, resB] = await Promise.all([
    fetch(`${ctx.baseUrl}/api/seats/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
      body: JSON.stringify({ showId, seatIds: [seats[0]._id] }),
    }),
    fetch(`${ctx.baseUrl}/api/seats/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
      body: JSON.stringify({ showId, seatIds: [seats[0]._id] }),
    }),
  ])

  assert.deepEqual([resA.status, resB.status].sort(), [200, 409])
  const winnerToken = resA.status === 200 ? userAToken : userBToken
  const loserToken = resA.status === 200 ? userBToken : userAToken

  // Loser tries to lock [A2, A1] together: must fail 409 and NOT leave A2 locked!
  const partialAttempt = await fetch(`${ctx.baseUrl}/api/seats/lock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loserToken}` },
    body: JSON.stringify({ showId, seatIds: [seats[1]._id, seats[0]._id] }),
  })
  assert.equal(partialAttempt.status, 409)

  const seatA2 = await Seat.findById(seats[1]._id).lean()
  assert.equal(seatA2.status, 'available')

  // Winner releases A1 cleanly
  const relRes = await fetch(`${ctx.baseUrl}/api/seats/release`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${winnerToken}` },
    body: JSON.stringify({ showId, seatIds: [seats[0]._id] }),
  })
  assert.equal(relRes.status, 200)
})

test('Booking lifecycle, backend price calculation, mock Razorpay verification, idempotency, cancellation, and refund transition', async () => {
  // Create pending booking for A1 (15000) + B1 (25000) = 40000 paise
  const bookPayload = { showId, seatIds: [seats[0]._id, seats[3]._id], totalAmount: 100 }
  const bookRes = await fetch(`${ctx.baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify(bookPayload),
  })
  assert.equal(bookRes.status, 201)
  const booking = (await bookRes.json()).booking
  tracker.bookingIds.push(booking._id)
  assert.equal(booking.totalAmount, 40000)
  assert.equal(booking.status, 'pending')

  // Repeated booking request returns existing pending booking idempotently
  const repeatBookRes = await fetch(`${ctx.baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify(bookPayload),
  })
  assert.equal(repeatBookRes.status, 200)
  assert.equal((await repeatBookRes.json()).booking._id, booking._id)

  // User B cannot view or cancel User A's booking
  assert.equal(
    (
      await fetch(`${ctx.baseUrl}/api/bookings/${booking._id}`, {
        headers: { Authorization: `Bearer ${userBToken}` },
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fetch(`${ctx.baseUrl}/api/bookings/${booking._id}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userBToken}` },
      })
    ).status,
    403
  )

  // Create mock Razorpay order
  const orderRes = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ bookingId: booking._id }),
  })
  assert.equal(orderRes.status, 201)
  const orderData = await orderRes.json()
  assert.equal(orderData.amount, 40000)
  tracker.paymentIds.push(orderData.payment._id)

  // Record a failure and retry with a fresh order
  const failRes = await fetch(`${ctx.baseUrl}/api/payments/failure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ razorpay_order_id: orderData.orderId, reason: 'User dismissed modal' }),
  })
  assert.equal(failRes.status, 200)
  assert.equal((await failRes.json()).payment.status, 'failed')

  const retryOrderRes = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ bookingId: booking._id }),
  })
  assert.equal(retryOrderRes.status, 201)
  const retryOrder = await retryOrderRes.json()
  tracker.paymentIds.push(retryOrder.payment._id)

  // Invalid signature rejected (400)
  const badSigRes = await fetch(`${ctx.baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({
      razorpay_order_id: retryOrder.orderId,
      razorpay_payment_id: 'pay_mock_bad_sig',
      razorpay_signature: 'invalid_signature',
    }),
  })
  assert.equal(badSigRes.status, 400)

  // Create fresh order for valid verification after previous failed
  const order3Res = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ bookingId: booking._id }),
  })
  assert.equal(order3Res.status, 201)
  const order3 = await order3Res.json()
  tracker.paymentIds.push(order3.payment._id)

  // Amount mismatch rejected
  const mismatchPayId = `pay_mock_mismatch_${Date.now()}`
  mockCapturedPayments.set(mismatchPayId, {
    id: mismatchPayId,
    order_id: order3.orderId,
    amount: 100,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
  })
  const mismatchRes = await fetch(`${ctx.baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({
      razorpay_order_id: order3.orderId,
      razorpay_payment_id: mismatchPayId,
      razorpay_signature: signRazorpay(order3.orderId, mismatchPayId),
    }),
  })
  assert.equal(mismatchRes.status, 400)

  // Create valid order #4 and verify cleanly
  const order4Res = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ bookingId: booking._id }),
  })
  assert.equal(order4Res.status, 201)
  const order4 = await order4Res.json()
  tracker.paymentIds.push(order4.payment._id)

  const validPayId = `pay_mock_ok_${Date.now()}`
  mockCapturedPayments.set(validPayId, {
    id: validPayId,
    order_id: order4.orderId,
    amount: 40000,
    currency: 'INR',
    status: 'captured',
    method: 'card',
  })

  const verifyRes = await fetch(`${ctx.baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({
      razorpay_order_id: order4.orderId,
      razorpay_payment_id: validPayId,
      razorpay_signature: signRazorpay(order4.orderId, validPayId),
    }),
  })
  assert.equal(verifyRes.status, 200)
  const verifiedData = await verifyRes.json()
  assert.equal(verifiedData.booking.status, 'confirmed')
  assert.equal(verifiedData.booking.paymentStatus, 'paid')
  assert.equal(verifiedData.payment.status, 'success')

  // Duplicate verification is idempotent
  const dupVerifyRes = await fetch(`${ctx.baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({
      razorpay_order_id: order4.orderId,
      razorpay_payment_id: validPayId,
      razorpay_signature: signRazorpay(order4.orderId, validPayId),
    }),
  })
  assert.equal(dupVerifyRes.status, 200)

  // Cancel confirmed booking -> seats released and payment becomes refund_pending
  const cancelRes = await fetch(`${ctx.baseUrl}/api/bookings/${booking._id}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userAToken}` },
  })
  assert.equal(cancelRes.status, 200)
  assert.equal((await cancelRes.json()).booking.status, 'cancelled')

  const releasedA1 = await Seat.findById(seats[0]._id).lean()
  assert.equal(releasedA1.status, 'available')

  const refundPendingPay = await Payment.findById(order4.payment._id).lean()
  assert.equal(refundPendingPay.status, 'refund_pending')

  // Admin confirms gateway refund -> Payment becomes refunded and Booking.paymentStatus becomes refunded
  const refundRes = await fetch(`${ctx.baseUrl}/api/payments/${order4.payment._id}/refund`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(refundRes.status, 200)
  const refundedData = await refundRes.json()
  assert.equal(refundedData.payment.status, 'refunded')
  assert.equal(refundedData.booking.paymentStatus, 'refunded')
})

test('Expired lock release and delayed payment reconciliation never overwrite reallocated seats', async () => {
  // User A books A3, then lock expires and User B claims A3
  const bookARes = await fetch(`${ctx.baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ showId, seatIds: [seats[2]._id] }),
  })
  assert.equal(bookARes.status, 201)
  const bookingA = (await bookARes.json()).booking
  tracker.bookingIds.push(bookingA._id)

  const orderARes = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({ bookingId: bookingA._id }),
  })
  assert.equal(orderARes.status, 201)
  const orderA = await orderARes.json()
  tracker.paymentIds.push(orderA.payment._id)

  // Simulate lock expiration in DB without deleting the persistent seat document
  await Seat.updateOne(
    { _id: seats[2]._id },
    { $set: { lockExpiresAt: new Date(Date.now() - 60 * 1000) } }
  )

  // User B books A3 now that User A's lock expired
  const bookBRes = await fetch(`${ctx.baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userBToken}` },
    body: JSON.stringify({ showId, seatIds: [seats[2]._id] }),
  })
  assert.equal(bookBRes.status, 201)
  const bookingB = (await bookBRes.json()).booking
  tracker.bookingIds.push(bookingB._id)

  // Delayed payment callback arrives for User A's expired order
  const delayedPayId = `pay_mock_delayed_${Date.now()}`
  mockCapturedPayments.set(delayedPayId, {
    id: delayedPayId,
    order_id: orderA.orderId,
    amount: bookingA.totalAmount,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
  })

  const delayedVerifyRes = await fetch(`${ctx.baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
    body: JSON.stringify({
      razorpay_order_id: orderA.orderId,
      razorpay_payment_id: delayedPayId,
      razorpay_signature: signRazorpay(orderA.orderId, delayedPayId),
    }),
  })
  assert.equal(delayedVerifyRes.status, 409)
  const delayedBody = await delayedVerifyRes.json()
  assert.equal(delayedBody.payment.status, 'refund_pending')
  assert.equal(delayedBody.booking.status, 'expired')

  // Verify User B's seat lock was NOT overwritten
  const seatA3 = await Seat.findById(seats[2]._id).lean()
  assert.equal(String(seatA3.bookingId), String(bookingB._id))
  assert.equal(seatA3.status, 'locked')

  // Verify webhook signature rejection & refund.processed event
  const webhookPayload = JSON.stringify({
    event: 'refund.processed',
    payload: {
      refund: {
        entity: {
          id: `rfnd_wh_${Date.now()}`,
          payment_id: delayedPayId,
        },
      },
    },
  })
  const invalidWhRes = await fetch(`${ctx.baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'wrong_sig' },
    body: webhookPayload,
  })
  assert.equal(invalidWhRes.status, 400)

  const validWhSig = crypto
    .createHmac('sha256', MOCK_WEBHOOK_SECRET)
    .update(webhookPayload)
    .digest('hex')
  const validWhRes = await fetch(`${ctx.baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': validWhSig },
    body: webhookPayload,
  })
  assert.equal(validWhRes.status, 200)

  const refundedAfterWh = await Payment.findById(orderA.payment._id).lean()
  assert.equal(refundedAfterWh.status, 'refunded')
})
