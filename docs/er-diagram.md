# Database Design and ER Diagram - IMovies

## 1. Introduction

IMovies uses MongoDB Atlas with Mongoose ODM to store application data across nine collections: `Users`, `Movies`, `Theaters`, `Shows`, `Seats`, `Bookings`, `Payments`, `Reviews`, and `Favorites`.

The schema balances normalization and embedding for typical query patterns:
- Frequently queried entities with independent lifecycles (`Users`, `Movies`, `Theaters`, `Shows`, `Seats`, `Bookings`, `Payments`, `Reviews`, `Favorites`) are stored as separate collections linked by `ObjectId` references.
- Screen configurations and base seat templates are embedded inside `Theaters` because they belong strictly to a single theater and rarely change independently.
- Monetary values (`price`, `ticketPrices`, `totalAmount`, `amount`) are stored as integers in **paise** (1 INR = 100 paise) to avoid floating-point rounding errors.
- Show timings (`startTime`, `endTime`) are stored as `Date` values (UTC) in MongoDB and formatted into the user's local timezone in the frontend.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS {
        ObjectId _id PK
        String name
        String email UK
        String phone
        String passwordHash
        String role
        Date createdAt
        Date updatedAt
    }

    MOVIES {
        ObjectId _id PK
        String title
        String description
        Array genre
        Array language
        Number duration
        Array cast
        String director
        String certification
        Date releaseDate
        String posterUrl
        String trailerUrl
        Date createdAt
    }

    THEATERS {
        ObjectId _id PK
        String name
        Object location
        Array screens
        Date createdAt
    }

    SHOWS {
        ObjectId _id PK
        ObjectId movieId FK
        ObjectId theaterId FK
        Number screenNumber
        Date startTime
        Date endTime
        Object ticketPrices
        String status
    }

    SEATS {
        ObjectId _id PK
        ObjectId showId FK
        String seatNumber
        String category
        Number price
        String status
        ObjectId lockedBy FK
        Date lockExpiresAt
        ObjectId bookingId FK
    }

    BOOKINGS {
        ObjectId _id PK
        ObjectId userId FK
        ObjectId showId FK
        Array seatIds FK
        String bookingReference UK
        Number totalAmount
        String status
        String paymentStatus
        Date createdAt
        Date updatedAt
    }

    PAYMENTS {
        ObjectId _id PK
        ObjectId bookingId FK
        String gatewayOrderId UK
        String gatewayPaymentId
        Number amount
        String currency
        String paymentMethod
        String status
        Date paidAt
        Date createdAt
    }

    REVIEWS {
        ObjectId _id PK
        ObjectId userId FK
        ObjectId movieId FK
        Number rating
        String comment
        Date createdAt
        Date updatedAt
    }

    FAVORITES {
        ObjectId _id PK
        ObjectId userId FK
        ObjectId movieId FK
        Date createdAt
    }

    USERS ||--o{ BOOKINGS : "places"
    USERS ||--o{ REVIEWS : "writes"
    USERS ||--o{ FAVORITES : "saves"
    USERS ||--o{ SEATS : "temporarily locks"
    MOVIES ||--o{ SHOWS : "scheduled in"
    MOVIES ||--o{ REVIEWS : "receives"
    MOVIES ||--o{ FAVORITES : "added to"
    THEATERS ||--o{ SHOWS : "hosts"
    SHOWS ||--|{ SEATS : "contains"
    SHOWS ||--o{ BOOKINGS : "booked for"
    BOOKINGS ||--|{ SEATS : "reserves"
    BOOKINGS ||--o{ PAYMENTS : "attempted via"
```

---

## 3. Collection Schemas

### 3.1 Users
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `name` | `String` | Required, trimmed |
| `email` | `String` | Required, lowercase, unique |
| `phone` | `String` | Optional or required depending on registration flow, trimmed |
| `passwordHash` | `String` | Required, `bcryptjs` hash (never plain text) |
| `role` | `String` | Enum: `"user"`, `"admin"` (default `"user"`) |
| `createdAt` | `Date` | Managed by Mongoose `timestamps` |
| `updatedAt` | `Date` | Managed by Mongoose `timestamps` |

### 3.2 Movies
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `title` | `String` | Required, trimmed |
| `description` | `String` | Required |
| `genre` | `[String]` | Non-empty array (e.g., `["Action", "Sci-Fi"]`) |
| `language` | `[String]` | Non-empty array (e.g., `["English", "Hindi"]`) |
| `duration` | `Number` | Required, duration in minutes (`> 0`) |
| `cast` | `[String]` | List of main cast members |
| `director` | `String` | Required |
| `certification` | `String` | E.g., `"U"`, `"UA"`, `"A"` |
| `releaseDate` | `Date` | Required |
| `posterUrl` | `String` | Valid URL to poster image |
| `trailerUrl` | `String` | Optional URL to trailer |
| `createdAt` | `Date` | Creation timestamp |

### 3.3 Theaters
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `name` | `String` | Required, trimmed |
| `location` | `Object` | `{ address, city, state, pincode }` |
| `screens` | `[Object]` | Embedded array: `{ screenNumber, name, totalSeats, seatLayout }` (rows, columns, seat categories) |
| `createdAt` | `Date` | Creation timestamp |

### 3.4 Shows
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `movieId` | `ObjectId` | Ref `Movies`, required |
| `theaterId` | `ObjectId` | Ref `Theaters`, required |
| `screenNumber` | `Number` | Required, matches a screen in the referenced theater |
| `startTime` | `Date` | Required, stored in UTC |
| `endTime` | `Date` | Required, stored in UTC (`endTime > startTime`) |
| `ticketPrices` | `Object` | Category-to-price map in paise (e.g., `{ regular: 15000, premium: 25000, recliner: 40000 }`) |
| `status` | `String` | Enum: `"scheduled"`, `"cancelled"`, `"completed"` |

### 3.5 Seats
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `showId` | `ObjectId` | Ref `Shows`, required |
| `seatNumber` | `String` | Required (e.g., `"A1"`, `"B4"`) |
| `category` | `String` | E.g., `"regular"`, `"premium"`, `"recliner"` |
| `price` | `Number` | Integer in paise (`>= 0`) |
| `status` | `String` | Enum: `"available"`, `"locked"`, `"booked"` (default `"available"`) |
| `lockedBy` | `ObjectId` | Ref `Users`, nullable (`null` when available) |
| `lockExpiresAt` | `Date` | Nullable; timestamp when temporary lock expires |
| `bookingId` | `ObjectId` | Ref `Bookings`, nullable (`null` until confirmed/assigned) |

### 3.6 Bookings
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `userId` | `ObjectId` | Ref `Users`, required |
| `showId` | `ObjectId` | Ref `Shows`, required |
| `seatIds` | `[ObjectId]` | Ref `Seats`, non-empty array |
| `bookingReference` | `String` | Required, unique human-readable code (e.g., `"IMV-20261202-4821"`) |
| `totalAmount` | `Number` | Integer in paise (`> 0`), computed server-side from `Seats.price` |
| `status` | `String` | Enum: `"pending"`, `"confirmed"`, `"cancelled"`, `"expired"` |
| `paymentStatus` | `String` | Enum: `"pending"`, `"paid"`, `"failed"`, `"refunded"` |
| `createdAt` | `Date` | Managed by Mongoose `timestamps` |
| `updatedAt` | `Date` | Managed by Mongoose `timestamps` |

### 3.7 Payments
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `bookingId` | `ObjectId` | Ref `Bookings`, required |
| `gatewayOrderId` | `String` | Required, unique Razorpay order ID |
| `gatewayPaymentId` | `String` | Nullable until payment completes; unique when present |
| `amount` | `Number` | Integer in paise (`> 0`) |
| `currency` | `String` | Default `"INR"` |
| `paymentMethod` | `String` | E.g., `"card"`, `"upi"`, `"netbanking"` (populated from gateway response) |
| `status` | `String` | Enum: `"created"`, `"success"`, `"failed"`, `"refund_pending"`, `"refunded"` |
| `paidAt` | `Date` | Nullable, set upon verified payment |
| `gatewayRefundId` | `String` | Nullable; Razorpay refund identifier when a refund is processed |
| `refundedAt` | `Date` | Nullable; timestamp when gateway confirmed refund completion |
| `requiresReconciliation` | `Boolean` | Default `false`; flags delayed or duplicate captured payments needing reconciliation |
| `reconciliationNote` | `String` | Nullable; concise reason for failure, refund, or reconciliation state |
| `createdAt` | `Date` | Creation timestamp |

### 3.8 Reviews
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `userId` | `ObjectId` | Ref `Users`, required |
| `movieId` | `ObjectId` | Ref `Movies`, required |
| `rating` | `Number` | Integer, required, min `1`, max `5` |
| `comment` | `String` | Optional, trimmed, max length (e.g., 1000 chars) |
| `createdAt` | `Date` | Managed by Mongoose `timestamps` |
| `updatedAt` | `Date` | Managed by Mongoose `timestamps` |

### 3.9 Favorites
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `userId` | `ObjectId` | Ref `Users`, required |
| `movieId` | `ObjectId` | Ref `Movies`, required |
| `createdAt` | `Date` | Creation timestamp |

---

## 4. Relationships and Cardinalities

- **Users to Bookings (`1 : 0..N`):** A user can place zero or more bookings; each booking belongs to one user via `Bookings.userId`.
- **Movies to Shows (`1 : 0..N`):** A movie can be scheduled in multiple shows; each show references one movie via `Shows.movieId`.
- **Theaters to Shows (`1 : 0..N`):** A theater can host multiple shows across its screens; each show references one theater via `Shows.theaterId` and `screenNumber`.
- **Shows to Seats (`1 : 1..N`):** A show initializes and owns multiple seat documents; each seat belongs to one show via `Seats.showId`.
- **Shows to Bookings (`1 : 0..N`):** A show can have multiple bookings; each booking references one show via `Bookings.showId`.
- **Bookings to Seats (`1 : 1..N`):** A booking reserves one or more seats via `Bookings.seatIds`, and confirmed/pending seats point back via `Seats.bookingId`.
- **Bookings to Payments (`1 : 0..N`):** A booking can have multiple payment attempts (for retries after failure), with at most one successful or refunded payment (`"success"`, `"refund_pending"`, or `"refunded"`) per booking.
- **Users to Reviews (`1 : 0..N`):** A user can write multiple reviews across different movies.
- **Movies to Reviews (`1 : 0..N`):** A movie can receive reviews from many users.
- **Users to Movies via Favorites (`M : N`):** Implemented through the `Favorites` junction collection so each user can bookmark many movies and each movie can be favorited by many users.

---

## 5. Indexes and Validation Rules

### Key Indexes
| Collection | Index | Type | Purpose |
| :--- | :--- | :--- | :--- |
| `Users` | `{ email: 1 }` | Unique | Prevents duplicate accounts and speeds up login |
| `Seats` | `{ showId: 1, seatNumber: 1 }` | Compound Unique | Prevents duplicate seat entries per show and speeds up seat map queries |
| `Seats` | `{ status: 1, lockExpiresAt: 1 }` | Compound | Speeds up releasing expired seat locks |
| `Shows` | `{ theaterId: 1, screenNumber: 1, startTime: 1 }` | Compound | Supports show schedule lookup and overlap checks |
| `Shows` | `{ movieId: 1, startTime: 1 }` | Compound | Speeds up movie showtime filtering |
| `Bookings` | `{ bookingReference: 1 }` | Unique | Guarantees unique ticket reference codes |
| `Bookings` | `{ userId: 1, createdAt: -1 }` | Compound | Speeds up user booking history sorted by newest |
| `Payments` | `{ gatewayOrderId: 1 }` | Unique | Ensures idempotent lookup of Razorpay orders |
| `Payments` | `{ gatewayPaymentId: 1 }` | Unique (sparse) | Prevents recording the same gateway payment twice |
| `Payments` | `{ bookingId: 1 }` | Partial Unique (`status` in `["success", "refund_pending", "refunded"]`) | Enforces at most one settled/refunded payment per booking, preventing duplicate successful payments even after a refund |
| `Reviews` | `{ userId: 1, movieId: 1 }` | Compound Unique | Restricts each user to one review per movie |
| `Favorites` | `{ userId: 1, movieId: 1 }` | Compound Unique | Prevents duplicate favorite entries for the same movie |

### Validation Rules
- **Credentials:** `Users.passwordHash` stores only the salted `bcryptjs` hash; plain-text passwords are never persisted.
- **Review Rating:** `Reviews.rating` is validated between `1` and `5` (`min: 1, max: 5`).
- **Monetary Values:** All prices and totals are validated as non-negative integers representing paise.
- **Show Overlap Prevention:** Before creating or updating a show with `status: "scheduled"`, the service checks existing scheduled shows for the same `theaterId` and `screenNumber` to reject any time overlap (`existing.startTime < newEndTime && existing.endTime > newStartTime`).
- **Expired Seat Locks:** A MongoDB TTL index is **not** placed on `Seats`, because a TTL index deletes the entire document when `lockExpiresAt` passes. Instead, expired locks are released by resetting `status` to `"available"`, `lockedBy` to `null`, `lockExpiresAt` to `null`, and `bookingId` to `null`.
- **Valid Payment Status Transitions:** `Payments.status` transitions strictly along valid paths:
  - `created` → `success` (server-verified payment while seat lock and pending booking remain valid)
  - `created` → `failed` (gateway failure, aborted checkout, or signature mismatch)
  - `created` → `refund_pending` (delayed gateway payment received after lock expiry or seat reallocation)
  - `success` → `refund_pending` (refund initiated when an eligible paid booking is cancelled)
  - `refund_pending` → `refunded` (completed **only** after confirmed by the payment gateway; `Bookings.paymentStatus` updates to `"refunded"` at this point)

---

## 6. Data Consistency Across Seats, Bookings, and Payments

1. **Atomic Seat Locking:** When a user selects seats, the backend executes an atomic update (or multi-document transaction across all selected seats) matching seats where `showId` matches and either `status === "available"` or `(status === "locked" && lockExpiresAt <= now)`. If fewer than the requested count of seats match, the operation aborts so two users can never lock the same seat concurrently.
2. **Pending Booking & Order Creation:** Once seats are locked (`lockExpiresAt = now + lockWindow`), a `Bookings` document is created with `status: "pending"`, `paymentStatus: "pending"`, and a server-calculated `totalAmount`. A Razorpay order is created and logged in `Payments` (`status: "created"`).
3. **Payment Retries, Delayed Callbacks, and Idempotency:** If a payment attempt fails (`status: "failed"`), the user can retry while the booking and seat lock remain valid, creating a new `Payments` attempt (`status: "created"`) linked to the same `bookingId`. Idempotency is enforced via unique `gatewayOrderId` and `gatewayPaymentId` indexes, the partial unique index across `["success", "refund_pending", "refunded"]` (which prevents duplicate successful payments both concurrently and after a refund), and conditional status checks. If a delayed payment arrives after lock expiry and seats were already allocated to another booking, the backend never overwrites those seats and transitions that payment to `"refund_pending"` (setting `requiresReconciliation: true`). If an additional captured payment arrives for a booking that already has a settled payment, the existing accepted payment is preserved and the duplicate capture is recorded with `requiresReconciliation: true` and `reconciliationNote` without violating the single-settled-payment index.
4. **Atomic Confirmation, Cancellation, and Refunds:**
   - **On Verified Payment:** Inside a MongoDB transaction, `Payments.status` becomes `"success"`, `Bookings.status` becomes `"confirmed"` (`paymentStatus: "paid"`), and all linked `Seats` transition from `"locked"` to `"booked"` (`lockExpiresAt: null`).
   - **On Expiry or Cancellation:** A scheduled sweep or on-demand check resets expired locked seats (`status: "available"`, clearing `lockedBy`, `lockExpiresAt`, `bookingId`) and marks pending bookings as `"expired"`. User cancellations of paid bookings update `Bookings.status` to `"cancelled"`, release the seats inside a transaction, emit a Socket.io update for the show room, and set `Payments.status` to `"refund_pending"` (Phase 1 tracks refund initiation; Phase 2 automates gateway refund confirmation to mark `Payments.status` and `Bookings.paymentStatus` as `"refunded"`). Refunds are idempotent and transition from `"refund_pending"` to `"refunded"` only after gateway confirmation.

---

## 7. Single Users Collection for Customers and Admins

Administrators are stored in the same `Users` collection with `role: "admin"` rather than in a separate `Admins` collection.

- Both customers and admins share the same authentication attributes (`name`, `email`, `phone`, `passwordHash`, timestamps) and login flow.
- Role-based access control (RBAC) middleware inspects `req.user.role` from the verified JWT to guard admin-only routes (such as managing movies, theaters, and shows).
- Avoiding a second collection removes duplicate authentication logic, keeps email uniqueness simple across all accounts, and ensures `lockedBy` or `userId` references remain uniform.
