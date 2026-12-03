import {
  createPaymentOrder,
  verifyAndConfirmPayment,
  completeDemoPayment,
  recordPaymentFailure,
  getPaymentsForBooking,
  processGatewayRefund,
  handleRazorpayWebhook,
  getPublicPaymentConfig,
} from '../services/paymentService.js'
import { isPlainObject } from '../middleware/validate.js'

export async function getPaymentConfig(req, res, next) {
  try {
    return res.status(200).json(getPublicPaymentConfig())
  } catch (error) {
    return next(error)
  }
}

export async function createOrder(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const result = await createPaymentOrder({
      bookingId: req.body.bookingId,
      userId: req.user._id,
    })

    return res.status(201).json({
      message: 'Payment order created',
      ...result,
    })
  } catch (error) {
    return next(error)
  }
}

export async function verifyPayment(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body
    const result = await verifyAndConfirmPayment({
      userId: req.user._id,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    })

    return res.status(result.statusCode).json({
      message: result.message,
      booking: result.booking,
      payment: result.payment,
      ...(result.notification ? { notification: result.notification } : {}),
    })
  } catch (error) {
    return next(error)
  }
}

export async function completeDemo(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { bookingId, orderId, outcome } = req.body
    const result = await completeDemoPayment({
      userId: req.user._id,
      bookingId,
      orderId,
      outcome,
    })

    return res.status(result.statusCode).json({
      message: result.message,
      booking: result.booking,
      payment: result.payment,
      ...(result.notification ? { notification: result.notification } : {}),
    })
  } catch (error) {
    return next(error)
  }
}

export async function failPayment(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { razorpay_order_id, reason } = req.body
    const result = await recordPaymentFailure({
      userId: req.user._id,
      razorpayOrderId: razorpay_order_id,
      reason,
    })

    return res.status(200).json({
      message: 'Payment failure recorded',
      payment: result.payment,
      booking: result.booking,
      ...(result.notification ? { notification: result.notification } : {}),
    })
  } catch (error) {
    return next(error)
  }
}

export async function getBookingPayments(req, res, next) {
  try {
    const payments = await getPaymentsForBooking({
      bookingId: req.params.bookingId,
      requestingUser: req.user,
    })
    return res.status(200).json({ payments })
  } catch (error) {
    return next(error)
  }
}

export async function refundPayment(req, res, next) {
  try {
    const result = await processGatewayRefund({ paymentId: req.params.paymentId })
    return res.status(200).json({
      message: result.alreadyRefunded
        ? 'Payment already refunded'
        : result.payment.status === 'refunded'
          ? 'Refund confirmed by gateway'
          : 'Refund initiated and awaiting gateway confirmation',
      payment: result.payment,
      booking: result.booking,
      ...(result.notification ? { notification: result.notification } : {}),
    })
  } catch (error) {
    return next(error)
  }
}

export async function webhookHandler(req, res, next) {
  try {
    const signature = req.headers['x-razorpay-signature']
    const result = await handleRazorpayWebhook({
      rawBody: req.rawBody,
      signature,
      payload: req.body,
    })
    return res.status(200).json({ ok: true, ...result })
  } catch (error) {
    return next(error)
  }
}
