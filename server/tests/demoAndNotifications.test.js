import test from 'node:test'
import assert from 'node:assert/strict'
import {
  setupTestServer,
  teardownTestServer,
  createTracker,
  createTestUser,
  loginAndGetToken,
} from './testHelper.js'
import { setPaymentGateway } from '../config/razorpay.js'
import { setEmailTransport } from '../services/emailService.js'

const tracker = createTracker()
let ctx = null
let userToken = null
let adminToken = null
let showId = null
let seatIds = []

const savedEnv = {
  PAYMENT_MODE: process.env.PAYMENT_MODE,
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
}

test.before(async () => {
  ctx = await setupTestServer()
  setPaymentGateway(null)
  setEmailTransport(null)

  const customer = await createTestUser({ role: 'user', prefix: 'demo_cust' })
  const admin = await createTestUser({ role: 'admin', prefix: 'demo_admin' })
  tracker.userIds.push(customer.user._id, admin.user._id)

  userToken = await loginAndGetToken(ctx.baseUrl, customer.email, customer.password)
  adminToken = await loginAndGetToken(ctx.baseUrl, admin.email, admin.password)

  const mRes = await fetch(`${ctx.baseUrl}/api/movies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: `Demo Payment Test Movie ${Date.now()}`,
      description: 'Test movie for demo payment and email notification checks.',
      genre: ['Drama'],
      language: ['English'],
      duration: 115,
      cast: ['Test Cast'],
      director: 'Test Director',
      certification: 'UA',
      releaseDate: new Date().toISOString(),
      posterUrl: 'https://example.com/posters/demo-test.jpg',
    }),
  })
  assert.equal(mRes.status, 201)
  const movie = (await mRes.json()).movie
  tracker.movieIds.push(movie._id)

  const tRes = await fetch(`${ctx.baseUrl}/api/theaters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: `Demo Theater ${Date.now()}`,
      location: { address: '10 Demo St', city: 'Pune', state: 'MH', pincode: '411001' },
      screens: [
        {
          screenNumber: 1,
          name: 'Screen 1',
          totalSeats: 3,
          seatLayout: [
            { seatNumber: 'A1', category: 'regular' },
            { seatNumber: 'A2', category: 'regular' },
            { seatNumber: 'A3', category: 'premium' },
          ],
        },
      ],
    }),
  })
  assert.equal(tRes.status, 201)
  const theater = (await tRes.json()).theater
  tracker.theaterIds.push(theater._id)

  const start = new Date(Date.now() + 48 * 60 * 60 * 1000)
  const sRes = await fetch(`${ctx.baseUrl}/api/shows`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      movieId: movie._id,
      theaterId: theater._id,
      screenNumber: 1,
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + 7200000).toISOString(),
      ticketPrices: { regular: 15000, premium: 25000 },
    }),
  })
  assert.equal(sRes.status, 201)
  const show = (await sRes.json()).show
  tracker.showIds.push(show._id)
  showId = show._id

  const seatRes = await fetch(`${ctx.baseUrl}/api/shows/${showId}/seats`)
  assert.equal(seatRes.status, 200)
  seatIds = (await seatRes.json()).seats.map((s) => s._id)
})

test.after(async () => {
  setEmailTransport(null)
  setPaymentGateway(null)
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  await teardownTestServer({ httpServer: ctx?.httpServer, tracker })
})

test('Live Razorpay keys are blocked and PAYMENT_MODE controls demo availability', async () => {
  process.env.PAYMENT_MODE = 'razorpay'
  process.env.RAZORPAY_KEY_ID = 'rzp_live_blocked_example'
  process.env.RAZORPAY_KEY_SECRET = 'blocked_secret'

  const cfgLiveRes = await fetch(`${ctx.baseUrl}/api/payments/config`)
  assert.equal(cfgLiveRes.status, 200)
  const cfgLive = await cfgLiveRes.json()
  assert.equal(cfgLive.isDemoEnabled, false)
  assert.equal(cfgLive.liveKeyBlocked, true)

  delete process.env.RAZORPAY_KEY_ID
  delete process.env.RAZORPAY_KEY_SECRET
  process.env.PAYMENT_MODE = 'demo'

  const cfgDemoRes = await fetch(`${ctx.baseUrl}/api/payments/config`)
  assert.equal(cfgDemoRes.status, 200)
  const cfgDemo = await cfgDemoRes.json()
  assert.equal(cfgDemo.paymentMode, 'demo')
  assert.equal(cfgDemo.isDemoEnabled, true)
  assert.equal(cfgDemo.demoAllowedOnDatabase, true)
})

test('Demo payment handles failure, success, deduped email delivery, cancellation, and demo refund', async () => {
  process.env.PAYMENT_MODE = 'demo'
  const sentEmails = []
  setEmailTransport(async (mail) => {
    sentEmails.push(mail)
    return { ok: true }
  })

  // Book seat A1
  const bRes = await fetch(`${ctx.baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ showId, seatIds: [seatIds[0]] }),
  })
  assert.equal(bRes.status, 201)
  const booking = (await bRes.json()).booking
  tracker.bookingIds.push(booking._id)

  // No email sent for unpaid pending reservation
  assert.equal(sentEmails.length, 0)

  // Create demo order & simulate failed outcome
  const oRes1 = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ bookingId: booking._id }),
  })
  assert.equal(oRes1.status, 201)
  const o1 = await oRes1.json()
  assert.equal(o1.mode, 'demo')
  assert.equal(o1.isSimulated, true)
  assert.ok(o1.orderId.startsWith('demo_ord_'))

  // Never allow Razorpay verify endpoint on demo orders
  const bypassRes = await fetch(`${ctx.baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({
      razorpay_order_id: o1.orderId,
      razorpay_payment_id: 'pay_fake',
      razorpay_signature: 'sig_fake',
    }),
  })
  assert.equal(bypassRes.status, 503)

  const failRes = await fetch(`${ctx.baseUrl}/api/payments/demo/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ bookingId: booking._id, orderId: o1.orderId, outcome: 'failed' }),
  })
  assert.equal(failRes.status, 200)
  assert.equal(sentEmails.length, 0)

  // Create second demo order & complete successfully
  const oRes2 = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ bookingId: booking._id }),
  })
  assert.equal(oRes2.status, 201)
  const o2 = await oRes2.json()

  const okRes = await fetch(`${ctx.baseUrl}/api/payments/demo/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ bookingId: booking._id, orderId: o2.orderId, outcome: 'success' }),
  })
  assert.equal(okRes.status, 200)
  const okBody = await okRes.json()
  assert.equal(okBody.booking.status, 'confirmed')
  assert.equal(okBody.booking.paymentStatus, 'paid')
  assert.equal(okBody.payment.isSimulated, true)
  assert.ok(okBody.payment.gatewayPaymentId.startsWith('demo_pay_'))
  assert.equal(okBody.notification.accepted, true)
  assert.equal(sentEmails.length, 1)

  // Repeat completion call stays idempotent and sends zero duplicate confirmation email
  const repeatRes = await fetch(`${ctx.baseUrl}/api/payments/demo/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ bookingId: booking._id, orderId: o2.orderId, outcome: 'success' }),
  })
  assert.equal(repeatRes.status, 200)
  assert.equal(sentEmails.length, 1)

  // Cancel confirmed demo booking -> sends cancellation email & sets refund_pending
  const cancelRes = await fetch(`${ctx.baseUrl}/api/bookings/${booking._id}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userToken}` },
  })
  assert.equal(cancelRes.status, 200)
  assert.equal(sentEmails.length, 2)

  // Admin processes demo refund -> marks refunded & sends refund email
  const refundRes = await fetch(`${ctx.baseUrl}/api/payments/${okBody.payment._id}/refund`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(refundRes.status, 200)
  const refundBody = await refundRes.json()
  assert.equal(refundBody.payment.status, 'refunded')
  assert.ok(refundBody.payment.gatewayRefundId.startsWith('demo_rfnd_'))
  assert.equal(refundBody.notification.accepted, true)
  assert.equal(sentEmails.length, 3)

  // Admin stats reflect simulated revenue separately
  const statsRes = await fetch(`${ctx.baseUrl}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(statsRes.status, 200)
  const stats = await statsRes.json()
  assert.ok(stats.revenue.demoCapturedPaise >= 15000)
  assert.equal(stats.revenue.hasSimulatedRevenue, true)
})

test('Email delivery failures do not invalidate confirmed demo bookings', async () => {
  process.env.PAYMENT_MODE = 'demo'
  setEmailTransport(async () => {
    throw new Error('Simulated email outage')
  })

  const bRes = await fetch(`${ctx.baseUrl}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ showId, seatIds: [seatIds[1]] }),
  })
  assert.equal(bRes.status, 201)
  const booking = (await bRes.json()).booking
  tracker.bookingIds.push(booking._id)

  const oRes = await fetch(`${ctx.baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ bookingId: booking._id }),
  })
  assert.equal(oRes.status, 201)
  const order = await oRes.json()

  const okRes = await fetch(`${ctx.baseUrl}/api/payments/demo/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ bookingId: booking._id, orderId: order.orderId, outcome: 'success' }),
  })
  assert.equal(okRes.status, 200)
  const okBody = await okRes.json()
  assert.equal(okBody.booking.status, 'confirmed')
  assert.equal(okBody.notification.attempted, true)
  assert.equal(okBody.notification.accepted, false)
  assert.equal(okBody.notification.status, 'failed')
})
