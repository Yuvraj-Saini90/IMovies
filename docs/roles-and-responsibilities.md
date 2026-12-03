# Roles and Responsibilities - IMovies

## 1. Introduction

IMovies defines two application roles—**User** (`user`) and **Admin** (`admin`)—to separate customer ticket booking actions from theater, show, and platform administration. Both roles are stored in the same `Users` collection using the `role` field and enforced through JWT-based authentication and backend role-based access control (RBAC), as outlined in [technical-architecture.md](./technical-architecture.md), [er-diagram.md](./er-diagram.md), and [features.md](./features.md).

Unauthenticated visitors may browse public movie listings, theater showtimes, and read-only seat layouts or reviews, while booking, payments, watchlists, reviews, and administrative actions require an authenticated account.

---

## 2. User Role and Responsibilities (`user`)

The `user` role represents moviegoers who browse listings, book tickets, and manage their personal activity on the platform.

- Register and create a personal account (`name`, `email`, `phone`, password).
- Log in securely and view or update personal account information.
- Browse currently available and upcoming movies.
- View theaters and available show timings (displayed in local timezone).
- Search movies by title and filter by genre, language, theater location, and ratings when ratings are available.
- View screen seat layouts and check real-time seat availability.
- Select preferred seats (temporarily locking them during checkout) and confirm ticket bookings.
- Make test-mode payments securely through Razorpay Test Mode.
- View personal booking history and upcoming reservations, including unique `bookingReference` ticket details.
- Cancel eligible personal bookings (releasing reserved seats back to available).
- Add and remove movies from a personal watchlist (`Favorites`).
- Submit, edit, and delete personal movie reviews and ratings (`1` to `5` in `Reviews`).

---

## 3. Admin Role and Responsibilities (`admin`)

The `admin` role represents platform and theater administrators responsible for catalog management, scheduling, moderation, and operational oversight.

- Manage `Movies`, `Theaters`, embedded `screens` (including base `seatLayout`), and `Shows`.
- Add, update, and remove movie details.
- Configure show timings (`startTime`, `endTime`) without overlapping existing shows on the same theater screen, and set category-based `ticketPrices` in integer paise.
- Monitor real-time seat availability (`Seats`) and booking statuses across shows.
- Manage user accounts and assist in resolving booking-related issues.
- Track payment transactions and payment attempt statuses (`Payments`).
- View booking statistics and generate basic revenue reports calculated from confirmed bookings and successful payments.
- Moderate and remove inappropriate movie reviews (`Reviews`).
- Maintain platform data integrity and enforce role-based access restrictions.

---

## 4. Role-Based Permission Matrix

| Resource / Action | Public (Guest) | User (`user`) | Admin (`admin`) |
| :--- | :--- | :--- | :--- |
| Register account (`role: "user"`) | Allowed | N/A | N/A |
| Login / Logout | Allowed | Allowed | Allowed |
| View / update own profile | Denied | Allowed (own) | Allowed (own) |
| View / manage other user accounts | Denied | Denied | Allowed |
| Browse movies, theaters, and showtimes | Allowed | Allowed | Allowed |
| Create / update / delete movies, theaters, screens, shows | Denied | Denied | Allowed |
| View show seat layout and availability | Allowed | Allowed | Allowed |
| Lock seats and create bookings | Denied | Allowed (own) | Allowed (own) |
| View / cancel bookings | Denied | Allowed (own only) | Allowed (all, within policy) |
| Initiate / verify Razorpay Test Mode payment | Denied | Allowed (own bookings) | Allowed (own bookings) |
| View payment records and revenue summaries | Denied | Allowed (own payments) | Allowed (platform-wide) |
| Manage personal watchlist (`Favorites`) | Denied | Allowed (own only) | Allowed (own only) |
| Read movie reviews and ratings | Allowed | Allowed | Allowed |
| Create / edit / delete own review | Denied | Allowed (own only) | Allowed (own only) |
| Moderate / delete inappropriate reviews | Denied | Denied | Allowed |

---

## 5. Authentication and Authorization Rules

- **Single Collection Storage:** Both customers and administrators reside in the `Users` collection using `role` values `"user"` and `"admin"`.
- **Default Registration Role:** Every public registration defaults to `role: "user"`. Public signup endpoints must ignore or reject any client-supplied `role` field so a user cannot assign themselves `"admin"`.
- **Controlled Admin Provisioning:** Administrator accounts must be created only through a controlled process, such as an initial database seed script or direct promotion by an authorized administrator.
- **JWT Authentication:** Protected API routes require a valid JWT (`Authorization: Bearer <token>`) signed with the server secret.
- **Backend Enforcement:** Authorization is always enforced on the Express backend rather than relying solely on frontend route guards.
- **Resource Ownership:** Standard users may read or modify only their own `Bookings`, `Users` profile, `Favorites`, `Payments`, and `Reviews` records.
- **Platform-Wide Admin Scope:** Administrators can access platform-wide management endpoints according to their assigned permissions.
- **Sensitive Data Protection:** `passwordHash`, JWT secrets, database credentials, and Razorpay server secrets (`RAZORPAY_KEY_SECRET`) must never be exposed in API responses or client code.
- **Booking & Payment Integrity:** Administrative actions must preserve database consistency—for example, preventing overlapping shows on the same screen, never altering confirmed payment amounts arbitrarily, releasing seats atomically when a booking or show is cancelled, and marking `Payments.status` (and `Bookings.paymentStatus`) as `"refunded"` only after gateway confirmation (using `"refund_pending"` while awaiting confirmation).

---

## 6. Access Control in Express.js

Access control in the Express.js MVC backend will be structured around layered middleware applied before route controllers:

1. **Authentication Middleware (`verifyToken`):** Extracts the JWT from the `Authorization` header, verifies its signature and expiration, loads the minimal user identity (`_id`, `role`), and attaches it to `req.user`. Requests with missing or invalid tokens receive `401 Unauthorized`.
2. **Role Authorization Middleware (`requireRole`):** Accepts allowed roles (e.g., `requireRole("admin")`) and checks `req.user.role`. Requests from authenticated users without the required role receive `403 Forbidden`.
3. **Ownership Verification:** For user-owned resources such as cancelling a booking, viewing payment details, removing a favorite, or editing/deleting a review, the controller or service verifies that `resource.userId` matches `req.user._id` (unless an admin override applies for moderation or support).

Frontend React Router guards will mirror these checks to hide restricted views from non-admin users, while the backend remains the authoritative enforcement layer.

---

## 7. Role Functionality by Development Phase

### Phase 1 (Core MVP)
- **User (`user`):**
  - Account registration, login, logout, and basic profile retrieval.
  - Browse movies, search by title, and filter by genre, language, and theater location.
  - View showtimes, inspect live seat availability, lock seats, pay via Razorpay Test Mode, view booking confirmation/history, and cancel eligible bookings.
- **Admin (`admin`):**
  - Manage movies, theaters, screens, and non-overlapping shows with paise ticket pricing through protected admin APIs.

### Phase 2 (Enhancements)
- **User (`user`):**
  - Full profile updates, personal watchlist management (`Favorites`), and creating/editing/deleting movie reviews (`Reviews`) plus filtering movies by rating.
  - Rescheduling support via cancellation and rebooking, and receiving email notifications/alerts (confirmations, ticket details, receipts, cancellations, and upcoming movie alerts).
- **Admin (`admin`):**
  - Full Admin Dashboard UI for managing movies, theaters, screens, and shows.
  - User account management, booking oversight, payment transaction tracking, review moderation, and viewing basic booking and revenue statistics.
