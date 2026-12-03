import mongoose from 'mongoose'

const paymentSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: [true, 'Booking ID is required'],
    },
    gatewayOrderId: {
      type: String,
      required: [true, 'Gateway order ID is required'],
      unique: true,
      trim: true,
    },
    gatewayPaymentId: {
      type: String,
      default: null,
      trim: true,
    },
    amount: {
      type: Number,
      required: [true, 'Payment amount is required'],
      min: [1, 'Payment amount must be greater than zero'],
      validate: {
        validator: Number.isInteger,
        message: 'Payment amount must be an integer in paise',
      },
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      uppercase: true,
      trim: true,
    },
    paymentMethod: {
      type: String,
      default: null,
      trim: true,
    },
    mode: {
      type: String,
      enum: {
        values: ['razorpay', 'demo'],
        message: 'Invalid payment mode',
      },
      default: 'razorpay',
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: {
        values: ['created', 'success', 'failed', 'refund_pending', 'refunded'],
        message: 'Invalid payment status',
      },
      default: 'created',
    },
    paidAt: {
      type: Date,
      default: null,
    },
    // Minimal reconciliation metadata to track duplicate captures and gateway refunds safely
    gatewayRefundId: {
      type: String,
      default: null,
      trim: true,
    },
    refundedAt: {
      type: Date,
      default: null,
    },
    requiresReconciliation: {
      type: Boolean,
      default: false,
    },
    reconciliationNote: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
)

// Partial unique index avoids E11000 collisions when gatewayPaymentId is null
paymentSchema.index(
  { gatewayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: { gatewayPaymentId: { $type: 'string' } },
  }
)

// Enforce at most one settled or refund-lifecycle payment per booking
paymentSchema.index(
  { bookingId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['success', 'refund_pending', 'refunded'] },
    },
  }
)

const Payment = mongoose.model('Payment', paymentSchema)

export default Payment
