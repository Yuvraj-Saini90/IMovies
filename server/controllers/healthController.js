import mongoose from 'mongoose'

export function getWelcome(req, res) {
  res.status(200).json({ message: 'Welcome to the IMovies API' })
}

export function getHealth(req, res) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      status: 'error',
      message: 'Database connection unavailable',
    })
  }

  return res.status(200).json({ status: 'ok', message: 'IMovies server is running' })
}
