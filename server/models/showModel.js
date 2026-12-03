import mongoose from 'mongoose'

function validateTicketPrices(prices) {
  if (!prices || typeof prices !== 'object' || Array.isArray(prices)) {
    return false
  }
  const entries = Object.entries(prices)
  if (entries.length === 0) return false
  return entries.every(
    ([category, amount]) =>
      typeof category === 'string' &&
      category.trim().length > 0 &&
      Number.isInteger(amount) &&
      amount >= 0
  )
}

const showSchema = new mongoose.Schema({
  movieId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Movie',
    required: [true, 'Movie ID is required'],
  },
  theaterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Theater',
    required: [true, 'Theater ID is required'],
  },
  screenNumber: {
    type: Number,
    required: [true, 'Screen number is required'],
    min: [1, 'Screen number must be at least 1'],
    validate: {
      validator: Number.isInteger,
      message: 'Screen number must be an integer',
    },
  },
  startTime: {
    type: Date,
    required: [true, 'Show start time is required'],
  },
  endTime: {
    type: Date,
    required: [true, 'Show end time is required'],
    validate: {
      validator: function isAfterStart(value) {
        return !this.startTime || value > this.startTime
      },
      message: 'Show endTime must be after startTime',
    },
  },
  ticketPrices: {
    type: mongoose.Schema.Types.Mixed,
    required: [true, 'Ticket prices are required'],
    validate: {
      validator: validateTicketPrices,
      message: 'Ticket prices must map categories to non-negative integer amounts in paise',
    },
  },
  status: {
    type: String,
    enum: {
      values: ['scheduled', 'cancelled', 'completed'],
      message: 'Status must be scheduled, cancelled, or completed',
    },
    default: 'scheduled',
  },
})

showSchema.index({ theaterId: 1, screenNumber: 1, startTime: 1 })
showSchema.index({ movieId: 1, startTime: 1 })

const Show = mongoose.model('Show', showSchema)

export default Show
