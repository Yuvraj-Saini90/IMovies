import Razorpay from 'razorpay'
import { createHttpError } from '../middleware/validate.js'

let customGateway = null

export function setPaymentGateway(gateway) {
  customGateway = gateway
}

export function getPaymentMode() {
  if (customGateway && process.env.PAYMENT_MODE?.trim().toLowerCase() !== 'demo') {
    return 'razorpay'
  }

  const rawMode = process.env.PAYMENT_MODE?.trim().toLowerCase()
  if (!rawMode) {
    return 'razorpay'
  }

  if (rawMode === 'demo' || rawMode === 'razorpay') {
    return rawMode
  }

  throw createHttpError(503, 'Invalid PAYMENT_MODE configuration; expected demo or razorpay')
}

export function getPaymentGateway() {
  if (customGateway) {
    return customGateway
  }

  const keyId = process.env.RAZORPAY_KEY_ID?.trim()
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim()

  if (!keyId || !keySecret) {
    return null
  }

  if (keyId.startsWith('rzp_live_')) {
    throw createHttpError(503, 'Live Razorpay credentials are not allowed in this demonstration environment')
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  })
}
