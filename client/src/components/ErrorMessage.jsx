import { FaExclamationTriangle } from 'react-icons/fa'

export default function ErrorMessage({ message, onRetry }) {
  if (!message) return null
  return (
    <div className="alert alert-danger d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 my-3" role="alert">
      <div className="d-flex align-items-center gap-2">
        <FaExclamationTriangle aria-hidden="true" className="flex-shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-danger flex-shrink-0" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
