export function getWelcome(req, res) {
  res.status(200).json({ message: 'Welcome to the IMovies API' })
}

export function getHealth(req, res) {
  res.status(200).json({ status: 'ok', message: 'IMovies server is running' })
}
