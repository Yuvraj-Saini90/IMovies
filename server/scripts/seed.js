import dotenv from 'dotenv'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import Movie from '../models/movieModel.js'
import Theater from '../models/theaterModel.js'
import Show from '../models/showModel.js'
import Seat from '../models/seatModel.js'

dotenv.config()

function buildSeatLayout() {
  const layout = []
  for (const row of ['A', 'B']) {
    for (let num = 1; num <= 5; num++) {
      layout.push({ seatNumber: `${row}${num}`, category: 'regular' })
    }
  }
  for (let num = 1; num <= 5; num++) {
    layout.push({ seatNumber: `C${num}`, category: 'premium' })
  }
  return layout
}

function futureDateAtHour(daysAhead, hourUtc) {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + daysAhead)
  d.setUTCHours(hourUtc, 0, 0, 0)
  return d
}

const SAMPLE_MOVIES = [
  {
    title: 'Horizon Echoes',
    description: 'An orbital communications engineer uncovers a forgotten deep-space signal.',
    genre: ['Sci-Fi', 'Drama'],
    language: ['English', 'Hindi'],
    duration: 138,
    cast: ['Aarav Mehta', 'Elena Brooks', 'Kabir Rao'],
    director: 'Nikhil Verma',
    certification: 'UA',
    releaseDate: futureDateAtHour(-10, 0),
    posterUrl: 'https://example.com/posters/horizon-echoes.jpg',
    trailerUrl: 'https://example.com/trailers/horizon-echoes',
  },
  {
    title: 'Monsoon Express',
    description: 'Strangers aboard a coastal night train race against time to deliver an archive.',
    genre: ['Thriller', 'Mystery'],
    language: ['Hindi', 'Tamil'],
    duration: 124,
    cast: ['Riya Sen', 'Vikram Nair'],
    director: 'Ananya Iyer',
    certification: 'UA',
    releaseDate: futureDateAtHour(-3, 0),
    posterUrl: 'https://example.com/posters/monsoon-express.jpg',
    trailerUrl: 'https://example.com/trailers/monsoon-express',
  },
  {
    title: 'Paper Lanterns',
    description: 'Two rival bakery owners team up for a city heritage festival.',
    genre: ['Comedy', 'Family'],
    language: ['English', 'Telugu'],
    duration: 112,
    cast: ['Devika Sharma', 'Rohan Kapoor'],
    director: 'Siddharth Menon',
    certification: 'U',
    releaseDate: futureDateAtHour(14, 0),
    posterUrl: 'https://example.com/posters/paper-lanterns.jpg',
    trailerUrl: null,
  },
]

const SAMPLE_THEATERS = [
  {
    name: 'Starlight Cinemas Central',
    location: {
      address: '42 MG Road',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500001',
    },
    screens: [
      {
        screenNumber: 1,
        name: 'Screen 1',
        totalSeats: 15,
        seatLayout: buildSeatLayout(),
      },
      {
        screenNumber: 2,
        name: 'Screen 2',
        totalSeats: 15,
        seatLayout: buildSeatLayout(),
      },
    ],
  },
  {
    name: 'Metroplex Multiplex',
    location: {
      address: '18 Indiranagar 100ft Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
    },
    screens: [
      {
        screenNumber: 1,
        name: 'Audi 1',
        totalSeats: 15,
        seatLayout: buildSeatLayout(),
      },
    ],
  },
]

async function runSeed() {
  await connectDB()

  const movieMap = new Map()
  for (const movieData of SAMPLE_MOVIES) {
    let movie = await Movie.findOne({ title: movieData.title })
    if (!movie) {
      movie = await Movie.create(movieData)
    }
    movieMap.set(movie.title, movie)
  }

  const theaterMap = new Map()
  for (const theaterData of SAMPLE_THEATERS) {
    let theater = await Theater.findOne({
      name: theaterData.name,
      'location.city': theaterData.location.city,
    })
    if (!theater) {
      theater = await Theater.create(theaterData)
    }
    theaterMap.set(theater.name, theater)
  }

  const showSpecs = [
    {
      movieTitle: 'Horizon Echoes',
      theaterName: 'Starlight Cinemas Central',
      screenNumber: 1,
      startTime: futureDateAtHour(1, 10),
      durationMinutes: 138,
      ticketPrices: { regular: 15000, premium: 25000 },
    },
    {
      movieTitle: 'Monsoon Express',
      theaterName: 'Starlight Cinemas Central',
      screenNumber: 2,
      startTime: futureDateAtHour(1, 14),
      durationMinutes: 124,
      ticketPrices: { regular: 18000, premium: 28000 },
    },
    {
      movieTitle: 'Horizon Echoes',
      theaterName: 'Metroplex Multiplex',
      screenNumber: 1,
      startTime: futureDateAtHour(2, 12),
      durationMinutes: 138,
      ticketPrices: { regular: 20000, premium: 32000 },
    },
  ]

  let createdShows = 0
  let createdSeats = 0

  for (const spec of showSpecs) {
    const movie = movieMap.get(spec.movieTitle)
    const theater = theaterMap.get(spec.theaterName)
    const screen = theater.screens.find((s) => s.screenNumber === spec.screenNumber)
    const endTime = new Date(spec.startTime.getTime() + spec.durationMinutes * 60 * 1000)

    const existing = await Show.findOne({
      theaterId: theater._id,
      screenNumber: spec.screenNumber,
      startTime: spec.startTime,
    })

    if (!existing) {
      const show = await Show.create({
        movieId: movie._id,
        theaterId: theater._id,
        screenNumber: spec.screenNumber,
        startTime: spec.startTime,
        endTime,
        ticketPrices: spec.ticketPrices,
        status: 'scheduled',
      })

      const seatDocs = screen.seatLayout.map((seat) => ({
        showId: show._id,
        seatNumber: seat.seatNumber,
        category: seat.category,
        price: spec.ticketPrices[seat.category],
        status: 'available',
      }))
      await Seat.insertMany(seatDocs)
      createdShows += 1
      createdSeats += seatDocs.length
    }
  }

  console.log(
    `Seed complete on ${mongoose.connection.name}: ${movieMap.size} movies ensured, ${theaterMap.size} theaters ensured, ${createdShows} new shows and ${createdSeats} seats created.`
  )
}

runSeed()
  .catch((error) => {
    console.error(`Seed failed: ${error?.message || 'Unknown error'}`)
    process.exitCode = 1
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
    }
  })
