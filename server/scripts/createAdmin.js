import dotenv from 'dotenv'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import User from '../models/userModel.js'

dotenv.config()

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token.startsWith('--') && i + 1 < argv.length) {
      args[token.slice(2)] = argv[i + 1]
      i++
    }
  }
  return args
}

async function provisionAdmin() {
  const args = parseArgs(process.argv.slice(2))
  const name = (args.name || process.env.ADMIN_NAME || '').trim()
  const email = (args.email || process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const phone = (args.phone || process.env.ADMIN_PHONE || '').trim()
  const password = args.password || process.env.ADMIN_PASSWORD || ''

  if (!name || !email || !phone || !password) {
    console.error(
      'Usage: node scripts/createAdmin.js --name "<name>" --email "<email>" --phone "<phone>" --password "<password>"'
    )
    console.error('Or provide ADMIN_NAME, ADMIN_EMAIL, ADMIN_PHONE, and ADMIN_PASSWORD environment variables.')
    process.exit(1)
  }

  if (password.length < 8 || password.length > 128 || !password.trim()) {
    console.error('Admin password must be between 8 and 128 characters')
    process.exit(1)
  }

  await connectDB()

  const existing = await User.findOne({ email })
  if (existing) {
    console.error('An account with that email already exists')
    process.exit(1)
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const admin = await User.create({
    name,
    email,
    phone,
    passwordHash,
    role: 'admin',
  })

  console.log(`Admin account created on ${mongoose.connection.name}: ${admin.email} (${admin._id})`)
}

provisionAdmin()
  .catch((error) => {
    console.error(`Admin provisioning failed: ${error?.message || 'Unknown error'}`)
    process.exitCode = 1
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
    }
  })
