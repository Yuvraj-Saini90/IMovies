import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="im-card p-4 p-md-5 text-center my-4 mx-auto" style={{ maxWidth: '520px' }}>
      <h1 className="display-5 fw-bold text-danger mb-2">404</h1>
      <h2 className="h4 mb-2">Page Not Found</h2>
      <p className="im-muted mb-4">
        The page you requested does not exist or may have been moved.
      </p>
      <div className="d-flex justify-content-center gap-2">
        <Link to="/" className="btn im-btn-primary">
          Go to Home
        </Link>
        <Link to="/movies" className="btn btn-outline-light">
          Browse Movies
        </Link>
      </div>
    </div>
  )
}
