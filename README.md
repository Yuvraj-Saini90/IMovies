# IMovies - Movie Ticket Booking Made Simple

IMovies is a full-stack MERN (`MongoDB`, `Express.js`, `React.js`, `Node.js`) movie ticket booking web application supporting movie discovery, theater and show scheduling, real-time Socket.io seat locking, booking management, reviews, watchlists, Razorpay Test Mode checkout integration, and administrator reporting.

---

## Current Status

- **Architecture & API Documentation:** Complete across seven documents in `docs/`.
- **Database & Backend (`server/`):** Implemented and verified against MongoDB Atlas (`imovies_test`), including all nine Mongoose models, authentication & RBAC, user profile, movie/theater/show CRUD, atomic seat locking, Socket.io live room updates, bookings, Razorpay Test Mode integration, favorites, reviews, admin listings/moderation/statistics, seed script, and automated integration tests.
- **Frontend (`client/`):** Implemented with React, Vite, Bootstrap, React Router, Axios, React Icons, and `socket.io-client` across customer browsing, movie details & showtimes, real-time seat selection, countdown checkout, print-friendly confirmed digital tickets, bookings history, watchlist, customer profile, and the complete administrator portal.
- **Payment Gateway Status:** Razorpay Test Mode order creation, HMAC signature verification, refunds, and webhooks are implemented and verified backend-side using a **controlled mock gateway**, while the frontend cleanly handles `503 Service Unavailable` when Razorpay keys are not configured. Live Razorpay Test Mode checkout requires adding `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` to `server/.env`.
- **Notifications:** Email/SMS notification delivery is planned for a later phase and not yet implemented.

---

## Implemented Features

### Frontend (`client/`)
- **Home & Movie Catalog:** Featured release hero banner, quick title search, Now Showing and Upcoming sections, genre/language/city/date/rating filters, sorting, pagination, and SVG fallback handling for unavailable poster images.
- **Movie Details & Showtimes:** Complete cast, director, synopsis, duration, certification, IST showtime listings (`/movies/:id` and `/movies/:id/shows`) filterable by city, date, and theater, watchlist toggling, and customer reviews (create, edit, delete, and admin moderation).
- **Real-Time Seat Selection & Checkout:** Interactive row-grouped seat layout (`/shows/:id/seats`) connected to Socket.io rooms (`joinShow` / `leaveShow` / `seatsUpdated`), non-color accessibility states, category price summary, reservation hold countdown (`/checkout/:bookingId`), Razorpay Checkout script integration, graceful `503` unconfigured gateway alert, and cancellation flow.
- **Bookings, Digital Tickets & Account:** Filterable customer booking history (`/bookings`), full booking & payment breakdown (`/bookings/:id`), print-friendly confirmed digital ticket (`/bookings/:id/confirmation` gated strictly on `status === "confirmed"` and `paymentStatus === "paid"`), personal watchlist (`/favorites`), profile updates (`/profile`), and role-protected `/login` & `/register`.
- **Admin Portal (`/admin/*`):** Platform statistics and INR revenue dashboard, movie CRUD, theater & screen seat-layout editor, show scheduler with INR category pricing, bookings directory, registered user directory, payment logs with refund trigger for `refund_pending` records, and review moderation.

### Backend (`server/`)
- **Authentication & User Profile:** Registration (`bcryptjs` hashing, `role: "user"` default), JWT login (`HS256`), stateless logout, `/api/auth/me`, `/api/users/profile` read/update, and auth rate limiting.
- **Catalog & Scheduling:** Public browsing/filtering/pagination for `Movies`, `Theaters` (with embedded `screens` and `seatLayout`), and `Shows` (with concurrent overlap prevention and automatic per-show `Seats` generation).
- **Real-Time Seat Management:** Atomic conditional seat locking (`lockExpiresAt`), multi-seat transactions, lazy and periodic expired lock cleanup without deleting persistent seat documents, and Socket.io broadcasts (`show_<showId>` rooms).
- **Bookings & Payments:** Server-side paise calculation, unique `bookingReference`, idempotent pending bookings, cancellation (`refund_pending` tracking), Razorpay Test Mode order/verify/failure/refund/webhook handlers, and delayed-payment reconciliation safety.
- **Watchlist, Reviews & Admin APIs:** Personal `Favorites`, `1–5` `Reviews` with computed movie ratings, admin moderation, user/booking/payment/review listings, and paise revenue statistics.

---

## Technology Stack

- **Frontend:** React.js (Vite), React Router (`react-router-dom`), Bootstrap (`bootstrap`), Axios (`axios`), React Icons (`react-icons`), Socket.io Client (`socket.io-client`)
- **Backend:** Node.js, Express.js, Mongoose, Socket.io, `jsonwebtoken`, `bcryptjs`, `express-rate-limit`, `razorpay`, `cors`, `dotenv`
- **Database:** MongoDB Atlas
- **Hosting & Tooling:** GitHub, Vercel (planned frontend), Render (planned backend)

---

## Project Structure

```text
IMovies/
├── client/
│   ├── src/
│   │   ├── assets/
│   │   │   ├── posters/
│   │   │   │   ├── horizon-echoes.svg
│   │   │   │   ├── monsoon-express.svg
│   │   │   │   └── paper-lanterns.svg
│   │   │   └── poster-fallback.svg
│   │   ├── components/
│   │   │   ├── AdminRoute.jsx
│   │   │   ├── ConfirmationDialog.jsx
│   │   │   ├── EmptyState.jsx
│   │   │   ├── ErrorMessage.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── Header.jsx
│   │   │   ├── Loader.jsx
│   │   │   ├── MovieCard.jsx
│   │   │   ├── Pagination.jsx
│   │   │   ├── ProtectedRoute.jsx
│   │   │   └── SeatLayout.jsx
│   │   ├── context/
│   │   │   ├── authContext.js
│   │   │   └── AuthContext.jsx
│   │   ├── hooks/
│   │   │   ├── useAsyncResource.js
│   │   │   ├── useAuth.js
│   │   │   └── useDebounce.js
│   │   ├── layouts/
│   │   │   ├── AdminLayout.jsx
│   │   │   └── CustomerLayout.jsx
│   │   ├── pages/
│   │   │   ├── admin/
│   │   │   │   ├── AdminBookingsPage.jsx
│   │   │   │   ├── AdminDashboardPage.jsx
│   │   │   │   ├── AdminMoviesPage.jsx
│   │   │   │   ├── AdminPaymentsPage.jsx
│   │   │   │   ├── AdminReviewsPage.jsx
│   │   │   │   ├── AdminShowsPage.jsx
│   │   │   │   ├── AdminTheatersPage.jsx
│   │   │   │   └── AdminUsersPage.jsx
│   │   │   ├── BookingConfirmationPage.jsx
│   │   │   ├── BookingDetailsPage.jsx
│   │   │   ├── BookingsPage.jsx
│   │   │   ├── CheckoutPage.jsx
│   │   │   ├── FavoritesPage.jsx
│   │   │   ├── HomePage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── MovieDetailsPage.jsx
│   │   │   ├── MoviesPage.jsx
│   │   │   ├── NotFoundPage.jsx
│   │   │   ├── ProfilePage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   └── SeatSelectionPage.jsx
│   │   ├── services/
│   │   │   ├── adminService.js
│   │   │   ├── api.js
│   │   │   ├── authService.js
│   │   │   ├── bookingPaymentService.js
│   │   │   ├── movieService.js
│   │   │   ├── razorpay.js
│   │   │   ├── socialService.js
│   │   │   ├── socket.js
│   │   │   └── theaterShowService.js
│   │   ├── utils/
│   │   │   ├── formatters.js
│   │   │   └── posters.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── .gitignore
│   ├── .oxlintrc.json
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── config/
│   │   ├── db.js
│   │   ├── razorpay.js
│   │   └── socket.js
│   ├── controllers/
│   │   ├── adminController.js
│   │   ├── authController.js
│   │   ├── bookingController.js
│   │   ├── favoriteController.js
│   │   ├── healthController.js
│   │   ├── movieController.js
│   │   ├── paymentController.js
│   │   ├── reviewController.js
│   │   ├── seatController.js
│   │   ├── showController.js
│   │   ├── theaterController.js
│   │   └── userController.js
│   ├── middleware/
│   │   ├── auth.js
│   │   ├── errorHandler.js
│   │   └── validate.js
│   ├── models/
│   │   ├── bookingModel.js
│   │   ├── favoriteModel.js
│   │   ├── movieModel.js
│   │   ├── paymentModel.js
│   │   ├── reviewModel.js
│   │   ├── seatModel.js
│   │   ├── showModel.js
│   │   ├── theaterModel.js
│   │   └── userModel.js
│   ├── routes/
│   │   ├── adminRoutes.js
│   │   ├── authRoutes.js
│   │   ├── bookingRoutes.js
│   │   ├── favoriteRoutes.js
│   │   ├── healthRoutes.js
│   │   ├── movieRoutes.js
│   │   ├── paymentRoutes.js
│   │   ├── reviewRoutes.js
│   │   ├── seatRoutes.js
│   │   ├── showRoutes.js
│   │   ├── theaterRoutes.js
│   │   └── userRoutes.js
│   ├── scripts/
│   │   ├── createAdmin.js
│   │   └── seed.js
│   ├── services/
│   │   ├── bookingService.js
│   │   ├── paymentService.js
│   │   └── seatService.js
│   ├── tests/
│   │   ├── authAndModels.test.js
│   │   ├── bookingPaymentSocket.test.js
│   │   ├── catalog.test.js
│   │   ├── socialAdminAndHealth.test.js
│   │   └── testHelper.js
│   ├── .env.example
│   ├── package-lock.json
│   ├── package.json
│   └── server.js
├── docs/
│   ├── api-reference.md
│   ├── er-diagram.md
│   ├── features.md
│   ├── mvc-pattern.md
│   ├── roles-and-responsibilities.md
│   ├── technical-architecture.md
│   └── user-flow.md
├── .gitignore
└── README.md
```

---

## Local Setup and Running

> **Windows PowerShell Note:** If script execution policy blocks `npm.ps1`, use `npm.cmd` instead of `npm` (for example, `npm.cmd install` and `npm.cmd run dev`).

### 1. Environment Variables

#### Backend (`server/.env`)
Copy `server/.env.example` to `server/.env` and fill in your credentials (`MONGODB_URI` and `JWT_SECRET` are required at startup):

```env
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/imovies?retryWrites=true&w=majority
MONGODB_DB_NAME=imovies
JWT_SECRET=replace_with_a_long_random_secret_key
JWT_EXPIRES_IN=1h
RAZORPAY_KEY_ID=rzp_test_replace_with_key_id
RAZORPAY_KEY_SECRET=replace_with_razorpay_key_secret
RAZORPAY_WEBHOOK_SECRET=replace_with_razorpay_webhook_secret
SEAT_LOCK_MINUTES=5
```

#### Frontend (`client/.env`)
Copy `client/.env.example` to `client/.env` if overriding the default backend base URL:

```env
VITE_API_URL=http://localhost:5000
```

### 2. Backend (`server/`)

Default URL: `http://localhost:5000`

```bash
cd server
npm install
npm run dev
```

### 3. Optional Seed & Admin Provisioning (`server/`)

Populate fictional sample movies, theaters, and future showtimes (safe to rerun; does not create user accounts or fake payments/reviews):

```bash
cd server
npm run seed
```

Create an administrator account with explicitly supplied credentials (never hardcoded):

```bash
cd server
npm run create-admin -- --name "Admin Name" --email "admin@example.com" --phone "9876543210" --password "StrongPasswordHere"
```

### 4. Backend Tests (`server/`)

Runs Node's built-in integration test suite against the dedicated `imovies_test` database:

```bash
cd server
npm test
```

### 5. Frontend (`client/`)

Default URL: `http://localhost:5173`

```bash
cd client
npm install
npm run dev
```

To lint and build the production bundle:

```bash
cd client
npm run lint
npm run build
```

---

## Known Limitations

- **Razorpay Live Test Mode:** Gateway flows are verified against a controlled mock gateway in automated backend tests; live Razorpay Test Mode checkout in the browser requires configuring valid test keys in `server/.env` (without them, `POST /api/payments/create-order` returns HTTP `503` and the checkout UI displays an unavailability banner).
- **Sample Poster Assets:** Seeded sample movies resolve automatically to original local SVG poster artwork in `client/src/assets/posters/`, while other movies with missing or failing image URLs fall back cleanly to `poster-fallback.svg` until hosted poster URLs are set in Admin Movies.
- **Stateless Logout:** `POST /api/auth/logout` is stateless; issued JWTs remain valid until `JWT_EXPIRES_IN` expires unless discarded by the client.
- **Notifications:** Email/SMS notifications are not yet implemented.

---

## Documentation

- [Technical Architecture](./docs/technical-architecture.md)
- [ER Diagram and Database Design](./docs/er-diagram.md)
- [Features Specification](./docs/features.md)
- [Roles and Responsibilities](./docs/roles-and-responsibilities.md)
- [User Flow Documentation](./docs/user-flow.md)
- [MVC Pattern Architecture](./docs/mvc-pattern.md)
- [API Reference](./docs/api-reference.md)
