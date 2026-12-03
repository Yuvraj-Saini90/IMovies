import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="im-footer py-4 mt-auto no-print">
      <div className="container d-flex flex-column flex-md-row align-items-center justify-content-between gap-3 small">
        <div>
          <strong className="text-light">IMovies</strong> — Demonstration platform featuring fictional movies and cinemas (no real bookings or live payments).
        </div>
        <div className="d-flex flex-wrap gap-3">
          <Link to="/" className="im-muted">
            Home
          </Link>
          <Link to="/movies" className="im-muted">
            Movies
          </Link>
          <Link to="/bookings" className="im-muted">
            My Bookings
          </Link>
          <Link to="/favorites" className="im-muted">
            Watchlist
          </Link>
        </div>
      </div>
    </footer>
  )
}
