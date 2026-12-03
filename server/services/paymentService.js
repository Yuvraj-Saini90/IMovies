import crypto from 'node:crypto'
import mongoose from 'mongoose'
import Booking from '../models/bookingModel.js'
import Seat from '../models/seatModel.js'
import Payment from '../models/paymentModel.js'
import { getPaymentGateway } from '../config/razorpay.js'
import { releaseExpiredLocks } from './seatService.js'
import { emitShowSeatsUpdated } from '../config/socket.js'
import { assertValidObjectId, createHttpError } from '../middleware/validate.js'

function verifyHmacSignature(payload, providedSignature, secret) {
  if (!secret || typeof providedSignature !== 'string' || !providedSignature.trim()) {
    return false
  }
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex')
  const expectedBuf = Buffer.from(expected, 'utf8')
  const providedBuf = Buffer.from(providedSignature.trim(), 'utf8')
  if (expectedBuf.length !== providedBuf.length) {
    return false
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf)
}

export async function createPaymentOrder({ bookingId, userId }) {
  assertValidObjectId(bookingId, 'bookingId')

  const gateway = getPaymentGateway()
  if (!gateway) {
    throw createHttpError(503, 'Payment gateway is not configured')
  }

  const booking = await Booking.findById(bookingId).lean()
  if (!booking) {
    throw createHttpError(404, 'Booking not found')
  }

  if (String(booking.userId) !== String(userId)) {
    throw createHttpError(403, 'Access denied: you do not own this booking')
  }

  if (booking.status === 'confirmed') {
    throw createHttpError(409, 'Booking is already confirmed')
  }

  if (booking.status !== 'pending') {
    throw createHttpError(400, `Cannot create payment order for a ${booking.status} booking`)
  }

  await releaseExpiredLocks(booking.showId)

  const refreshedBooking = await Booking.findById(bookingId).lean()
  if (!refreshedBooking || refreshedBooking.status !== 'pending') {
    throw createHttpError(409, 'Seat reservation has expired; please select seats again')
  }

  const now = new Date()
  const activeLockedCount = await Seat.countDocuments({
    _id: { $in: refreshedBooking.seatIds },
    showId: refreshedBooking.showId,
    status: 'locked',
    lockedBy: userId,
    bookingId: refreshedBooking._id,
    lockExpiresAt: { $gt: now },
  })

  if (activeLockedCount !== refreshedBooking.seatIds.length) {
    await Booking.updateOne(
      { _id: refreshedBooking._id, status: 'pending' },
      { $set: { status: 'expired' } }
    )
    throw createHttpError(409, 'Seat reservation is no longer valid; please select seats again')
  }

  // Reuse an open order if one already exists for this pending booking
  const openOrder = await Payment.findOne({
    bookingId: refreshedBooking._id,
    status: 'created',
    amount: refreshedBooking.totalAmount,
  }).lean()

  if (openOrder) {
    return {
      orderId: openOrder.gatewayOrderId,
      amount: openOrder.amount,
      currency: openOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID || null,
      payment: openOrder,
    }
  }

  // Execute external gateway call outside any MongoDB transaction
  const gatewayOrder = await gateway.orders.create({
    amount: refreshedBooking.totalAmount,
    currency: 'INR',
    receipt: refreshedBooking.bookingReference,
  })

  const payment = await Payment.create({
    bookingId: refreshedBooking._id,
    gatewayOrderId: gatewayOrder.id,
    amount: refreshedBooking.totalAmount,
    currency: gatewayOrder.currency || 'INR',
    status: 'created',
  })

  return {
    orderId: payment.gatewayOrderId,
    amount: payment.amount,
    currency: payment.currency,
    keyId: process.env.RAZORPAY_KEY_ID || null,
    payment,
  }
}

async function finalizeCapturedPayment({
  paymentRecord,
  gatewayPaymentId,
  paymentMethod,
  gatewayAmount,
  gatewayCurrency,
}) {
  if (gatewayAmount !== paymentRecord.amount || gatewayCurrency !== paymentRecord.currency) {
    await Payment.updateOne(
      { _id: paymentRecord._id, status: 'created' },
      {
        $set: {
          status: 'failed',
          gatewayPaymentId,
          requiresReconciliation: true,
          reconciliationNote: 'Captured payment amount or currency mismatched order',
        },
      }
    )
    throw createHttpError(400, 'Payment amount or currency mismatch')
  }

  const session = await mongoose.startSession()
  let outcome = null
  let showIdToEmit = null

  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findById(paymentRecord._id).session(session)
      const booking = await Booking.findById(payment.bookingId).session(session)

      if (!booking) {
        throw createHttpError(404, 'Booking not found for payment')
      }

      if (['success', 'refund_pending', 'refunded'].includes(payment.status)) {
        outcome = { type: 'idempotent', payment, booking }
        return
      }

      // Check whether another payment attempt for this booking is already settled or refunding
      const existingSettled = await Payment.findOne({
        bookingId: booking._id,
        _id: { $ne: payment._id },
        status: { $in: ['success', 'refund_pending', 'refunded'] },
      }).session(session)

      if (existingSettled) {
        payment.gatewayPaymentId = gatewayPaymentId
        payment.paymentMethod = paymentMethod || null
        payment.paidAt = new Date()
        payment.status = 'failed'
        payment.requiresReconciliation = true
        payment.reconciliationNote = 'Duplicate captured payment for already-settled booking'
        await payment.save({ session })
        outcome = { type: 'duplicate_capture', payment, booking }
        return
      }

      const now = new Date()
      const validLockedCount =
        booking.status === 'pending'
          ? await Seat.countDocuments({
              _id: { $in: booking.seatIds },
              showId: booking.showId,
              status: 'locked',
              lockedBy: booking.userId,
              bookingId: booking._id,
              lockExpiresAt: { $gt: now },
            }).session(session)
          : 0

      if (booking.status === 'pending' && validLockedCount === booking.seatIds.length) {
        payment.gatewayPaymentId = gatewayPaymentId
        payment.paymentMethod = paymentMethod || null
        payment.status = 'success'
        payment.paidAt = now
        await payment.save({ session })

        booking.status = 'confirmed'
        booking.paymentStatus = 'paid'
        await booking.save({ session })

        await Seat.updateMany(
          {
            _id: { $in: booking.seatIds },
            showId: booking.showId,
            status: 'locked',
            lockedBy: booking.userId,
            bookingId: booking._id,
          },
          {
            $set: {
              status: 'booked',
              lockedBy: null,
              lockExpiresAt: null,
            },
          },
          { session }
        )

        showIdToEmit = booking.showId
        outcome = { type: 'confirmed', payment, booking }
        return
      }

      // Delayed capture after lock expiration/cancellation/reallocation: never overwrite seats
      payment.gatewayPaymentId = gatewayPaymentId
      payment.paymentMethod = paymentMethod || null
      payment.paidAt = now
      payment.status = 'refund_pending'
      payment.requiresReconciliation = true
      payment.reconciliationNote =
        'Delayed payment captured after seat reservation expired or was reallocated'
      await payment.save({ session })

      if (booking.status === 'pending') {
        booking.status = 'expired'
        await booking.save({ session })
      }

      outcome = { type: 'delayed_refund_pending', payment, booking }
    })
  } finally {
    await session.endSession()
  }

  if (showIdToEmit) {
    const updatedSeats = await Seat.find({ showId: showIdToEmit }).sort({ seatNumber: 1 }).lean()
    emitShowSeatsUpdated(showIdToEmit, updatedSeats)
  }

  return outcome
}

export async function verifyAndConfirmPayment({
  userId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  if (
    typeof razorpayOrderId !== 'string' ||
    typeof razorpayPaymentId !== 'string' ||
    typeof razorpaySignature !== 'string' ||
    !razorpayOrderId.trim() ||
    !razorpayPaymentId.trim() ||
    !razorpaySignature.trim()
  ) {
    throw createHttpError(400, 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required')
  }

  const gateway = getPaymentGateway()
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim()
  if (!gateway || !keySecret) {
    throw createHttpError(503, 'Payment gateway is not configured')
  }

  const payment = await Payment.findOne({ gatewayOrderId: razorpayOrderId.trim() })
  if (!payment) {
    throw createHttpError(404, 'Payment order not found')
  }

  const booking = await Booking.findById(payment.bookingId).lean()
  if (!booking) {
    throw createHttpError(404, 'Booking not found')
  }

  if (String(booking.userId) !== String(userId)) {
    throw createHttpError(403, 'Access denied: you do not own this payment')
  }

  // Idempotent return if this order is already verified/settled
  if (['success', 'refund_pending', 'refunded'].includes(payment.status)) {
    return {
      statusCode: 200,
      message: 'Payment already verified',
      booking,
      payment,
    }
  }

  const signaturePayload = `${razorpayOrderId.trim()}|${razorpayPaymentId.trim()}`
  const isSignatureValid = verifyHmacSignature(signaturePayload, razorpaySignature, keySecret)

  if (!isSignatureValid) {
    await Payment.updateOne(
      { _id: payment._id, status: 'created' },
      {
        $set: {
          status: 'failed',
          reconciliationNote: 'Invalid payment signature',
        },
      }
    )
    throw createHttpError(400, 'Invalid payment signature')
  }

  // Prevent reusing a gatewayPaymentId across different orders
  const duplicatePaymentId = await Payment.findOne({
    gatewayPaymentId: razorpayPaymentId.trim(),
    _id: { $ne: payment._id },
  }).lean()
  if (duplicatePaymentId) {
    throw createHttpError(409, 'Payment ID is already linked to another order')
  }

  // Verify actual payment capture details with the gateway outside any transaction
  const gwPayment = await gateway.payments.fetch(razorpayPaymentId.trim())
  if (!gwPayment || gwPayment.order_id !== razorpayOrderId.trim()) {
    throw createHttpError(400, 'Gateway payment does not match the specified order')
  }

  if (gwPayment.status === 'failed') {
    await Payment.updateOne(
      { _id: payment._id, status: 'created' },
      { $set: { status: 'failed', gatewayPaymentId: razorpayPaymentId.trim() } }
    )
    await Booking.updateOne(
      { _id: booking._id, status: 'pending' },
      { $set: { paymentStatus: 'failed' } }
    )
    throw createHttpError(400, 'Gateway reported payment failure')
  }

  if (gwPayment.status !== 'captured') {
    throw createHttpError(400, `Payment is not captured (current status: ${gwPayment.status})`)
  }

  const outcome = await finalizeCapturedPayment({
    paymentRecord: payment,
    gatewayPaymentId: razorpayPaymentId.trim(),
    paymentMethod: gwPayment.method,
    gatewayAmount: gwPayment.amount,
    gatewayCurrency: gwPayment.currency,
  })

  if (outcome.type === 'duplicate_capture') {
    return {
      statusCode: 409,
      message: 'Booking already has a settled payment; duplicate capture logged for reconciliation',
      booking: outcome.booking,
      payment: outcome.payment,
    }
  }

  if (outcome.type === 'delayed_refund_pending') {
    return {
      statusCode: 409,
      message: 'Seat reservation expired before confirmation; payment recorded as refund_pending',
      booking: outcome.booking,
      payment: outcome.payment,
    }
  }

  return {
    statusCode: 200,
    message: 'Payment verified and booking confirmed',
    booking: outcome.booking,
    payment: outcome.payment,
  }
}

export async function recordPaymentFailure({ userId, razorpayOrderId, reason }) {
  if (typeof razorpayOrderId !== 'string' || !razorpayOrderId.trim()) {
    throw createHttpError(400, 'razorpay_order_id is required')
  }

  const payment = await Payment.findOne({ gatewayOrderId: razorpayOrderId.trim() })
  if (!payment) {
    throw createHttpError(404, 'Payment order not found')
  }

  const booking = await Booking.findById(payment.bookingId)
  if (!booking) {
    throw createHttpError(404, 'Booking not found')
  }

  if (String(booking.userId) !== String(userId)) {
    throw createHttpError(403, 'Access denied: you do not own this payment')
  }

  if (payment.status !== 'created') {
    return { payment, booking }
  }

  payment.status = 'failed'
  payment.reconciliationNote = typeof reason === 'string' && reason.trim()
    ? reason.trim().slice(0, 200)
    : 'Checkout failed or cancelled by user'
  await payment.save()

  if (booking.status === 'pending') {
    booking.paymentStatus = 'failed'
    await booking.save()
  }

  return { payment, booking }
}

export async function getPaymentsForBooking({ bookingId, requestingUser }) {
  assertValidObjectId(bookingId, 'bookingId')

  const booking = await Booking.findById(bookingId).select('userId').lean()
  if (!booking) {
    throw createHttpError(404, 'Booking not found')
  }

  const isOwner = String(booking.userId) === String(requestingUser._id)
  if (!isOwner && requestingUser.role !== 'admin') {
    throw createHttpError(403, 'Access denied: you cannot view payments for another user booking')
  }

  const payments = await Payment.find({ bookingId }).sort({ createdAt: -1 }).lean()
  return payments
}

export async function processGatewayRefund({ paymentId }) {
  assertValidObjectId(paymentId, 'paymentId')

  const gateway = getPaymentGateway()
  if (!gateway) {
    throw createHttpError(503, 'Payment gateway is not configured')
  }

  const payment = await Payment.findById(paymentId)
  if (!payment) {
    throw createHttpError(404, 'Payment not found')
  }

  if (payment.status === 'refunded') {
    const booking = await Booking.findById(payment.bookingId).lean()
    return { alreadyRefunded: true, payment, booking }
  }

  if (payment.status !== 'refund_pending') {
    throw createHttpError(400, `Refund can only be processed when payment status is refund_pending`)
  }

  if (!payment.gatewayPaymentId) {
    throw createHttpError(400, 'Cannot refund payment without a gatewayPaymentId')
  }

  // Call external gateway outside transaction
  const gwRefund = await gateway.payments.refund(payment.gatewayPaymentId, {
    amount: payment.amount,
  })

  const session = await mongoose.startSession()
  let updatedPayment = null
  let updatedBooking = null

  try {
    await session.withTransaction(async () => {
      const txPayment = await Payment.findById(payment._id).session(session)
      const txBooking = await Booking.findById(txPayment.bookingId).session(session)

      txPayment.gatewayRefundId = gwRefund?.id || txPayment.gatewayRefundId

      // Only mark refunded when gateway confirms processed status
      if (gwRefund?.status === 'processed') {
        txPayment.status = 'refunded'
        txPayment.refundedAt = new Date()
        if (txBooking) {
          txBooking.paymentStatus = 'refunded'
          await txBooking.save({ session })
        }
      }

      await txPayment.save({ session })
      updatedPayment = txPayment
      updatedBooking = txBooking
    })
  } finally {
    await session.endSession()
  }

  return {
    alreadyRefunded: false,
    payment: updatedPayment,
    booking: updatedBooking,
  }
}

export async function handleRazorpayWebhook({ rawBody, signature, payload }) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
  if (!webhookSecret) {
    throw createHttpError(503, 'Webhook secret is not configured')
  }

  if (!rawBody || !verifyHmacSignature(rawBody, signature, webhookSecret)) {
    throw createHttpError(400, 'Invalid webhook signature')
  }

  const event = payload?.event
  if (event === 'payment.captured') {
    const entity = payload?.payload?.payment?.entity
    if (!entity?.order_id || !entity?.id) {
      return { handled: false, reason: 'Missing payment entity details' }
    }
    const payment = await Payment.findOne({ gatewayOrderId: entity.order_id })
    if (!payment) {
      return { handled: false, reason: 'Order not found' }
    }
    if (['success', 'refund_pending', 'refunded'].includes(payment.status)) {
      return { handled: true, idempotent: true }
    }
    await finalizeCapturedPayment({
      paymentRecord: payment,
      gatewayPaymentId: entity.id,
      paymentMethod: entity.method,
      gatewayAmount: entity.amount,
      gatewayCurrency: entity.currency,
    })
    return { handled: true, event }
  }

  if (event === 'payment.failed') {
    const entity = payload?.payload?.payment?.entity
    if (entity?.order_id) {
      const payment = await Payment.findOne({ gatewayOrderId: entity.order_id })
      if (payment && payment.status === 'created') {
        payment.status = 'failed'
        payment.gatewayPaymentId = entity.id || null
        await payment.save()
        await Booking.updateOne(
          { _id: payment.bookingId, status: 'pending' },
          { $set: { paymentStatus: 'failed' } }
        )
      }
    }
    return { handled: true, event }
  }

  if (event === 'refund.processed') {
    const entity = payload?.payload?.refund?.entity
    if (!entity?.payment_id) {
      return { handled: false, reason: 'Missing refund payment_id' }
    }

    const session = await mongoose.startSession()
    try {
      await session.withTransaction(async () => {
        const payment = await Payment.findOne({
          gatewayPaymentId: entity.payment_id,
          status: 'refund_pending',
        }).session(session)

        if (!payment) {
          return
        }

        payment.status = 'refunded'
        payment.gatewayRefundId = entity.id || payment.gatewayRefundId
        payment.refundedAt = new Date()
        await payment.save({ session })

        await Booking.updateOne(
          { _id: payment.bookingId },
          { $set: { paymentStatus: 'refunded' } },
          { session }
        )
      })
    } finally {
      await session.endSession()
    }

    return { handled: true, event }
  }

  return { handled: false, event }
}
