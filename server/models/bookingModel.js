import mongoose from 'mongoose'

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    showId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: [true, 'Show ID is required'],
    },
    seatIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Seat',
          required: true,
        },
      ],
      required: [true, 'At least one seat is required'],
      validate: [
        {
          validator: (ids) => Array.isArray(ids) && ids.length > 0,
          message: 'Booking must include at least one seat',
        },
        {
          validator: (ids) => {
            const unique = new Set(ids.map((id) => String(id)))
            return unique.size === ids.length
          },
          message: 'Booking cannot contain duplicate seat references',
        },
      ],
    },
    bookingReference: {
      type: String,
      required: [true, 'Booking reference is required'],
      unique: true,
      trim: true,
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [1, 'Total amount must be greater than zero'],
      validate: {
        validator: Number.isInteger,
        message: 'Total amount must be an integer in paise',
      },
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'confirmed', 'cancelled', 'expired'],
        message: 'Invalid booking status',
      },
      default: 'pending',
    },
    paymentStatus: {
      type: String,
      enum: {
        values: ['pending', 'paid', 'failed', 'refunded'],
        message: 'Invalid payment status',
      },
      default: 'pending',
    },
    notifications: {
      confirmationSentAt: { type: Date, default: null },
      cancellationSentAt: { type: Date, default: null },
      refundSentAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
)

bookingSchema.index({ userId: 1, createdAt: -1 })
bookingSchema.index({ showId: 1, status: 1 })

const Booking = mongoose.model('Booking', bookingSchema)

export default Booking
