export default function Loader({ message = 'Loading...' }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center py-5 text-center" role="status" aria-live="polite">
      <div className="spinner-border text-danger mb-3" aria-hidden="true" />
      <p className="im-muted mb-0">{message}</p>
    </div>
  )
}
