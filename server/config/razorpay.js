import Razorpay from 'razorpay'

let customGateway = null

export function setPaymentGateway(gateway) {
  customGateway = gateway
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

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  })
}
