# API Reference - IMovies

This document lists the implemented backend REST endpoints and Socket.io events for **IMovies**.

**Implementation Status Overview:**
- **Implemented & Live DB-Tested:** Health, Authentication, User Profile, Movies, Theaters, Shows, Real-Time Seats, Bookings, Favorites, Reviews, Admin APIs, and Socket.io room broadcasts (tested against `imovies_test`).
- **Implemented & Mock-Tested (Live Gateway Pending):** Razorpay Test Mode order creation, signature verification, refunds, and webhook verification (tested using a controlled mock gateway; live Razorpay API calls require `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`).
- **Pending:** Full React frontend pages, email/SMS notification service, and UI booking rescheduling workflow.

---

## Core Concepts

- **Authentication:** Protected endpoints expect `Authorization: Bearer <jwt_token>`. Public registration always assigns `role: "user"`. Logout (`POST /api/auth/logout`) is stateless; clients must discard the token.
- **Movie Browsing & Ratings:** `GET /api/movies` supports title search, genre/language/release-date/location filters, rating filtering, sorting, and pagination. Average ratings are aggregated from `Reviews` with no synthetic defaults.
- **Monetary Values & Timestamps:** All prices and payment amounts use integer **paise** (1 INR = 100 paise). Timestamps use UTC ISO-8601 `Date` values.
- **Seat Locking & Transactions:** Locking seats (`POST /api/seats/lock`) and creating pending bookings (`POST /api/bookings`) use atomic conditional updates inside MongoDB transactions with `lockExpiresAt` (default 5 minutes via `SEAT_LOCK_MINUTES`). Expired locks reset persistent `Seats` documents back to `"available"` without deleting them.
- **Payment Verification:** `POST /api/payments/verify` verifies the HMAC-SHA256 signature and gateway capture status before confirming `Bookings` and `Seats` inside a transaction. Delayed payments arriving after lock expiration or seat reallocation never overwrite another user's seats and transition to `"refund_pending"`. Refunds become `"refunded"` only after gateway confirmation.
- **Real-Time Updates:** Socket.io clients subscribe to `show_<showId>` rooms via `joinShow` and receive `seatsUpdated` events containing public seat availability (`_id`, `showId`, `seatNumber`, `category`, `price`, `status`, `lockExpiresAt`).

---

## 1. Health & Status

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | No | Public | Welcome message |
| `GET` | `/api/health` | No | Public | Server health status |

**Responses:**
- `200 OK` (`/`): `{"message":"Welcome to the IMovies API"}`
- `200 OK` (`/api/health`): `{"status":"ok","message":"IMovies server is running"}`
- `503 Service Unavailable` (`/api/health` when database is disconnected): `{"status":"error","message":"Database connection unavailable"}`

---

## 2. Authentication (`/api/auth`)

Rate limiter applied to `/register` and `/login` (`25` requests per `15` minutes).

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | No | Public | Register a customer account (`role: "user"`) |
| `POST` | `/api/auth/login` | No | Public | Authenticate user and return JWT |
| `POST` | `/api/auth/logout` | Yes | Any | Acknowledge stateless logout |
| `GET` | `/api/auth/me` | Yes | Any | Get authenticated user summary |

### `POST /api/auth/register`
- **Request Body:**
  ```json
  {
    "name": "Aarav Mehta",
    "email": "user@example.com",
    "phone": "+91 9876543210",
    "password": "ReplaceWithStrongPassword"
  }
  ```
- **Responses:** `201 Created` (`{ message, user }`, excluding `passwordHash`), `400 Bad Request`, `409 Conflict` (duplicate email), `429 Too Many Requests`

### `POST /api/auth/login`
- **Request Body:**
  ```json
  {
    "email": "user@example.com",
    "password": "ReplaceWithStrongPassword"
  }
  ```
- **Responses:** `200 OK` (`{ message, token, user }`), `400 Bad Request`, `401 Unauthorized`, `429 Too Many Requests`

### `POST /api/auth/logout` & `GET /api/auth/me`
- **Responses:** `200 OK`, `401 Unauthorized`

---

## 3. User Profile (`/api/users`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/users/profile` | Yes | Any | Retrieve own profile |
| `PATCH` | `/api/users/profile` | Yes | Any | Update `name`, `email`, or `phone` |

### `PATCH /api/users/profile`
- **Request Body (one or more approved fields; rejects `role`, `passwordHash`, `password`):**
  ```json
  {
    "name": "Aarav M.",
    "phone": "9876543211"
  }
  ```
- **Responses:** `200 OK` (`{ message, user }`), `400 Bad Request`, `401 Unauthorized`, `409 Conflict` (duplicate email)

---

## 4. Movies (`/api/movies`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/movies` | No | Public | List/search/filter movies with pagination |
| `GET` | `/api/movies/:id` | No | Public | Get single movie with review rating summary |
| `POST` | `/api/movies` | Yes | `admin` | Create movie |
| `PATCH` | `/api/movies/:id` | Yes | `admin` | Update movie |
| `DELETE` | `/api/movies/:id` | Yes | `admin` | Delete movie (blocked if shows exist) |

### `GET /api/movies`
- **Query Params:** `search`, `genre`, `language`, `location` (or `city`), `releaseFrom`, `releaseTo`, `minRating`, `sortBy` (`releaseDate`, `title`, `createdAt`, `averageRating`), `order` (`asc`, `desc`), `page`, `limit`
- **Responses:** `200 OK` (`{ movies, pagination }`), `400 Bad Request`

### `POST /api/movies` / `PATCH /api/movies/:id`
- **Request Body (`POST`):**
  ```json
  {
    "title": "Horizon Echoes",
    "description": "Deep-space communications drama.",
    "genre": ["Sci-Fi", "Drama"],
    "language": ["English", "Hindi"],
    "duration": 138,
    "cast": ["Actor One"],
    "director": "Nikhil Verma",
    "certification": "UA",
    "releaseDate": "2026-12-01T00:00:00.000Z",
    "posterUrl": "https://example.com/poster.jpg",
    "trailerUrl": "https://example.com/trailer"
  }
  ```
- **Responses:** `201 Created` / `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found` (`PATCH`), `409 Conflict` (`DELETE` with dependent shows)

---

## 5. Theaters (`/api/theaters`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/theaters` | No | Public | List/filter theaters (`city`, `search`, pagination) |
| `GET` | `/api/theaters/:id` | No | Public | Get theater and embedded screens |
| `POST` | `/api/theaters` | Yes | `admin` | Create theater with embedded screens |
| `PATCH` | `/api/theaters/:id` | Yes | `admin` | Update theater (protects active shows/bookings) |
| `DELETE` | `/api/theaters/:id` | Yes | `admin` | Delete theater (blocked if shows exist) |

### `POST /api/theaters`
- **Request Body:**
  ```json
  {
    "name": "Starlight Cinemas",
    "location": {
      "address": "42 MG Road",
      "city": "Hyderabad",
      "state": "Telangana",
      "pincode": "500001"
    },
    "screens": [
      {
        "screenNumber": 1,
        "name": "Screen 1",
        "totalSeats": 2,
        "seatLayout": [
          { "seatNumber": "A1", "category": "regular" },
          { "seatNumber": "B1", "category": "premium" }
        ]
      }
    ]
  }
  ```
- **Responses:** `201 Created` / `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`

---

## 6. Shows (`/api/shows`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/shows` | No | Public | List/filter shows (`movieId`, `theaterId`, `date`, `location`, `status`) |
| `GET` | `/api/shows/:id` | No | Public | Get show details |
| `POST` | `/api/shows` | Yes | `admin` | Schedule show and generate persistent `Seats` |
| `PATCH` | `/api/shows/:id` | Yes | `admin` | Update show (blocked if active locks/bookings exist) |
| `DELETE` | `/api/shows/:id` | Yes | `admin` | Delete show and seats (blocked if locks/bookings exist) |

### `POST /api/shows`
- **Request Body:**
  ```json
  {
    "movieId": "<movieObjectId>",
    "theaterId": "<theaterObjectId>",
    "screenNumber": 1,
    "startTime": "2026-12-10T14:00:00.000Z",
    "endTime": "2026-12-10T16:30:00.000Z",
    "ticketPrices": {
      "regular": 15000,
      "premium": 25000
    }
  }
  ```
- **Responses:** `201 Created` (`{ message, show, seatsGenerated }`), `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (overlapping show on same screen)

---

## 7. Seats & Real-Time Updates (`/api/shows/:showId/seats`, `/api/seats/*`)

Rate limiter applied to `/lock` and `/release` (`60` requests per `15` minutes).

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/shows/:showId/seats` | No | Public | Get show seat availability (releases expired locks first) |
| `POST` | `/api/seats/lock` | Yes | Any | Atomically lock selected seats for checkout |
| `POST` | `/api/seats/release` | Yes | Any | Release own locked seats back to `"available"` |

### `POST /api/seats/lock` & `POST /api/seats/release`
- **Request Body:**
  ```json
  {
    "showId": "<showObjectId>",
    "seatIds": ["<seatObjectId1>", "<seatObjectId2>"]
  }
  ```
- **Responses:** `200 OK`, `400 Bad Request` (duplicate/cross-show/invalid IDs), `401 Unauthorized`, `403 Forbidden` (releasing another user's lock), `404 Not Found`, `409 Conflict` (seat unavailable/booked)

### Socket.io Events
- **Client → Server:** `joinShow` (`showId`), `leaveShow` (`showId`)
- **Server → Client:**
  - `joinedShow`: `{ showId, room }`
  - `seatError`: `{ message }` (invalid or non-existent show ID)
  - `seatsUpdated` (broadcast to `show_<showId>` after DB commit): `{ showId, seats }`

---

## 8. Bookings (`/api/bookings`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/bookings` | Yes | Any | Lock/claim seats and create `pending` booking (idempotent on retries) |
| `GET` | `/api/bookings` | Yes | Any | Get authenticated user's booking history |
| `GET` | `/api/bookings/:id` | Yes | Owner / `admin` | Get single booking and ticket details |
| `POST` | `/api/bookings/:id/cancel` | Yes | Owner / `admin` | Cancel eligible booking and release seats |

### `POST /api/bookings`
- **Request Body:**
  ```json
  {
    "showId": "<showObjectId>",
    "seatIds": ["<seatObjectId1>", "<seatObjectId2>"]
  }
  ```
- **Responses:** `201 Created` (`200 OK` if identical active pending booking already exists), `400 Bad Request`, `401 Unauthorized`, `404 Not Found`, `409 Conflict` (seat unavailable)

### `POST /api/bookings/:id/cancel`
- **Behavior:** Releases seats back to `"available"`, updates `Bookings.status` to `"cancelled"`, and moves any `"success"` `Payments` record to `"refund_pending"`.
- **Responses:** `200 OK` (`{ message, booking }`), `400 Bad Request` (already cancelled/expired or show started), `401 Unauthorized`, `403 Forbidden`, `404 Not Found`

---

## 9. Payments (`/api/payments`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/payments/config` | No | Public | Non-secret payment mode and readiness metadata (`demo` vs `razorpay`) |
| `POST` | `/api/payments/create-order` | Yes | Any (Owner) | Create Razorpay Test Mode or Demo Mode order for a `pending` booking |
| `POST` | `/api/payments/verify` | Yes | Any (Owner) | Verify Razorpay signature & capture; confirm booking transactionally |
| `POST` | `/api/payments/demo/complete` | Yes | Any (Owner) | Resolve a simulated demo order (`success`, `failed`, or `cancelled`) on demo/test DB |
| `POST` | `/api/payments/failure` | Yes | Any (Owner) | Record Razorpay checkout failure or cancellation |
| `GET` | `/api/payments/booking/:bookingId` | Yes | Owner / `admin` | List payment attempts for a booking |
| `POST` | `/api/payments/:paymentId/refund` | Yes | `admin` | Execute gateway or demo refund for `refund_pending` payment |
| `POST` | `/api/payments/webhook` | Webhook HMAC | Gateway | Handle `payment.captured`, `payment.failed`, `refund.processed` |

### `POST /api/payments/create-order`
- **Request Body:** `{ "bookingId": "<bookingObjectId>" }`
- **Responses:** `201 Created` (`{ message, orderId, amount, currency, keyId, payment }`), `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (expired lock or already confirmed), `503 Service Unavailable` (gateway credentials not configured)

### `POST /api/payments/verify`
- **Request Body:**
  ```json
  {
    "razorpay_order_id": "order_placeholder_id",
    "razorpay_payment_id": "pay_placeholder_id",
    "razorpay_signature": "<hmac_sha256_hex>"
  }
  ```
- **Responses:**
  - `200 OK` — verified and confirmed (or idempotent repeat)
  - `400 Bad Request` — invalid signature, amount/currency mismatch, or uncaptured status
  - `403 Forbidden` — non-owner
  - `404 Not Found` — order/booking missing
  - `409 Conflict` — delayed capture after expiry (`status: "refund_pending"`) or duplicate capture logged for reconciliation
  - `503 Service Unavailable` — gateway credentials not configured

---

## 10. Favorites (`/api/favorites`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/favorites` | Yes | Any | List user's saved watchlist movies |
| `POST` | `/api/favorites` | Yes | Any | Add movie to watchlist (`{ "movieId": "<movieObjectId>" }`) |
| `DELETE` | `/api/favorites/:movieId` | Yes | Any | Remove movie from watchlist |

- **Responses:** `200 OK` / `201 Created`, `400 Bad Request`, `401 Unauthorized`, `404 Not Found`, `409 Conflict` (duplicate favorite)

---

## 11. Reviews (`/api/reviews`)

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/reviews/movie/:movieId` | No | Public | List movie reviews and computed `averageRating` / `reviewCount` |
| `POST` | `/api/reviews` | Yes | Any | Submit review (`rating` integer `1–5`, optional `comment`) |
| `PATCH` | `/api/reviews/:id` | Yes | Owner | Update own review |
| `DELETE` | `/api/reviews/:id` | Yes | Owner / `admin` | Delete own review or moderate as admin |

- **Responses:** `200 OK` / `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (one review per user per movie)

---

## 12. Admin Management (`/api/admin`)

All `/api/admin/*` routes require JWT authentication and `role === "admin"`.

| Method | Path | Auth | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/users` | Yes | `admin` | Paginated user list (`search` by name/email, excluding `passwordHash`) |
| `GET` | `/api/admin/bookings` | Yes | `admin` | Paginated bookings list (`status`, `search`, `showId`, `userId` filters) |
| `GET` | `/api/admin/payments` | Yes | `admin` | Paginated payment transaction logs (`status`, `requiresReconciliation`) |
| `GET` | `/api/admin/stats` | Yes | `admin` | Entity counts, booking status breakdown, and paise revenue summary |
| `GET` | `/api/admin/reviews` | Yes | `admin` | Paginated reviews list for moderation (`movieId`, `rating` filters) |
| `DELETE` | `/api/admin/reviews/:id` | Yes | `admin` | Moderate and remove an inappropriate review |

- **Responses:** `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`
