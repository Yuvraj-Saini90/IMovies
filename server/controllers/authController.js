import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User from '../models/userModel.js'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/

export function formatUserResponse(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

export async function register(req, res, next) {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { name, email, phone, password } = req.body

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof phone !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        message: 'Name, email, phone, and password must be valid text values',
      })
    }

    const trimmedName = name.trim()
    const normalizedEmail = email.trim().toLowerCase()
    const trimmedPhone = phone.trim()

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return res.status(400).json({
        message: 'Name must be between 2 and 100 characters',
      })
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address' })
    }

    const digitCount = trimmedPhone.replace(/\D/g, '').length
    if (!PHONE_REGEX.test(trimmedPhone) || digitCount < 7 || digitCount > 15) {
      return res.status(400).json({ message: 'Please provide a valid phone number' })
    }

    if (password.length < 8 || password.length > 128 || !password.trim()) {
      return res.status(400).json({
        message: 'Password must be between 8 and 128 characters',
      })
    }

    const existingUser = await User.findOne({ email: normalizedEmail })
    if (existingUser) {
      return res.status(409).json({ message: 'Email is already registered' })
    }

    const passwordHash = await bcrypt.hash(password, 10)

    // Always enforce the default customer role on public registration
    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      phone: trimmedPhone,
      passwordHash,
      role: 'user',
    })

    return res.status(201).json({
      message: 'User registered successfully',
      user: formatUserResponse(user),
    })
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Email is already registered' })
    }
    return next(error)
  }
}

export async function login(req, res, next) {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    const { email, password } = req.body

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required' })
    }

    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail || !password) {
      return res.status(400).json({ message: 'Email and password are required' })
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash')
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash)
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }

    const jwtSecret = process.env.JWT_SECRET
    if (!jwtSecret) {
      return next(new Error('JWT_SECRET environment variable is not configured'))
    }

    const expiresIn = process.env.JWT_EXPIRES_IN || '1h'
    const token = jwt.sign(
      {
        sub: user._id.toString(),
        role: user.role,
      },
      jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn,
      }
    )

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: formatUserResponse(user),
    })
  } catch (error) {
    return next(error)
  }
}

export function getCurrentUser(req, res) {
  return res.status(200).json({
    user: formatUserResponse(req.user),
  })
}

export function logout(req, res) {
  // Stateless JWTs cannot be invalidated server-side without a token revocation store
  return res.status(200).json({
    message: 'Logout acknowledged. Discard the JWT on the client.',
    stateless: true,
    note: 'Stateless JWT authentication is used; issued tokens remain valid until they expire unless discarded by the client.',
  })
}
