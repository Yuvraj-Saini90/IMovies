import test from 'node:test'
import assert from 'node:assert/strict'
import {
  setupTestServer,
  teardownTestServer,
  createTracker,
  createTestUser,
  loginAndGetToken,
} from './testHelper.js'

const tracker = createTracker()
let ctx = null
let adminToken = null
let userToken = null

test.before(async () => {
  ctx = await setupTestServer()
  const admin = await createTestUser({ role: 'admin', tracker })
  const customer = await createTestUser({ role: 'user', tracker })
  adminToken = await loginAndGetToken(ctx.baseUrl, admin.email, admin.password)
  userToken = await loginAndGetToken(ctx.baseUrl, customer.email, customer.password)
})

test.after(async () => {
  await teardownTestServer({ httpServer: ctx?.httpServer, tracker })
})

test('Movie, theater, and show APIs with RBAC, filtering, concurrency overlap check, and seat generation', async () => {
  const unique = Date.now()
  const moviePayload = {
    title: `Solar Drift [${unique}]`,
    description: 'A sci-fi journey across the outer belt.',
    genre: ['Sci-Fi', 'Action'],
    language: ['English'],
    duration: 130,
    cast: ['Actor One'],
    director: 'Director One',
    certification: 'UA',
    releaseDate: new Date().toISOString(),
    posterUrl: 'https://example.com/poster.jpg',
  }

  // Normal user cannot create movie
  const forbiddenMovie = await fetch(`${ctx.baseUrl}/api/movies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify(moviePayload),
  })
  assert.equal(forbiddenMovie.status, 403)

  // Admin creates movie
  const movieRes = await fetch(`${ctx.baseUrl}/api/movies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(moviePayload),
  })
  assert.equal(movieRes.status, 201)
  const movie = (await movieRes.json()).movie
  tracker.movieIds.push(movie._id)

  // Safe search with regex metacharacters
  const searchRes = await fetch(
    `${ctx.baseUrl}/api/movies?search=${encodeURIComponent(`[${unique}]`)}&genre=Sci-Fi&language=English`
  )
  assert.equal(searchRes.status, 200)
  const searchData = await searchRes.json()
  assert.equal(searchData.movies.length, 1)
  assert.equal(searchData.movies[0]._id, movie._id)

  // Admin creates theater with 2 screens
  const theaterRes = await fetch(`${ctx.baseUrl}/api/theaters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: `Grand Cineplex ${unique}`,
      location: { address: '10 Main Rd', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
      screens: [
        {
          screenNumber: 1,
          name: 'Screen 1',
          totalSeats: 4,
          seatLayout: [
            { seatNumber: 'A1', category: 'regular' },
            { seatNumber: 'A2', category: 'regular' },
            { seatNumber: 'B1', category: 'premium' },
            { seatNumber: 'B2', category: 'premium' },
          ],
        },
      ],
    }),
  })
  assert.equal(theaterRes.status, 201)
  const theater = (await theaterRes.json()).theater
  tracker.theaterIds.push(theater._id)

  const start = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000)

  // Invalid screen number rejected
  const invalidScreenRes = await fetch(`${ctx.baseUrl}/api/shows`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      movieId: movie._id,
      theaterId: theater._id,
      screenNumber: 9,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      ticketPrices: { regular: 15000, premium: 25000 },
    }),
  })
  assert.equal(invalidScreenRes.status, 400)

  // Concurrent overlapping show scheduling requests: exactly one succeeds (201), one conflicts (409)
  const [schedA, schedB] = await Promise.all([
    fetch(`${ctx.baseUrl}/api/shows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        movieId: movie._id,
        theaterId: theater._id,
        screenNumber: 1,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        ticketPrices: { regular: 15000, premium: 25000 },
      }),
    }),
    fetch(`${ctx.baseUrl}/api/shows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        movieId: movie._id,
        theaterId: theater._id,
        screenNumber: 1,
        startTime: new Date(start.getTime() + 30 * 60 * 1000).toISOString(),
        endTime: new Date(end.getTime() + 30 * 60 * 1000).toISOString(),
        ticketPrices: { regular: 15000, premium: 25000 },
      }),
    }),
  ])

  const statuses = [schedA.status, schedB.status].sort()
  assert.deepEqual(statuses, [201, 409])

  const bodyA = await schedA.json()
  const bodyB = await schedB.json()
  const createdShow = schedA.status === 201 ? bodyA.show : bodyB.show
  tracker.showIds.push(createdShow._id)

  // Show generated 4 independent Seat documents
  const seatsRes = await fetch(`${ctx.baseUrl}/api/shows/${createdShow._id}/seats`)
  assert.equal(seatsRes.status, 200)
  const seatsData = await seatsRes.json()
  assert.equal(seatsData.seats.length, 4)

  // Movie location filter via shows & theaters
  const locMovieRes = await fetch(`${ctx.baseUrl}/api/movies?location=Pune&search=${encodeURIComponent(`[${unique}]`)}`)
  assert.equal(locMovieRes.status, 200)
  assert.equal((await locMovieRes.json()).movies.length, 1)

  // Show filtering by date & location
  const dateStr = start.toISOString().slice(0, 10)
  const showFilterRes = await fetch(
    `${ctx.baseUrl}/api/shows?movieId=${movie._id}&date=${dateStr}&location=Pune`
  )
  assert.equal(showFilterRes.status, 200)
  assert.equal((await showFilterRes.json()).shows.length, 1)

  // Prevent destructive deletion of movie or theater while show exists
  const delMovieRes = await fetch(`${ctx.baseUrl}/api/movies/${movie._id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(delMovieRes.status, 409)

  const delTheaterRes = await fetch(`${ctx.baseUrl}/api/theaters/${theater._id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  assert.equal(delTheaterRes.status, 409)
})
