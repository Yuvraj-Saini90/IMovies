import mongoose from 'mongoose'

const seatLayoutItemSchema = new mongoose.Schema(
  {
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
  },
  { _id: false }
)

const screenSchema = new mongoose.Schema(
  {
    screenNumber: {
      type: Number,
      required: [true, 'Screen number is required'],
      min: [1, 'Screen number must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'Screen number must be an integer',
      },
    },
    name: {
      type: String,
      required: [true, 'Screen name is required'],
      trim: true,
      maxlength: [100, 'Screen name must not exceed 100 characters'],
    },
    totalSeats: {
      type: Number,
      required: [true, 'Total seats count is required'],
      min: [1, 'Screen must have at least 1 seat'],
      validate: {
        validator: Number.isInteger,
        message: 'Total seats must be an integer',
      },
    },
    seatLayout: {
      type: [seatLayoutItemSchema],
      required: [true, 'Seat layout is required'],
      validate: [
        {
          validator: (layout) => Array.isArray(layout) && layout.length > 0,
          message: 'Seat layout must contain at least one seat',
        },
        {
          validator: (layout) => {
            const seen = new Set()
            for (const seat of layout) {
              const key = seat?.seatNumber?.trim().toUpperCase()
              if (!key || seen.has(key)) return false
              seen.add(key)
            }
            return true
          },
          message: 'Seat numbers within a screen layout must be unique',
        },
      ],
    },
  },
  { _id: false }
)

screenSchema.pre('validate', function syncTotalSeats() {
  if (Array.isArray(this.seatLayout) && this.totalSeats !== this.seatLayout.length) {
    this.invalidate('totalSeats', 'totalSeats must match the number of seats in seatLayout')
  }
})

const locationSchema = new mongoose.Schema(
  {
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
    },
    pincode: {
      type: String,
      required: [true, 'Pincode is required'],
      trim: true,
    },
  },
  { _id: false }
)

const theaterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Theater name is required'],
      trim: true,
      minlength: [2, 'Theater name must be at least 2 characters'],
      maxlength: [150, 'Theater name must not exceed 150 characters'],
    },
    location: {
      type: locationSchema,
      required: [true, 'Theater location is required'],
    },
    screens: {
      type: [screenSchema],
      required: [true, 'At least one screen is required'],
      validate: [
        {
          validator: (screens) => Array.isArray(screens) && screens.length > 0,
          message: 'Theater must have at least one screen',
        },
        {
          validator: (screens) => {
            const seen = new Set()
            for (const screen of screens) {
              if (seen.has(screen.screenNumber)) return false
              seen.add(screen.screenNumber)
            }
            return true
          },
          message: 'Screen numbers within a theater must be unique',
        },
      ],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
)

theaterSchema.index({ 'location.city': 1 })
theaterSchema.index({ name: 1 })

const Theater = mongoose.model('Theater', theaterSchema)

export default Theater
