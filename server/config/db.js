import mongoose from 'mongoose'

function resolveDbName(mongoUri) {
  if (process.env.MONGODB_DB_NAME?.trim()) {
    return process.env.MONGODB_DB_NAME.trim()
  }

  try {
    const parsed = new URL(mongoUri)
    const pathDbName = parsed.pathname.replace(/^\/+/, '')
    return pathDbName || 'imovies'
  } catch {
    return 'imovies'
  }
}

export async function connectDB() {
  const mongoUri = process.env.MONGODB_URI

  if (!mongoUri || !mongoUri.trim()) {
    console.error('MongoDB connection failed: MONGODB_URI environment variable is missing')
    process.exit(1)
  }

  const dbName = resolveDbName(mongoUri)

  try {
    const connection = await mongoose.connect(mongoUri, {
      dbName,
      serverSelectionTimeoutMS: 10000,
    })
    console.log(`MongoDB connected: ${connection.connection.host} (db: ${connection.connection.name})`)
  } catch (error) {
    const safeMessage = (error?.message || 'Unknown database error').replace(
      /mongodb(\+srv)?:\/\/\S+/gi,
      '[REDACTED_URI]'
    )
    console.error(`MongoDB connection failed: ${safeMessage}`)
    process.exit(1)
  }
}
