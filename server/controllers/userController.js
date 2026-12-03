import User from '../models/userModel.js'
import { formatUserResponse } from './authController.js'
import { isPlainObject } from '../middleware/validate.js'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/

export function getProfile(req, res) {
  return res.status(200).json({
    user: formatUserResponse(req.user),
  })
}

export async function updateProfile(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload' })
    }

    if ('role' in req.body || 'passwordHash' in req.body || 'password' in req.body) {
      return res.status(400).json({
        message: 'Privileged or password fields cannot be updated through this endpoint',
      })
    }

    const updates = {}

    if ('name' in req.body) {
      if (typeof req.body.name !== 'string') {
        return res.status(400).json({ message: 'Name must be a valid string' })
      }
      const trimmedName = req.body.name.trim()
      if (trimmedName.length < 2 || trimmedName.length > 100) {
        return res.status(400).json({ message: 'Name must be between 2 and 100 characters' })
      }
      updates.name = trimmedName
    }

    if ('email' in req.body) {
      if (typeof req.body.email !== 'string') {
        return res.status(400).json({ message: 'Email must be a valid string' })
      }
      const normalizedEmail = req.body.email.trim().toLowerCase()
      if (!EMAIL_REGEX.test(normalizedEmail)) {
        return res.status(400).json({ message: 'Please provide a valid email address' })
      }
      const existing = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: req.user._id },
      })
      if (existing) {
        return res.status(409).json({ message: 'Email is already registered' })
      }
      updates.email = normalizedEmail
    }

    if ('phone' in req.body) {
      if (typeof req.body.phone !== 'string') {
        return res.status(400).json({ message: 'Phone must be a valid string' })
      }
      const trimmedPhone = req.body.phone.trim()
      const digitCount = trimmedPhone.replace(/\D/g, '').length
      if (!PHONE_REGEX.test(trimmedPhone) || digitCount < 7 || digitCount > 15) {
        return res.status(400).json({ message: 'Please provide a valid phone number' })
      }
      updates.phone = trimmedPhone
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'Provide at least one updatable field (name, email, or phone)',
      })
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    )

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' })
    }

    return res.status(200).json({
      message: 'Profile updated successfully',
      user: formatUserResponse(updatedUser),
    })
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Email is already registered' })
    }
    return next(error)
  }
}
