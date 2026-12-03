# Features Specification - IMovies

This document outlines the planned features for **IMovies**, a full-stack MERN movie ticket booking application. All features align with the system design in [technical-architecture.md](./technical-architecture.md) and the database schema in [er-diagram.md](./er-diagram.md).

---

## Development Phases Overview

### Phase 1 (Core MVP)
- User registration and authentication
- Movie listings and showtime browsing
- Theater and show management via basic admin APIs
- Real-time seat selection and availability
- Ticket booking management (creation, history, cancellation)
- Secure payment integration (Razorpay Test Mode)

### Phase 2 (Enhancements)
- Watchlist and favorites
- Movie reviews and ratings
- Full admin dashboard interface
- Notifications and alerts
- Additional booking management improvements (such as rescheduling via cancellation and rebooking)

---

## Feature Specifications

### 1. User Registration and Authentication
- **Phase:** Phase 1
- **Access:** Public (registration/login); Authenticated `user` and `admin` (protected routes, logout)
- **Purpose:** Allow customers and administrators to create accounts and authenticate securely using role-based access control (RBAC) backed by the single `Users` collection.
- **Main Functionality:**
  - Register accounts with `name`, `email`, `phone`, and password.
  - Hash passwords with `bcryptjs` and store only `passwordHash`.
  - Authenticate users with `email` and password and issue signed JWT tokens containing user ID and `role` (`user` or `admin`).
  - Protect frontend routes and backend endpoints with JWT verification and role-check middleware, and support logout on the client.
- **Expected Behavior:**
  - Duplicate email registrations are rejected via the unique `Users.email` index.
  - Invalid credentials or expired/missing tokens return `401 Unauthorized`; insufficient role permissions return `403 Forbidden`.
  - Plain-text passwords and `passwordHash` are never returned in API responses.

### 2. Movie Listings
- **Phase:** Phase 1
- **Access:** Public (all visitors)
- **Purpose:** Enable users to discover currently showing and upcoming movies and view showtimes across theaters.
- **Main Functionality:**
  - Display available and upcoming movies from `Movies` with `posterUrl`, `title`, `genre`, `language`, `duration`, `cast`, `director`, `certification`, `releaseDate`, and average ratings (derived from `Reviews` once enabled in Phase 2).
  - Search movies by title.
  - Filter movies by `genre`, `language`, and theater city/location (via `Theaters.location` linked through `Shows`).
  - Provide a movie details view listing movie metadata, trailer link, and scheduled shows (`Shows`) with timings formatted in the user's local timezone.
- **Expected Behavior:**
  - Filters and search queries can be combined and return matching movies and scheduled shows (`status: "scheduled"`).
  - Upcoming movies without active shows remain visible with release information until shows are scheduled.

### 3. Theater and Show Management
- **Phase:** Phase 1 (basic admin APIs); Phase 2 (full admin UI)
- **Access:** `admin` role only
- **Purpose:** Allow administrators to configure theaters, screens, seat layouts, show schedules, and ticket pricing.
- **Main Functionality:**
  - Create, update, and manage `Theaters` including `location` and embedded `screens` (`screenNumber`, screen name, capacity, and `seatLayout`).
  - Schedule `Shows` linking a `movieId`, `theaterId`, and `screenNumber` with UTC `startTime`, `endTime`, and category-based `ticketPrices` in integer paise.
  - Automatically generate persistent `Seats` documents for a newly created show from the screen's `seatLayout` and show `ticketPrices`.
  - Validate that new or updated shows do not overlap existing scheduled shows on the same `(theaterId, screenNumber)`.
- **Expected Behavior:**
  - Overlapping showtimes on the same theater screen are rejected with a validation error.
  - Non-admin requests to theater or show management endpoints are blocked with `403 Forbidden`.

### 4. Seat Selection and Availability
- **Phase:** Phase 1
- **Access:** Public (view seat map); Authenticated `user` (lock/select seats)
- **Purpose:** Provide an accurate, real-time seat selection experience that prevents double bookings.
- **Main Functionality:**
  - Render an interactive seat map using `Seats` for a selected show, grouped by category and `seatNumber`.
  - Clearly distinguish `available`, user-selected, `locked`, and `booked` seat states.
  - Temporarily lock selected seats (`status: "locked"`, `lockedBy`, `lockExpiresAt`) during checkout using atomic `findOneAndUpdate` operations and MongoDB transactions.
  - Broadcast seat state changes (`seatsUpdated`) to other clients viewing the same `show_<showId>` Socket.io room.
  - Release expired or cancelled locks back to `available` (clearing `lockedBy`, `lockExpiresAt`, and `bookingId`) without deleting persistent `Seats` documents.
- **Expected Behavior:**
  - If another user locks or books a requested seat concurrently, the atomic update fails cleanly and notifies the client to refresh seat selection.
  - Expired seat locks automatically become selectable again on the next cleanup sweep or availability check.

### 5. Ticket Booking Management
- **Phase:** Phase 1 (booking creation, confirmation, history, cancellation); Phase 2 (rescheduling, automated refund completion, and booking management enhancements)
- **Access:** Authenticated `user` (own bookings); `admin` (oversight)
- **Purpose:** Manage the full lifecycle of a user's ticket reservation from seat lock through confirmation, history viewing, and cancellation.
- **Main Functionality:**
  - Select movie, theater, showtime, and seats to create a `pending` booking in `Bookings`.
  - Calculate `totalAmount` in integer paise strictly on the server from the selected `Seats` records.
  - Generate a unique `bookingReference` for each booking.
  - Display a booking confirmation screen and digital ticket summary once confirmed.
  - Provide a booking history view showing `pending`, `confirmed`, `cancelled`, and `expired` bookings, and allow users to cancel eligible bookings (releasing seats, updating booking status, and marking paid payments `refund_pending`).
  - Support future rescheduling in Phase 2 by cancelling the existing booking (processing refunds under cancellation/payment policies) and creating a new booking for the target show.
- **Expected Behavior:**
  - Client-supplied price values are ignored; server-computed paise totals are always enforced.
  - Cancelling an eligible paid booking updates `Bookings.status` to `"cancelled"`, resets associated `Seats` to `"available"`, sets `Payments.status` to `"refund_pending"` (updated to `"refunded"` with `Bookings.paymentStatus: "refunded"` only after gateway refund confirmation in Phase 2), and broadcasts the seat update over Socket.io.

### 6. Secure Payment Integration
- **Phase:** Phase 1 (checkout, verification, retries, and `refund_pending` tracking); Phase 2 (automated gateway refund execution and confirmation)
- **Access:** Authenticated `user`
- **Purpose:** Process ticket payments safely in Razorpay Test Mode and confirm bookings only after server-side verification.
- **Main Functionality:**
  - Create Razorpay test orders from the backend (`gatewayOrderId`) for the server-calculated booking `totalAmount` in paise and log a `Payments` record (`status: "created"`).
  - Launch the Razorpay Test Mode checkout modal on the frontend supporting test payment methods (cards, UPI, netbanking).
  - Verify `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` on the server via HMAC-SHA256.
  - Track `status` (`created`, `success`, `failed`, `refund_pending`, `refunded`), `paymentMethod`, and `paidAt`, allowing retries while the booking and seat lock remain valid.
  - Enforce valid payment state transitions: `created` → `success` / `failed` / `refund_pending`, `success` → `refund_pending`, and `refund_pending` → `refunded` (only after gateway refund confirmation).
  - Confirm `Bookings` and transition `Seats` to `booked` inside a MongoDB transaction only after signature verification passes while the seat lock is active.
- **Expected Behavior:**
  - Invalid or unverified signatures mark the payment attempt as `failed` and leave the booking unconfirmed.
  - Delayed payments arriving after lock expiry or seat reallocation never overwrite seats assigned to another booking and instead move to `refund_pending`.
  - Repeated verification requests, payment retries, and refund operations are handled idempotently using unique `gatewayOrderId`/`gatewayPaymentId` indexes and a partial unique index across `["success", "refund_pending", "refunded"]` that prevents duplicate successful payments even after a refund.

### 7. Watchlist and Favorites
- **Phase:** Phase 2
- **Access:** Authenticated `user`
- **Purpose:** Let users bookmark movies they want to watch later in a personal watchlist.
- **Main Functionality:**
  - Add and remove both currently available and upcoming movies via the `Favorites` collection (`userId`, `movieId`).
  - Display a dedicated watchlist page listing a user's saved movies with quick access to movie details and showtimes.
  - Enforce one entry per user per movie via the unique compound index on `(userId, movieId)`.
- **Expected Behavior:**
  - Attempting to favorite an already saved movie does not create duplicate `Favorites` documents.
  - Removing a movie from the watchlist immediately updates the user's saved list.

### 8. Reviews and Ratings
- **Phase:** Phase 2
- **Access:** Public (read reviews and ratings); Authenticated `user` (create, edit, delete own reviews); `admin` (moderate/remove inappropriate reviews)
- **Purpose:** Allow customers to share feedback and ratings for movies to help other users decide what to watch.
- **Main Functionality:**
  - Submit a rating (`1` to `5`) and optional text `comment` stored in `Reviews`.
  - Edit or delete a user's own existing review.
  - Calculate and display average movie ratings and review lists on movie pages.
  - Restrict each user to a single review per movie via the unique compound index on `(userId, movieId)`.
  - Allow administrators to remove inappropriate or policy-violating reviews.
- **Expected Behavior:**
  - Ratings outside `1–5` or duplicate reviews by the same user for the same movie are rejected.
  - Deleting or moderating a review updates the displayed average rating for that movie.

### 9. Admin Dashboard
- **Phase:** Phase 2
- **Access:** `admin` role only
- **Purpose:** Provide a centralized web interface for administrators to operate theaters, movies, schedules, users, and bookings.
- **Main Functionality:**
  - Protected admin UI routes guarded by JWT and `role === "admin"` checks.
  - Forms and tables to create, edit, and manage `Movies`, `Theaters` (including screens and seat layouts), and `Shows`.
  - Views to inspect and manage `Bookings`, `Users`, and moderated `Reviews`.
  - Summary metrics showing basic booking counts, seat occupancy, and revenue totals (formatted from paise).
- **Expected Behavior:**
  - Non-admin users attempting to access admin routes are redirected or denied access.
  - All dashboard actions validate inputs server-side and enforce overlap, pricing, and RBAC rules.

### 10. Notifications and Alerts
- **Phase:** Phase 2
- **Access:** Automated backend triggers for authenticated `user` events
- **Purpose:** Keep users informed about bookings, payments, cancellations, and upcoming releases.
- **Main Functionality:**
  - Send booking confirmation details (including `bookingReference`, movie, theater, screen, showtime, and seat numbers) after verified payment.
  - Deliver payment receipts and cancellation confirmations when booking or payment states change.
  - Support alerts for upcoming movies (for example, newly scheduled shows for movies in a user's watchlist).
  - Use email notifications as the primary delivery channel, structured so SMS can be added as a future extension.
- **Expected Behavior:**
  - Notification dispatch runs asynchronously after transactional database updates succeed so delivery delays do not block booking confirmation.
  - Failed notification attempts are logged without rolling back confirmed bookings.
