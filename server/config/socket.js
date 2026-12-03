import { Server } from 'socket.io'
import mongoose from 'mongoose'
import Show from '../models/showModel.js'

let ioInstance = null

export function formatPublicSeat(seat) {
  return {
    _id: seat._id,
    showId: seat.showId,
    seatNumber: seat.seatNumber,
    category: seat.category,
    price: seat.price,
    status: seat.status,
    lockExpiresAt: seat.lockExpiresAt,
  }
}

export function initSocket(httpServer, clientOrigin) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: clientOrigin,
    },
  })

  ioInstance.on('connection', (socket) => {
    socket.on('joinShow', async (showId, ack) => {
      try {
        if (!mongoose.isValidObjectId(showId)) {
          const errorPayload = { message: 'Invalid show identifier' }
          socket.emit('seatError', errorPayload)
          if (typeof ack === 'function') ack({ ok: false, ...errorPayload })
          return
        }

        const showExists = await Show.exists({ _id: showId })
        if (!showExists) {
          const errorPayload = { message: 'Show not found' }
          socket.emit('seatError', errorPayload)
          if (typeof ack === 'function') ack({ ok: false, ...errorPayload })
          return
        }

        const room = `show_${showId}`
        await socket.join(room)
        socket.emit('joinedShow', { showId, room })
        if (typeof ack === 'function') ack({ ok: true, showId, room })
      } catch {
        const errorPayload = { message: 'Failed to join show room' }
        socket.emit('seatError', errorPayload)
        if (typeof ack === 'function') ack({ ok: false, ...errorPayload })
      }
    })

    socket.on('leaveShow', async (showId) => {
      if (mongoose.isValidObjectId(showId)) {
        await socket.leave(`show_${showId}`)
      }
    })
  })

  return ioInstance
}

export function emitShowSeatsUpdated(showId, seats) {
  if (!ioInstance || !showId) return
  ioInstance.to(`show_${String(showId)}`).emit('seatsUpdated', {
    showId: String(showId),
    seats: seats.map(formatPublicSeat),
  })
}

export function closeSocket() {
  if (!ioInstance) return Promise.resolve()
  const current = ioInstance
  ioInstance = null
  return new Promise((resolve) => {
    current.close(() => resolve())
  })
}
