# IMovies - Movie Ticket Booking Made Simple

IMovies is a full-stack MERN (`MongoDB`, `Express.js`, `React.js`, `Node.js`) movie ticket booking demonstration platform featuring fictional movies and cinemas, theater and show scheduling, real-time Socket.io seat locking, booking management, reviews, watchlists, configurable Demo / Razorpay Test Mode payment handling, optional email notifications, and administrator reporting.

---

## Current Status

- **Architecture, API & Guides (`docs/`):** Complete across nine Markdown documents plus 20 verified UI screenshots in `docs/screenshots/`.
- **Database & Backend (`server/`):** Implemented and verified against MongoDB Atlas (`imovies_test`), including all nine Mongoose models, authentication & RBAC, user profile, movie/theater/show CRUD, atomic seat locking, Socket.io live room updates, bookings, configurable `PAYMENT_MODE=demo | razorpay`, optional Resend HTTPS email notifications, favorites, reviews, admin listings/moderation/statistics, seed script, and 14 automated integration tests.
- **Frontend (`client/`):** Implemented with React, Vite, Bootstrap (`data-bs-theme="dark"`), React Router, Axios, React Icons, and `socket.io-client` across customer discovery, bespoke SVG sample movie posters, real-time seat selection, countdown checkout, print-friendly confirmed digital tickets, booking history, watchlist, customer profile, and the complete administrator portal.
- **Payment Gateway Status:**
  - **Simulated Demo Mode (`PAYMENT_MODE=demo`):** Explicitly restricted to isolated demo/test databases (`imovies_demo`, `imovies_test`), supporting simulated `success`, `failed`, and `cancelled` checkout flows and demo refunds without collecting card/UPI/banking details.
  - **Razorpay Test Mode (`PAYMENT_MODE=razorpay`):** Order creation, HMAC signature verification, refunds, and webhooks are implemented and verified backend-side against a **controlled mock gateway** (`rzp_live_*` credentials are blocked). Live external Razorpay checkout and webhooks remain unverified until `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are added.
- **Notifications:** Optional HTTPS transactional email delivery (via Resend `https://api.resend.com/emails`) is implemented for booking confirmations, cancellations, and refunds without invalidating confirmed bookings on delivery failures. SMS delivery is not implemented.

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
- **Bookings & Payments:** Server-side paise calculation, unique `bookingReference`, idempotent pending bookings, cancellation (`refund_pending` tracking), explicit `PAYMENT_MODE=demo | razorpay` support (`demo` isolated to demo/test DBs with simulated failures/refunds; `razorpay` blocking live keys), Razorpay webhook handlers, optional deduped transactional email notifications, and delayed-payment reconciliation safety.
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
│   │   ├── emailService.js
│   │   ├── paymentService.js
│   │   └── seatService.js
│   ├── tests/
│   │   ├── authAndModels.test.js
│   │   ├── bookingPaymentSocket.test.js
│   │   ├── catalog.test.js
│   │   ├── demoAndNotifications.test.js
│   │   ├── socialAdminAndHealth.test.js
│   │   └── testHelper.js
│   ├── .env.example
│   ├── package-lock.json
│   ├── package.json
│   └── server.js
├── docs/
│   ├── screenshots/                # 20 verified UI screenshots
│   ├── api-reference.md
│   ├── demo-guide.md
│   ├── deployment.md
│   ├── er-diagram.md
│   ├── features.md
│   ├── mvc-pattern.md
│   ├── roles-and-responsibilities.md
│   ├── technical-architecture.md
│   └── user-flow.md
├── client/vercel.json
├── render.yaml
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
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/imovies_demo?retryWrites=true&w=majority
MONGODB_DB_NAME=imovies_demo
JWT_SECRET=replace_with_a_long_random_secret_key
JWT_EXPIRES_IN=1h
PAYMENT_MODE=demo
RAZORPAY_KEY_ID=rzp_test_replace_with_key_id
RAZORPAY_KEY_SECRET=replace_with_razorpay_key_secret
RAZORPAY_WEBHOOK_SECRET=replace_with_razorpay_webhook_secret
RESEND_API_KEY=re_replace_with_resend_api_key
EMAIL_FROM=IMovies Demo <noreply@example.com>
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

## Application Screenshots

All 20 captured desktop (`1280x800`) and mobile (`390x844`) views are stored in [`docs/screenshots/`](./docs/screenshots):

| Customer Journey | Admin & Mobile Views |
| :--- | :--- |
| ![Home](./docs/screenshots/01-home.png) | ![Admin Dashboard](./docs/screenshots/13-admin-dashboard.png) |
| ![Movies Catalog](./docs/screenshots/04-movie-listings.png) | ![Admin Movies](./docs/screenshots/14-admin-movies.png) |
| ![Seat Selection](./docs/screenshots/07-seat-selection.png) | ![Admin Bookings](./docs/screenshots/18-admin-bookings.png) |
| ![Demo Checkout](./docs/screenshots/08-checkout.png) | ![Mobile Home](./docs/screenshots/19-mobile-home.png) |
| ![Demo Ticket Confirmation](./docs/screenshots/09-booking-confirmation.png) | ![Mobile Seat Selection](./docs/screenshots/20-mobile-seat-selection.png) |

---

## Known Limitations

- **Payments (Demo Mode vs. Live Razorpay):** Interactive browser checkout in this demonstration environment uses `PAYMENT_MODE=demo` on an isolated demonstration database (`imovies_demo` / `imovies_test`), clearly labeled *Demo Payment - No real money involved*. Real Razorpay Test Mode checkout and live external webhooks require verified `rzp_test_*` and webhook secrets in server environment variables; `rzp_live_*` credentials are blocked.
- **Email & SMS Notifications:** Email delivery via Resend requires configuring `RESEND_API_KEY` and `EMAIL_FROM` (otherwise bookings skip email delivery and never falsely report sent emails); SMS notifications are not implemented.
- **Stateless Logout:** `POST /api/auth/logout` clears client credentials; issued JWTs remain cryptographically valid until `JWT_EXPIRES_IN` expires.
- **Free Cloud Hosting:** Render free-tier web services sleep after inactivity (causing a 30–60s cold start on first request). See [Deployment Guide](./docs/deployment.md).

---

## Documentation

- [Technical Architecture](./docs/technical-architecture.md)
- [ER Diagram and Database Design](./docs/er-diagram.md)
- [Features Specification](./docs/features.md)
- [Roles and Responsibilities](./docs/roles-and-responsibilities.md)
- [User Flow Documentation](./docs/user-flow.md)
- [MVC Pattern Architecture](./docs/mvc-pattern.md)
- [API Reference](./docs/api-reference.md)
- [Deployment Guide (Vercel, Render & MongoDB Atlas)](./docs/deployment.md)
- [Demo Recording Guide](./docs/demo-guide.md)
