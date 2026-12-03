import mongoose from 'mongoose'

const seatSchema = new mongoose.Schema({
  showId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Show',
    required: [true, 'Show ID is required'],
  },
  seatNumber: {
    type: String,
    required: [true, 'Seat number is required'],
    trim: true,
    uppercase: true,
  },
  category: {
    type: String,
    required: [true, 'Seat category is required'],
    trim: true,
    lowercase: true,
  },
  price: {
    type: Number,
    required: [true, 'Seat price is required'],
    min: [0, 'Seat price cannot be negative'],
    validate: {
      validator: Number.isInteger,
      message: 'Seat price must be an integer in paise',
    },
  },
  status: {
    type: String,
    enum: {
      values: ['available', 'locked', 'booked'],
      message: 'Seat status must be available, locked, or booked',
    },
    default: 'available',
  },
  lockedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  lockExpiresAt: {
    type: Date,
    default: null,
  },
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    default: null,
  },
})

// Keep persistent seat documents; never attach a TTL index to lockExpiresAt
seatSchema.index({ showId: 1, seatNumber: 1 }, { unique: true })
seatSchema.index({ status: 1, lockExpiresAt: 1 })

const Seat = mongoose.model('Seat', seatSchema)

export default Seat
