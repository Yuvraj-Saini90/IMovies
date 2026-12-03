# IMovies - Movie Ticket Booking Made Simple

IMovies is a full-stack MERN (`MongoDB`, `Express.js`, `React.js`, `Node.js`) movie ticket booking web application supporting movie browsing, theater and show scheduling, real-time seat locking, booking management, reviews, watchlists, admin reporting, and Razorpay Test Mode payments.

---

## Current Status

- **Architecture & API Documentation:** Complete across seven documents in `docs/`.
- **Database & Backend (`server/`):** Implemented and verified against MongoDB Atlas (`imovies_test`), including all nine Mongoose models, authentication & RBAC, user profile, movie/theater/show CRUD, atomic seat locking, Socket.io live room updates, bookings, Razorpay Test Mode integration, favorites, reviews, admin statistics, seed script, and automated integration tests.
- **Payment Gateway Status:** Razorpay Test Mode order creation, HMAC signature verification, refunds, and webhooks are implemented and verified using a **controlled mock gateway**. Live Razorpay Test Mode testing is pending until `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are added to `server/.env`.
- **Frontend (`client/`):** Initialized with React and Vite (starter page only); full UI pages for browsing, seat maps, checkout, profile, and admin dashboard are pending.
- **Notifications:** Email/SMS notification delivery is planned for a later phase and not yet implemented.

---

## Implemented Backend Features

- **Authentication & User Profile:** Registration (`bcryptjs` hashing, `role: "user"` default), JWT login (`HS256`), stateless logout, `/api/auth/me`, `/api/users/profile` read/update, and auth rate limiting.
- **Catalog & Scheduling:** Public browsing/filtering/pagination for `Movies`, `Theaters` (with embedded `screens` and `seatLayout`), and `Shows` (with concurrent overlap prevention and automatic per-show `Seats` generation).
- **Real-Time Seat Management:** Atomic conditional seat locking (`lockExpiresAt`), multi-seat transactions, lazy and periodic expired lock cleanup without deleting persistent seat documents, and Socket.io broadcasts (`show_<showId>` rooms).
- **Bookings & Payments:** Server-side paise calculation, unique `bookingReference`, idempotent pending bookings, cancellation (`refund_pending` tracking), Razorpay Test Mode order/verify/failure/refund/webhook handlers, and delayed-payment reconciliation safety.
- **Watchlist, Reviews & Admin APIs:** Personal `Favorites`, `1–5` `Reviews` with computed movie ratings, admin moderation, user/booking/payment listings, and paise revenue statistics.

---

## Technology Stack

- **Frontend:** React.js (Vite), HTML5, CSS3, JavaScript (ES6+)
- **Backend:** Node.js, Express.js, Mongoose, Socket.io, `jsonwebtoken`, `bcryptjs`, `express-rate-limit`, `razorpay`, `cors`, `dotenv`
- **Database:** MongoDB Atlas
- **Hosting & Tooling:** GitHub, Vercel (planned frontend), Render (planned backend)

---

## Project Structure

```text
IMovies/
├── client/
│   ├── src/
│   │   ├── App.css
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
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

### 1. Environment Variables (`server/.env`)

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

---

## Known Limitations

- **Frontend UI:** Only the initial React + Vite starter page is implemented; feature UI pages are pending.
- **Razorpay Live Test Mode:** Gateway flows are verified against a controlled mock gateway; live Razorpay Test Mode verification requires configuring real test keys in `server/.env`.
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
