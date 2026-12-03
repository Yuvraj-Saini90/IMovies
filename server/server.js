import { createServer } from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { connectDB, disconnectDB, ensureDatabaseIndexes } from './config/db.js'
import { initSocket, closeSocket } from './config/socket.js'
import { releaseExpiredLocks } from './services/seatService.js'
import healthRoutes from './routes/healthRoutes.js'
import authRoutes from './routes/authRoutes.js'
import userRoutes from './routes/userRoutes.js'
import movieRoutes from './routes/movieRoutes.js'
import theaterRoutes from './routes/theaterRoutes.js'
import showRoutes from './routes/showRoutes.js'
import seatRoutes from './routes/seatRoutes.js'
import bookingRoutes from './routes/bookingRoutes.js'
import paymentRoutes from './routes/paymentRoutes.js'
import favoriteRoutes from './routes/favoriteRoutes.js'
import reviewRoutes from './routes/reviewRoutes.js'
import adminRoutes from './routes/adminRoutes.js'
import { notFound, errorHandler } from './middleware/errorHandler.js'

dotenv.config()

export function parseAllowedOrigins(rawOrigin) {
  const raw = rawOrigin || 'http://localhost:5173'
  const list = raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  return list.length === 1 ? list[0] : list
}

export function createApp() {
  const app = express()
  const allowedOrigin = parseAllowedOrigins(process.env.CLIENT_URL)

  // Trust single reverse-proxy hop (Render / Vercel edge) for accurate rate-limit IP identification
  app.set('trust proxy', 1)

  app.use(
    cors({
      origin: allowedOrigin,
    })
  )

  // Preserve raw request buffer for webhook HMAC signature verification
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf
      },
    })
  )

  app.use('/', healthRoutes)
  app.use('/api/auth', authRoutes)
  app.use('/api/users', userRoutes)
  app.use('/api/movies', movieRoutes)
  app.use('/api/theaters', theaterRoutes)
  app.use('/api/shows', showRoutes)
  app.use('/api', seatRoutes)
  app.use('/api/bookings', bookingRoutes)
  app.use('/api/payments', paymentRoutes)
  app.use('/api/favorites', favoriteRoutes)
  app.use('/api/reviews', reviewRoutes)
  app.use('/api/admin', adminRoutes)

  app.use(notFound)
  app.use(errorHandler)

  return app
}

export async function startServer() {
  const requiredEnvVars = ['MONGODB_URI', 'JWT_SECRET']
  const missingEnvVars = requiredEnvVars.filter((key) => !process.env[key]?.trim())
  if (missingEnvVars.length > 0) {
    console.error(`Missing required environment variables: ${missingEnvVars.join(', ')}`)
    process.exit(1)
  }

  const PORT = process.env.PORT || 5000
  const CLIENT_URL = parseAllowedOrigins(process.env.CLIENT_URL)

  const app = createApp()
  const httpServer = createServer(app)
  initSocket(httpServer, CLIENT_URL)

  await connectDB()
  await ensureDatabaseIndexes()

  // Periodically release expired temporary seat locks without deleting persistent seat documents
  const cleanupTimer = setInterval(() => {
    releaseExpiredLocks().catch((error) => {
      console.error(`Expired lock cleanup failed: ${error?.message || 'Unknown error'}`)
    })
  }, 60 * 1000)
  cleanupTimer.unref()

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`IMovies server running on port ${PORT}`)
  })

  const shutdown = async () => {
    clearInterval(cleanupTimer)
    await closeSocket()
    await new Promise((resolve) => httpServer.close(resolve))
    await disconnectDB()
    process.exit(0)
  }

  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)

  return httpServer
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href

if (isDirectExecution) {
  startServer().catch((error) => {
    console.error(`Server startup failed: ${error?.message || 'Unknown error'}`)
    process.exit(1)
  })
}
