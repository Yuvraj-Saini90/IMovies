# User Flow Documentation - IMovies

## 1. Overview

This document describes the planned customer and administrator workflows for **IMovies**. The flows connect the React (Vite) frontend, Express.js MVC backend, Socket.io real-time updates, Razorpay Test Mode checkout, and the nine MongoDB collections (`Users`, `Movies`, `Theaters`, `Shows`, `Seats`, `Bookings`, `Payments`, `Reviews`, `Favorites`) defined in [technical-architecture.md](./technical-architecture.md) and [er-diagram.md](./er-diagram.md).

All workflows described here represent **planned application functionality** aligned with [features.md](./features.md) and [roles-and-responsibilities.md](./roles-and-responsibilities.md).

---

## 2. Customer User Flow

The planned end-to-end journey for a visitor and authenticated customer (`role: "user"`) follows these steps:

1. **Open Application:** A visitor opens the IMovies web app hosted on Vercel.
2. **Browse, Search, and Filter Movies:** The visitor browses available and upcoming `Movies`, searches by title, and filters by `genre`, `language`, theater location (`Theaters.location`), and average ratings (derived from `Reviews` once Phase 2 is active).
3. **View Movie Details:** The visitor selects a movie to inspect its synopsis, cast, director, duration, certification, trailer link, and reviews.
4. **Select Theater, Date, and Showtime:** The visitor chooses a theater, date, and `Shows` entry (showtimes are stored in UTC and displayed in the user's local timezone).
5. **Authentication Check:** Before proceeding to reserve seats, unauthenticated visitors are redirected to registration (which assigns `role: "user"` by default) or login (which returns a signed JWT).
6. **Display Seat Layout and Availability:** The frontend fetches `Seats` for the selected `showId`, displays seat categories and prices (converted from integer paise), and joins the `show_<showId>` Socket.io room for live updates (`available`, `locked`, `booked`).
7. **Select Available Seats:** The authenticated user selects one or more `available` seats by `seatNumber`.
8. **Validate Seat Availability:** The client submits the selected `seatIds` to the Express backend, which verifies that the show is active (`status: "scheduled"`) and the seats are currently eligible for reservation.
9. **Atomic Seat Locking:** The backend locks the selected seats using atomic `findOneAndUpdate` operations and MongoDB transactions, setting `status: "locked"`, `lockedBy`, and `lockExpiresAt` (e.g., 5–10 minutes), and emits `seatsUpdated` to the show's Socket.io room.
10. **Display Booking Summary:** The backend creates a `pending` booking in `Bookings` with a server-calculated `totalAmount` in integer paise and returns the show details, selected seats, and total amount for review.
11. **Confirm or Abandon Booking:** The user reviews the summary and either proceeds to payment or cancels/leaves checkout.
12. **Release Abandoned or Expired Locks:** If the user abandons the reservation or `lockExpiresAt` passes without payment, the backend resets the seats to `available` (clearing `lockedBy`, `lockExpiresAt`, and `bookingId` without deleting persistent `Seats` documents), marks the pending booking as `expired` or `cancelled`, and broadcasts `seatsUpdated`.
13. **Create Payment Order and Open Checkout:** When the user proceeds to pay, the backend creates a Razorpay Test Mode order (`gatewayOrderId`), logs a `Payments` record (`status: "created"`, `amount` in paise), and the frontend opens the Razorpay Test Mode checkout modal.
14. **Verify Payment on Backend:** Upon checkout completion, the frontend sends `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` to the backend for HMAC-SHA256 signature verification.
15. **Handle Payment Failure Within Lock Window:** If payment fails or verification fails, `Payments.status` is marked `"failed"`. The user may retry payment with a new `Payments` attempt only while the booking is `pending` and `lockExpiresAt` has not expired.
16. **Handle Expired Lock Before Retry:** If the seat lock expires before payment succeeds, retries are blocked, the booking transitions to `expired`, and the user must return to the seat map and select available seats again.
17. **Handle Delayed or Duplicate Callbacks Safely:** Idempotent checks on `gatewayOrderId` and `gatewayPaymentId` prevent duplicate confirmations. If a delayed payment callback succeeds after `lockExpiresAt` and any of the seats have already been locked or booked by another user, the backend never overwrites the new allocation; instead, it leaves the seats with the new booking and transitions the payment from `"created"` to `"refund_pending"` for reconciliation/refund (moving to `"refunded"` with `Bookings.paymentStatus: "refunded"` only after gateway refund confirmation).
18. **Transactional Confirmation:** When signature verification succeeds and the seats are still locked by the user, a MongoDB transaction updates `Payments.status` to `"success"`, updates `Bookings.status` to `"confirmed"` (`paymentStatus: "paid"`), and marks the `Seats` as `"booked"` (clearing `lockExpiresAt` and setting `bookingId`), followed by a Socket.io `seatsUpdated` broadcast.
19. **Generate Booking Reference and Ticket Details:** The confirmed booking retains its unique `bookingReference` and structured digital ticket details (movie, theater, screen number, showtime, and seat numbers).
20. **Display Booking Confirmation:** The frontend presents the booking confirmation screen and digital ticket summary.
21. **Booking History and Cancellation:** From their account page, users view past and upcoming bookings and can cancel eligible bookings; cancellation updates `Bookings.status` to `"cancelled"`, atomically releases the `Seats` back to `"available"`, notifies the show room via Socket.io, and sets any `"success"` `Payments` record to `"refund_pending"` (updated to `"refunded"` upon gateway refund confirmation in Phase 2).
22. **Watchlist and Reviews (Phase 2):** Authenticated users can add or remove movies in `Favorites` and submit, edit, or delete their own `1–5` rating and comment in `Reviews` (one review per user per movie).
23. **Notifications and Alerts (Phase 2):** After booking confirmation, payment verification, or cancellation, asynchronous email notifications deliver ticket details, payment receipts, cancellation updates, and upcoming movie alerts, with SMS planned as an optional future extension.

---

## 3. Mermaid User Flowchart

```mermaid
flowchart TD
    A["Visitor Opens IMovies"] --> B["Browse, Search & Filter Movies"]
    B --> C["View Movie Details & Select Showtime"]
    C --> D{"Authenticated (JWT)?"}
    D -- "No" --> E["Register (role: user) or Login"]
    E --> F["View Seat Layout & Live Availability (Socket.io)"]
    D -- "Yes" --> F
    F --> G["Select Available Seats"]
    G --> H["Backend Validates & Atomically Locks Seats (lockExpiresAt)"]
    H -- "Seat Unavailable" --> F
    H -- "Locked" --> I["Display Backend-Calculated Summary (Paise) & Pending Booking"]
    I --> J{"Confirm or Abandon?"}
    J -- "Abandon / Lock Expires" --> K["Release Seats to Available & Mark Booking Cancelled/Expired"]
    J -- "Proceed to Pay" --> L["Create Razorpay Test Order & Open Checkout"]
    L --> M["Send Payment Details for Server HMAC Verification"]
    M --> N{"Signature Valid & Lock Active?"}
    N -- "Failed & Lock Valid" --> O["Log Failed Payment & Allow Retry"]
    O --> L
    N -- "Lock Expired / Seats Reallocated" --> P["Do Not Confirm Seats; Set Payment to refund_pending"]
    P --> F
    N -- "Verified & Lock Valid" --> Q["DB Transaction: Confirm Booking, Mark Seats Booked, Record Success Payment"]
    Q --> R["Display Confirmation & Unique bookingReference (+ Email in Phase 2)"]
    R --> S["View Booking History / Cancel Eligible Booking"]
```

---

## 4. Administrator Flow

The planned workflow for administrators (`role: "admin"`) follows these steps:

1. **Admin Login:** An administrator logs in with their credentials from the shared `Users` collection.
2. **Authentication and Role Verification:** On protected requests, Express `verifyToken` validates the JWT and `requireRole("admin")` confirms `req.user.role === "admin"`.
3. **Reject Unauthorized Requests:** Requests without a valid JWT receive `401 Unauthorized`, and requests from `"user"` accounts to admin endpoints receive `403 Forbidden`.
4. **Access Administration Interface:** Authorized admins manage catalog data via protected admin APIs (Phase 1) and the full Admin Dashboard UI (Phase 2).
5. **Manage Movies:** Create, update, and remove movie entries in `Movies`.
6. **Manage Theaters and Screens:** Create and update `Theaters` including `location` and embedded `screens` (`screenNumber`, capacity, and base `seatLayout`).
7. **Schedule Shows and Configure Prices:** Create and update `Shows` linking `movieId`, `theaterId`, and `screenNumber`, setting UTC `startTime`/`endTime` and category-based `ticketPrices` in integer paise, and initializing persistent `Seats` documents for the show.
8. **Prevent Overlapping Shows:** The backend checks existing scheduled shows on the same `(theaterId, screenNumber)` and rejects overlapping time windows before saving.
9. **Monitor Seats and Bookings:** View real-time seat occupancy (`Seats`) and active/past `Bookings` across shows.
10. **Resolve Booking Issues Safely:** Assist customers with booking issues (such as cancellations or status checks) strictly through backend rules that preserve atomic seat allocation and payment integrity—never bypassing verified payment states or overlapping seat assignments.
11. **Manage Users and Feedback (Phase 2):** Inspect user accounts in `Users` and review customer feedback across movies.
12. **Track Payments and Revenue Reports (Phase 2):** Inspect `Payments` transaction logs and view basic booking counts and revenue totals aggregated from confirmed bookings and successful payments (in paise, formatted for display).
13. **Moderate Reviews (Phase 2):** Remove inappropriate or policy-violating entries in `Reviews`.
14. **Secure Logout:** End the admin session by clearing the client JWT state.

---

## 5. Mermaid Admin Flowchart

```mermaid
flowchart TD
    A["Admin Login"] --> B["Backend Verifies JWT & role === admin"]
    B -- "Missing / Invalid JWT (401)" --> C["Reject Request"]
    B -- "Non-Admin Role (403)" --> C
    B -- "Authorized Admin" --> D["Access Admin APIs (Phase 1) / Admin Dashboard (Phase 2)"]
    D --> E["Manage Movies, Theaters, Screens & Shows"]
    E --> F{"Overlapping Show on Same Screen?"}
    F -- "Yes" --> G["Reject Schedule & Return Validation Error"]
    F -- "No" --> H["Save Show & Initialize Persistent Seats"]
    D --> I["Monitor Seats, Bookings & Resolve Issues Within Integrity Rules"]
    D --> J["Phase 2: Manage Users, Moderate Reviews & View Payment/Revenue Reports"]
    E --> K["Secure Logout"]
    I --> K
    J --> K
```

---

## 6. Booking and Payment Failure Handling

- **Concurrent Seat Selection:** If two users request the same seat simultaneously, only the first atomic `findOneAndUpdate` (checking `status === "available"` or expired `lockExpiresAt`) succeeds. The second user receives a conflict response and refreshes the seat map via Socket.io or API.
- **Abandoned Checkout or Expired Lock:** If the user cancels before paying or fails to pay before `lockExpiresAt`, a cleanup sweep or on-demand check resets `Seats` to `"available"` (clearing `lockedBy`, `lockExpiresAt`, and `bookingId` without deleting the seat document) and marks the pending booking `"expired"` or `"cancelled"`.
- **Payment Failure Within Valid Window:** A failed Razorpay attempt is stored in `Payments` with `status: "failed"`, leaving the `Bookings` document `"pending"` so the user can retry while `lockExpiresAt` has not expired.
- **Delayed or Duplicate Payment Callbacks:**
  - Repeated verification requests for the same `gatewayOrderId` or `gatewayPaymentId`, as well as payment retries and refunds, are handled idempotently using unique indexes (`gatewayOrderId`, `gatewayPaymentId`), conditional state checks, and a partial unique index across `["success", "refund_pending", "refunded"]` per `bookingId` (preventing duplicate successful payments even after a refund).
  - If a payment completes after the seat lock expired and those seats were already allocated to a different booking, the backend refuses to confirm the expired booking's seats, preserves the newer reservation, and transitions the payment from `"created"` to `"refund_pending"` (moving to `"refunded"` with `Bookings.paymentStatus: "refunded"` only after gateway refund confirmation).

---

## 7. System Connections and Data Flow

- **Movie to Show to Seat:** A `Movies` document can be scheduled across multiple `Shows` (`Shows.movieId`). Each show generates and owns a set of persistent `Seats` documents (`Seats.showId`) derived from the assigned screen's `seatLayout` and show `ticketPrices`.
- **Theater to Show:** A `Theaters` document hosts multiple `Shows` (`Shows.theaterId` + `screenNumber`), and theater `location` powers city/location filtering for movies and shows.
- **User to Booking to Payment:** An authenticated `Users` document creates `Bookings` (`Bookings.userId`). Each booking can have one or more `Payments` attempts (`Payments.bookingId`) to support retries, with at most one settled/refunded payment (`"success"`, `"refund_pending"`, or `"refunded"`).
- **Booking to Show and Seats:** Each `Bookings` document references one show (`Bookings.showId`) and one or more reserved seats (`Bookings.seatIds`), while locked/booked `Seats` point back to the active booking via `Seats.bookingId`.
- **User to Review to Movie:** Authenticated users submit reviews in `Reviews` linking `userId` and `movieId` (enforcing one review per user per movie), which are aggregated to display movie ratings.
- **User to Favorites to Movie:** Users bookmark movies in a many-to-many relationship through the `Favorites` collection (`userId`, `movieId`), with a unique compound index preventing duplicates.
- **Admin to Movie, Theater, and Show Management:** Administrators (`Users.role === "admin"`) pass `verifyToken` and `requireRole("admin")` to manage `Movies`, `Theaters`, and non-overlapping `Shows`.
- **Verified Payment to Booking Confirmation:** Server-side HMAC-SHA256 verification of a Razorpay Test Mode payment triggers a MongoDB transaction that marks `Payments.status` as `"success"`, `Bookings.status` as `"confirmed"` (`paymentStatus: "paid"`), and `Seats.status` as `"booked"`, then emits a Socket.io update.

---

## 8. Feature Availability by Development Phase

### Phase 1 (Core MVP)
- **Customer Flow:** Registration, login/logout, movie browsing/search/filtering (genre, language, theater location), showtime selection, real-time seat layout and locking, Razorpay Test Mode checkout and verification, booking confirmation with `bookingReference`, booking history, and cancellation (recording `refund_pending` on paid cancellations or delayed payment conflicts).
- **Admin Flow:** Protected backend APIs for managing `Movies`, `Theaters`, embedded `screens`, and non-overlapping `Shows` with paise pricing.

### Phase 2 (Enhancements)
- **Customer Flow:** Watchlist (`Favorites`), submitting/editing/deleting `Reviews` and filtering by ratings, automated gateway refund completion (`refund_pending` to `refunded` upon confirmation), rescheduling via booking cancellation and rebooking, and email notifications/alerts (with SMS as an optional future extension).
- **Admin Flow:** Full Admin Dashboard UI for catalog/theater/show management, user account management, booking oversight, payment and refund tracking, basic booking and revenue reports, and review moderation.
