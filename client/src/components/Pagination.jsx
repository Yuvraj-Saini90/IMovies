export default function Pagination({ page, totalPages, onPageChange }) {
  if (!totalPages || totalPages <= 1) return null

  return (
    <nav aria-label="Pagination" className="d-flex justify-content-center align-items-center gap-2 mt-4">
      <button
        type="button"
        className="btn btn-sm btn-outline-light"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </button>
      <span className="im-muted small px-2">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className="btn btn-sm btn-outline-light"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </nav>
  )
}
