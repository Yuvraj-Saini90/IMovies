import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { FaBars, FaFilm, FaTimes } from 'react-icons/fa'
import { useAuth } from '../context/AuthContext.jsx'

export default function Header() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = async () => {
    setMenuOpen(false)
    await logout()
    navigate('/login')
  }

  return (
    <header className="im-navbar sticky-top no-print">
      <nav className="navbar navbar-expand-lg navbar-dark container py-2" aria-label="Primary navigation">
        <Link className="navbar-brand d-flex align-items-center gap-2 im-brand" to="/" onClick={() => setMenuOpen(false)}>
          <span className="im-brand-mark" aria-hidden="true">
            <FaFilm size={15} />
          </span>
          <span>IMovies</span>
        </Link>

        <button
          type="button"
          className="navbar-toggler border-secondary"
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <FaTimes aria-hidden="true" /> : <FaBars aria-hidden="true" />}
        </button>

        <div className={`collapse navbar-collapse ${menuOpen ? 'show' : ''}`}>
          <ul className="navbar-nav me-auto mb-2 mb-lg-0 gap-lg-1 mt-2 mt-lg-0">
            <li className="nav-item">
              <NavLink className="nav-link im-nav-link" to="/" end onClick={() => setMenuOpen(false)}>
                Home
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink className="nav-link im-nav-link" to="/movies" onClick={() => setMenuOpen(false)}>
                Movies
              </NavLink>
            </li>
            {isAuthenticated && (
              <>
                <li className="nav-item">
                  <NavLink className="nav-link im-nav-link" to="/bookings" onClick={() => setMenuOpen(false)}>
                    My Bookings
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink className="nav-link im-nav-link" to="/favorites" onClick={() => setMenuOpen(false)}>
                    Watchlist
                  </NavLink>
                </li>
              </>
            )}
            {isAdmin && (
              <li className="nav-item">
                <NavLink className="nav-link im-nav-link text-warning" to="/admin" onClick={() => setMenuOpen(false)}>
                  Admin Dashboard
                </NavLink>
              </li>
            )}
          </ul>

          <div className="d-flex flex-column flex-lg-row align-items-lg-center gap-2">
            {isAuthenticated ? (
              <>
                <NavLink
                  className="im-nav-link text-decoration-none"
                  to="/profile"
                  onClick={() => setMenuOpen(false)}
                >
                  {user.name}
                </NavLink>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  className="btn btn-sm btn-outline-light"
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                >
                  Login
                </Link>
                <Link
                  className="btn btn-sm im-btn-primary"
                  to="/register"
                  onClick={() => setMenuOpen(false)}
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>
    </header>
  )
}
