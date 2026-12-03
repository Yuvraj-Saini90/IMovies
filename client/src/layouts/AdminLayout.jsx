import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  FaBars,
  FaBuilding,
  FaCalendarAlt,
  FaChartBar,
  FaComments,
  FaCreditCard,
  FaFilm,
  FaSignOutAlt,
  FaTicketAlt,
  FaTimes,
  FaUsers,
} from 'react-icons/fa'
import { useAuth } from '../context/AuthContext.jsx'

const ADMIN_LINKS = [
  { to: '/admin', label: 'Dashboard', icon: FaChartBar, end: true },
  { to: '/admin/movies', label: 'Movies', icon: FaFilm },
  { to: '/admin/theaters', label: 'Theaters & Screens', icon: FaBuilding },
  { to: '/admin/shows', label: 'Shows', icon: FaCalendarAlt },
  { to: '/admin/bookings', label: 'Bookings', icon: FaTicketAlt },
  { to: '/admin/users', label: 'Users', icon: FaUsers },
  { to: '/admin/payments', label: 'Payments', icon: FaCreditCard },
  { to: '/admin/reviews', label: 'Reviews', icon: FaComments },
]

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-vh-100 d-flex flex-column">
      <header className="im-navbar px-3 py-2 d-flex align-items-center justify-content-between">
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-light d-lg-none"
            aria-label="Toggle admin menu"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((prev) => !prev)}
          >
            {sidebarOpen ? <FaTimes aria-hidden="true" /> : <FaBars aria-hidden="true" />}
          </button>
          <Link to="/admin" className="im-brand text-decoration-none d-flex align-items-center gap-2">
            <span className="im-brand-mark" aria-hidden="true">
              <FaFilm size={14} />
            </span>
            <span>IMovies Admin</span>
          </Link>
        </div>

        <div className="d-flex align-items-center gap-2 small">
          <span className="im-muted d-none d-sm-inline">{user?.name}</span>
          <Link to="/" className="btn btn-sm btn-outline-light">
            Storefront
          </Link>
          <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={handleLogout}>
            <FaSignOutAlt aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <div className="container-fluid flex-grow-1">
        <div className="row">
          <aside
            className={`col-lg-3 col-xl-2 im-admin-sidebar p-3 ${
              sidebarOpen ? 'd-block' : 'd-none d-lg-block'
            }`}
          >
            <nav aria-label="Administrator navigation" className="d-flex flex-column gap-1">
              {ADMIN_LINKS.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className="im-nav-link d-flex align-items-center gap-2 text-decoration-none"
                    onClick={() => setSidebarOpen(false)}
                  >
                    <Icon aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
          </aside>

          <main className="col-lg-9 col-xl-10 p-3 p-md-4">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}
