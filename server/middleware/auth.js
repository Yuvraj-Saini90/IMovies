import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import User from '../models/userModel.js'

export async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization

  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication token is missing' })
  }

  const token = authHeader.slice(7).trim()
  if (!token) {
    return res.status(401).json({ message: 'Authentication token is missing' })
  }

  const jwtSecret = process.env.JWT_SECRET
  if (!jwtSecret) {
    return next(new Error('JWT_SECRET environment variable is not configured'))
  }

  let decoded
  try {
    decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] })
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Authentication token has expired' })
    }
    return res.status(401).json({ message: 'Invalid authentication token' })
  }

  if (!decoded?.sub || !mongoose.isValidObjectId(decoded.sub)) {
    return res.status(401).json({ message: 'Invalid authentication token' })
  }

  try {
    const user = await User.findById(decoded.sub)
    if (!user) {
      return res.status(401).json({ message: 'Authenticated user no longer exists' })
    }

    req.user = {
      _id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }

    return next()
  } catch (error) {
    return next(error)
  }
}

export function requireRole(...allowedRoles) {
  const permittedRoles = allowedRoles.flat()

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' })
    }

    if (!permittedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied: insufficient permissions' })
    }

    return next()
  }
}
