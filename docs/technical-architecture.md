# Technical Architecture - IMovies

Project: IMovies - Movie Ticket Booking Made Simple

---

1. Overview

Built with MERN stack (MongoDB, Express, React, Node) iMovies is a comprehensive movie booking application. With simple front-end, and backend in Express using an MVC architecture, this fullstack React movie ticketing web app uses real time seat selection update (socket.io) as well as a test mode payment online, implemented via razorpay.

# Selected Technology Stack

- Frontend: React.js (Vite), HTML5, CSS3, JavaScript (ES6+), Bootstrap, CSS (plain), React Router, Axios, Socket.io-client
- Backend: Node.js, Express.js, Mongoose, Socket.io, JWT (jsonwebtoken), bcryptjs, Razorpay Node SDK
- Database: MongoDB Atlas
- Hosting and tools: GitHub (source control), Vercel (frontend), Render (backend)

---

## 2. System Architecture Diagram

```mermaid
flowchart LR
    User["User Browser (React + Vite)"]
    Vercel["Vercel (Frontend Hosting)"]
    Render["Render (Node.js + Express API & Socket.io)"]
    Razorpay["Razorpay Test Mode API"]

    subgraph Atlas["MongoDB Atlas (Database)"]
        direction TB
        Users["Users"]
        Movies["Movies"]
        Theaters["Theaters"]
        Shows["Shows"]
        Seats["Seats"]
        Bookings["Bookings"]
        Payments["Payments"]
        Reviews["Reviews"]
        Favorites["Favorites"]
    end

    User -- "Loads Static App (HTTPS)" --> Vercel
    User -- "REST API Requests (Axios + JWT)" --> Render
    User <-- "Real-Time Seat Updates (WebSocket)" --> Render
    Render -- "Mongoose ODM (CRUD & Transactions)" --> Atlas
    Render -- "Create Order & Verify Signature" --> Razorpay
    User -- "Test Checkout Modal" --> Razorpay
```

---

3. Application Layers

# 3.1 Frontend Layer (React + Vite)

The front end is divided into pages, reusable components, an axios-based api services and states/contexts (eg auth, active seats).

Planned Modules:

- Authentication: User sign up, sign in, sign out and session persistence (JWT in client secure storage).
- Movies/shows: lists movies with search and filter capabilities (by genre, language and city), movie detail and show time pages.
- Booking and seats: interactive theatre seat map with available, locked, and booked seats states which update realtime with socket.io and movies booking and payment.
- Payments and Booking confirmation: trigger the razorpay (test mode) checkout and verify payment on server side then displays the confirmation page.
- User account: a user can see and update profile, see and manage their booking and have list of favorite movies.

# 3.2 Backend Layer (Node.js + Express MVC)

Express follows classical MVC directory structure (`routes`, `controllers`, `services`, `models` and `middleware`). These operations follow async/await and plain JS style.

Core Services:

- Authentication: handles signing up, logging in, verifying passwords, creating JWTs, and validating user roles (`user` and `admin`) from the single `Users` collection via role-based access control.
- User Service: retrieving/updating user profiles and managing user favorite movie lists and movie reviews.
- Movies and shows: fetch and filter movie lists (including location filtering via theater locations), add/edit movies, theaters, and shows (admin only), and validate that shows on the same theater screen do not overlap.
- Seat Management: temporarily locks seats selected in the UI for purchase, and releases seats for expired locks or cancelled bookings without deleting persistent seat documents.
- Booking: create pending bookings, confirm them after verified payment, manage booking cancellations, and support future rescheduling by cancelling the existing booking and creating a new booking (subject to booking and payment policies).
- Payment: create orders in Razorpay test environment, verify payment signatures on the server with retry and idempotency support, and maintain payment records in DB.
- Notification Service: send booking confirmations, ticket details, payment receipts, cancellation notifications, and upcoming movie alerts in Phase 2, using email as the primary channel with SMS as an optional future extension.

# 3.3 Database Layer (MongoDB Atlas + Mongoose)

Mongoose schemas with `ObjectId` references, validation rules, and indexes are used to store data across nine collections in MongoDB Atlas. All monetary amounts (`price`, `ticketPrices`, `totalAmount`, `amount`) are stored as integer values in **paise**, and timestamps (`startTime`, `endTime`) are stored as UTC `Date` values and displayed in the user's local timezone on the frontend.

| Collection | Purpose & Key Fields |
| :--- | :--- |
| Users | Stores both customers and admins using `role` (`user` / `admin`) for RBAC, `name`, `email` (unique index), `phone`, `passwordHash`, and timestamps. Location filtering is handled through theater locations rather than a user location preference field. |
| Movies | Stores `title`, `description`, `genre`, `language`, `duration`, `cast`, `director`, `certification`, `releaseDate`, `posterUrl`, `trailerUrl`, and `createdAt`. Movie ratings are calculated from `Reviews` once the review feature is implemented rather than stored as a separate rating field. |
| Theaters | Stores `name`, `location`, embedded `screens` (screen details and base seat layout), and `createdAt`. |
| Shows | Links a movie (`movieId`) to a theater screen (`theaterId`, `screenNumber`) with UTC `startTime`/`endTime` (overlap-checked per screen), `ticketPrices` (paise), and `status`. |
| Seats | Tracks persistent per-show seat documents (`showId`, `seatNumber`, `category`, `price` in paise, `status`: `available`/`locked`/`booked`, `lockedBy`, `lockExpiresAt`, `bookingId`) with a unique compound index on `(showId, seatNumber)`. |
| Bookings | Stores `userId`, `showId`, `seatIds`, unique `bookingReference`, `totalAmount` (paise), `status` (`pending`, `confirmed`, `cancelled`, `expired`), `paymentStatus`, and timestamps. |
| Payments | Records `bookingId`, unique `gatewayOrderId`, `gatewayPaymentId`, `amount` (paise), `currency`, `paymentMethod`, `status` (`created`, `success`, `failed`, `refund_pending`, `refunded`), `paidAt`, and `createdAt`, allowing payment retries with a partial unique index across `["success", "refund_pending", "refunded"]` enforcing at most one settled/refunded payment per booking (even after a refund). |
| Reviews | Stores `userId`, `movieId`, `rating` (validated 1–5), `comment`, and timestamps, with a unique compound index on `(userId, movieId)`. |
| Favorites | Stores user-to-movie watchlist mappings (`userId`, `movieId`, `createdAt`) with a unique compound index on `(userId, movieId)`. |

---

4. Real-Time Seat Management

Preventing double booking is essential when several users browse the same shows.

1. When a user selects seats to proceed to payment, the backend updates those seats to `locked` for a short period (5 to 10 minutes) by setting `lockedBy` and `lockExpiresAt`.
2. Atomic `findOneAndUpdate` operations and MongoDB transactions are used during seat locking and confirmation, matching only seats where `status === "available"` or `(status === "locked" && lockExpiresAt <= now)` to prevent race conditions and duplicate bookings.
3. Live updates with Socket.io: Viewers of a show join a corresponding Socket.io room on the server (`show_<showId>`). When seats are locked, booked, or released, an update is broadcasted to all other connected clients in the room.
4. Confirmation & Release:
   - Upon verified payment, inside a MongoDB transaction, the booking moves to `confirmed` (`paymentStatus: "paid"`) and the locked seats transition to `booked` with `lockExpiresAt` cleared and `bookingId` assigned.
   - If checkout is aborted or payment is not completed before `lockExpiresAt`, a cleanup check/scheduled sweep resets the seats back to `available` (clearing `lockedBy`, `lockExpiresAt`, and `bookingId`), marks pending bookings as `expired`, and emits a `seatsUpdated` event. A MongoDB TTL index is **not** used on `Seats` so expired locks release the reservation without deleting persistent seat documents.

---

5. Payment Integration (Razorpay Test Mode)

All payments in this project are in Razorpay Test Mode, so no real money is transferred.

1. Pending Booking & Order Creation: After seats are locked, the backend calculates `totalAmount` in integer paise from the show's `Seats` in DB (never trusting client-submitted prices) and creates a `pending` booking in `Bookings` with a unique `bookingReference`. When the user proceeds to payment, the client calls the order endpoint for that pending booking, and the backend calls the Razorpay API in test mode to create an order and logs a `Payments` attempt (`status: "created"`).
2. Checkout Modal: On the frontend, the Razorpay checkout widget is initialized with the public test key and the backend-generated `gatewayOrderId`.
3. Verification & Idempotency: After test checkout completes, `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` are sent to the backend, which verifies the HMAC-SHA256 signature using the server secret. Unique indexes on `gatewayOrderId` and `gatewayPaymentId`, a partial unique index across `["success", "refund_pending", "refunded"]`, and transactional/conditional checks support safe payment retries on failure, ensure idempotent retries and refunds, and prevent duplicate successful payments (even after a refund).
4. Booking Confirmation & Refund Lifecycle:
   - Only after signature verification succeeds while the lock is active does the backend transition `Payments.status` from `"created"` to `"success"`, confirm the `Bookings` record (`status: "confirmed"`, `paymentStatus: "paid"`), and mark the `Seats` as `"booked"` inside a MongoDB transaction.
   - If a delayed payment arrives after lock expiry and seats are already allocated to another booking, the backend never overwrites those seats and moves that payment from `"created"` to `"refund_pending"`.
   - When an eligible paid booking is cancelled, seats are released atomically and `Payments.status` moves from `"success"` to `"refund_pending"`. Refunds transition from `"refund_pending"` to `"refunded"` (with `Bookings.paymentStatus` set to `"refunded"`) only after successful gateway confirmation (Phase 1 tracks `refund_pending`; Phase 2 automates gateway refund confirmation).

---

6. Security Design

- Network Security: Both frontend and backend enforce HTTPS in production environment.
- Authentication and Authorization: Stateless JWT authentication through `Authorization: Bearer <token>` headers; authentication and authorization enforced via middleware implementing user and admin role based access control (RBAC).
- Password Storage: Passwords are hashed using bcryptjs with salt, prior to being stored in MongoDB; storing or returning plain-text passwords is strictly avoided.
- Secrets: Database connection string, JWT secret, Razorpay keys are only stored as environment variables,.env file is gitignored.
- Input Validation: Payloads received from client are validated in backend, the inputs from client should be sanitized so as to prevent XSS attacks and NoSQL injection (by filtering out '.' and '$' in inputs).
- Rate Limiting & CORS: Basic rate limiting for endpoints and cors allowing only client origin to hit the server.

---

7. Deployment & CI/CD

- Version control Source code is on GitHub, with client and server in separate folders (monorepo structure), environment configurations are secured.
- Frontend (Vercel): It's hooked up with the GitHub repo, so when something's pushed to main it builds and redeploys the vite react app automatically.
- Backend (Render): Connected to the GitHub repo; builds and runs the Node.js/Express + Socket.io backend with env variables set up on the Render dashboard.
- MongoDB Atlas: with access control and no IP whitelist breaches.
- The basic logging includes standard request logging (e.g. `morgan` or custom express middleware) and error-handling middleware centralized on Render to catch runtime errors and failed API requests.
---

8. Implementation Phases (MVP vs. Later Phases)

# Phase 1: Core MVP (Immediate Target)

- Basic setup, Express MVC skeleton, MongoDB Atlas connection, and.env set up.
- User registration, login, JWT authentication, password hashing, simple user/admin middleware.
- Movie/theater/show models, seed/admin endpoints, and public browse endpoint with filters (genre/language/location).
- Seat selection UI and backend seat locking logic (atomic update + expiry release + socket.io realtime).
- Order creation in Razorpay Test Mode, order signature verification in backend, booking/seat confirmation.
- Basic booking history for user, and booking cancellation (freeing up seats, updating booking status, and setting paid payments to `refund_pending`).
- First deployment to Render (backend) and to Vercel (frontend).

# Phase 2: Secondary & Enhancement Features (Later Phases)

- Automated Razorpay refund confirmation (`refund_pending` to `refunded` upon gateway confirmation) and booking rescheduling flow (handled by cancelling the existing booking and creating a new booking, subject to booking and payment policies).
- Modifying user profile, managing favorites (watchlist), and submitting movie reviews.
- Notification service for booking confirmations, ticket details, payment receipts, cancellation notifications, and upcoming movie alerts (using email as the primary channel, with SMS as an optional future extension).
- Admin dashboard UI for managing movies, theaters, screens, and shows, along with user management, review moderation, booking management, and basic booking and revenue statistics calculated from confirmed bookings and successful payments.
- Improved automated test coverage, enhanced rate limiting, and UI polishing.
