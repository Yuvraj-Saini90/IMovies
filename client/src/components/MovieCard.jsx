import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FaClock, FaHeart, FaRegHeart, FaStar } from 'react-icons/fa'
import posterFallback from '../assets/poster-fallback.svg'
import { formatDuration, getReleaseStatus } from '../utils/formatters.js'
import { resolveMoviePoster } from '../utils/posters.js'

export default function MovieCard({
  movie,
  isFavorite = false,
  favoriteBusy = false,
  onToggleFavorite,
}) {
  const [failedUrl, setFailedUrl] = useState('')
  const resolvedPoster = resolveMoviePoster(movie)
  const imgSrc = failedUrl === resolvedPoster ? posterFallback : resolvedPoster
  const releaseStatus = getReleaseStatus(movie.releaseDate)

  return (
    <article className="im-movie-card h-100 d-flex flex-column">
      <div className="im-poster-wrap">
        <Link to={`/movies/${movie._id}`} className="d-block h-100">
          <img
            src={imgSrc}
            alt={`${movie.title} poster`}
            className="im-poster-img"
            loading="lazy"
            onError={() => {
              if (imgSrc !== posterFallback) {
                setFailedUrl(resolvedPoster)
              }
            }}
          />
        </Link>

        {releaseStatus && (
          <span
            className={`badge position-absolute top-0 start-0 m-2 ${
              releaseStatus === 'Upcoming' ? 'bg-warning text-dark' : 'bg-danger'
            }`}
          >
            {releaseStatus}
          </span>
        )}

        {onToggleFavorite && (
          <button
            type="button"
            className="btn btn-sm btn-dark position-absolute top-0 end-0 m-2 rounded-circle d-inline-flex align-items-center justify-content-center"
            style={{ width: '34px', height: '34px' }}
            aria-label={isFavorite ? `Remove ${movie.title} from favorites` : `Add ${movie.title} to favorites`}
            disabled={favoriteBusy}
            onClick={() => onToggleFavorite(movie._id)}
          >
            {isFavorite ? (
              <FaHeart className="text-danger" aria-hidden="true" />
            ) : (
              <FaRegHeart aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <div className="p-3 d-flex flex-column flex-grow-1">
        <div className="d-flex align-items-start justify-content-between gap-2 mb-1">
          <h3 className="h6 mb-0">
            <Link to={`/movies/${movie._id}`} className="text-light text-decoration-none">
              {movie.title}
            </Link>
          </h3>
          {movie.certification && (
            <span className="badge im-badge-genre flex-shrink-0">{movie.certification}</span>
          )}
        </div>

        <p className="im-muted small mb-2">
          {(movie.genre || []).join(', ')}
          {movie.language?.length ? ` • ${movie.language.join(', ')}` : ''}
        </p>

        <div className="d-flex align-items-center justify-content-between small im-muted mb-3">
          <span className="d-inline-flex align-items-center gap-1">
            <FaClock aria-hidden="true" />
            {formatDuration(movie.duration)}
          </span>
          {movie.averageRating !== null && movie.averageRating !== undefined ? (
            <span className="d-inline-flex align-items-center gap-1 text-warning">
              <FaStar aria-hidden="true" />
              {movie.averageRating} ({movie.reviewCount})
            </span>
          ) : (
            <span>No ratings yet</span>
          )}
        </div>

        <div className="mt-auto d-grid">
          <Link to={`/movies/${movie._id}`} className="btn btn-sm im-btn-primary">
            View Details &amp; Shows
          </Link>
        </div>
      </div>
    </article>
  )
}
