import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 5000
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173'

app.use(
  cors({
    origin: CLIENT_URL,
  })
)
app.use(express.json())

app.get('/', (req, res) => {
  res.status(200).json({ message: 'Welcome to the IMovies API' })
})

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'IMovies server is running' })
})

app.listen(PORT, () => {
  console.log(`IMovies server running on port ${PORT}`)
})
