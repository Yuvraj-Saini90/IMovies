export function notFound(req, res) {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  })
}

// Express requires four arguments to recognize error-handling middleware
export function errorHandler(err, req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Malformed JSON request body' })
  }

  if (err?.name === 'ValidationError') {
    const firstError = Object.values(err.errors || {})[0]
    return res.status(400).json({
      message: firstError?.message || 'Validation error',
    })
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid identifier format' })
  }

  if (err?.code === 11000) {
    return res.status(409).json({ message: 'Duplicate record violates uniqueness constraint' })
  }

  if (err?.name === 'MongoNetworkError' || err?.name === 'MongoServerSelectionError') {
    return res.status(503).json({ message: 'Database service unavailable' })
  }

  const statusCode = err?.statusCode || err?.status || 500

  if (statusCode === 503) {
    return res.status(503).json({ message: err.message || 'Service unavailable' })
  }

  if (statusCode >= 500) {
    console.error(err?.message || 'Internal server error')
    return res.status(500).json({ message: 'Internal server error' })
  }

  return res.status(statusCode).json({
    message: err.message || 'Request error',
  })
}
