import { FaCheck, FaLock, FaTimes } from 'react-icons/fa'
import { formatCurrencyPaise } from '../utils/formatters.js'

function parseSeatRowAndCol(seatNumber) {
  const match = /^([A-Z]+)(\d+)$/i.exec(String(seatNumber || '').trim())
  if (!match) return { row: 'Other', col: 0 }
  return { row: match[1].toUpperCase(), col: Number.parseInt(match[2], 10) }
}

export default function SeatLayout({ seats = [], selectedSeatIds = [], onToggleSeat }) {
  const selectedSet = new Set(selectedSeatIds.map(String))

  const rowsMap = new Map()
  for (const seat of seats) {
    const { row } = parseSeatRowAndCol(seat.seatNumber)
    if (!rowsMap.has(row)) rowsMap.set(row, [])
    rowsMap.get(row).push(seat)
  }

  const orderedRows = [...rowsMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([row, rowSeats]) => ({
      row,
      seats: [...rowSeats].sort(
        (a, b) => parseSeatRowAndCol(a.seatNumber).col - parseSeatRowAndCol(b.seatNumber).col
      ),
    }))

  const categoryPrices = []
  const seenCategories = new Set()
  for (const seat of seats) {
    if (!seenCategories.has(seat.category)) {
      seenCategories.add(seat.category)
      categoryPrices.push({ category: seat.category, price: seat.price })
    }
  }

  return (
    <div className="im-card p-3 p-md-4">
      <div className="im-screen-bar">Screen This Way</div>

      {categoryPrices.length > 0 && (
        <div className="d-flex flex-wrap justify-content-center gap-3 mb-3 small">
          {categoryPrices.map((item) => (
            <span key={item.category} className="badge im-badge-genre px-3 py-2 text-capitalize">
              {item.category}: {formatCurrencyPaise(item.price)}
            </span>
          ))}
        </div>
      )}

      <div className="d-flex flex-column gap-3 my-3">
        {orderedRows.map(({ row, seats: rowSeats }) => (
          <div key={row} className="d-flex align-items-center justify-content-center gap-2 flex-wrap">
            <span className="im-muted small fw-semibold" style={{ minWidth: '28px' }}>
              {row}
            </span>
            <div className="im-seat-grid">
              {rowSeats.map((seat) => {
                const isSelected = selectedSet.has(String(seat._id))
                const stateClass = isSelected ? 'selected' : seat.status
                const isDisabled = seat.status !== 'available'

                return (
                  <button
                    key={seat._id}
                    type="button"
                    className={`im-seat-btn ${stateClass}`}
                    disabled={isDisabled}
                    aria-pressed={isSelected}
                    aria-label={`Seat ${seat.seatNumber}, ${seat.category}, ${formatCurrencyPaise(
                      seat.price
                    )}, ${isSelected ? 'selected' : seat.status}`}
                    onClick={() => onToggleSeat(seat)}
                  >
                    <span>{seat.seatNumber}</span>
                    <span className="small" aria-hidden="true">
                      {isSelected ? (
                        <FaCheck size={10} />
                      ) : seat.status === 'locked' ? (
                        <FaLock size={10} />
                      ) : seat.status === 'booked' ? (
                        <FaTimes size={10} />
                      ) : (
                        seat.category.slice(0, 3).toUpperCase()
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="d-flex flex-wrap justify-content-center gap-3 pt-3 mt-3 border-top border-secondary small">
        <span className="d-inline-flex align-items-center gap-2">
          <span className="im-seat-btn available" style={{ minWidth: '30px', minHeight: '26px', pointerEvents: 'none' }} aria-hidden="true">
            A1
          </span>
          Available
        </span>
        <span className="d-inline-flex align-items-center gap-2">
          <span className="im-seat-btn selected" style={{ minWidth: '30px', minHeight: '26px', pointerEvents: 'none' }} aria-hidden="true">
            <FaCheck size={10} />
          </span>
          Selected
        </span>
        <span className="d-inline-flex align-items-center gap-2">
          <span className="im-seat-btn locked" style={{ minWidth: '30px', minHeight: '26px', pointerEvents: 'none' }} aria-hidden="true">
            <FaLock size={10} />
          </span>
          Locked
        </span>
        <span className="d-inline-flex align-items-center gap-2">
          <span className="im-seat-btn booked" style={{ minWidth: '30px', minHeight: '26px', pointerEvents: 'none' }} aria-hidden="true">
            <FaTimes size={10} />
          </span>
          Booked
        </span>
      </div>
    </div>
  )
}
