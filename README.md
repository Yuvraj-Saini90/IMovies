# IMovies - Movie Ticket Booking Made Simple

IMovies is a full-stack MERN (`MongoDB`, `Express.js`, `React.js`, `Node.js`) movie ticket booking web application designed to support movie browsing, showtime scheduling, real-time seat selection, and test-mode online payments.

---

## Current Status

- **Architecture & Documentation:** Complete across six design documents in `docs/`.
- **Frontend (`client/`):** Initialized with React and Vite (JavaScript), displaying a minimal starter page (`IMovies` — `Movie ticket booking made simple.`).
- **Backend (`server/`):** Initialized with Node.js and Express (`type: "module"`), providing `GET /` and `GET /api/health` endpoints with CORS and JSON support.
- **Pending Implementation:** Database integration (MongoDB Atlas / Mongoose), authentication and RBAC, movie/theater/show APIs, real-time seat locking (Socket.io), booking workflows, and Razorpay Test Mode payment integration are **planned but not implemented yet**.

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
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── .env.example
│   ├── package-lock.json
│   ├── package.json
│   └── server.js
├── docs/
│   ├── technical-architecture.md
│   ├── er-diagram.md
│   ├── features.md
│   ├── roles-and-responsibilities.md
│   ├── user-flow.md
│   └── mvc-pattern.md
├── .gitignore
└── README.md
```

---

## Local Setup and Running

> **Windows PowerShell Note:** If script execution policy blocks `npm.ps1`, use `npm.cmd` instead of `npm` (for example, `npm.cmd install` and `npm.cmd run dev`).

### 1. Frontend (`client/`)

Default local URL: `http://localhost:5173`

```bash
cd client
npm install
npm run dev
```

### 2. Backend (`server/`)

Default local port: `5000` (`http://localhost:5000`)

```bash
cd server
npm install
npm run dev
```

Available starter endpoints:
- `GET /` — Returns a JSON welcome message
- `GET /api/health` — Returns server health status JSON

### Optional Environment Configuration

The backend starts with default values (`PORT=5000`, `CLIENT_URL=http://localhost:5173`) even without a `.env` file. To override these locally, copy `server/.env.example` to `server/.env` and update the values as needed:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
```

---

## Planned Core Features

- **User Authentication & RBAC:** Account registration (`role: "user"` default), password hashing (`bcryptjs`), and JWT-based authentication with shared `Users` collection RBAC (`user` and `admin`).
- **Movie & Show Browsing:** Search and filter movies by title, genre, language, theater location, and ratings (derived from user reviews in Phase 2), with local-timezone showtime display.
- **Theater & Show Management:** Admin management of theaters, embedded screens and seat layouts, non-overlapping show schedules, and category-based ticket pricing stored in integer paise.
- **Real-Time Seat Selection:** Interactive seat layouts backed by atomic seat locking (`lockExpiresAt`), automatic lock expiration release without deleting persistent seat documents, and live Socket.io updates.
- **Bookings & Payments:** Server-side paise total calculation, unique `bookingReference` generation, Razorpay Test Mode order creation and HMAC-SHA256 verification, transactional confirmation, idempotent retries/refunds, and booking cancellation.
- **Phase 2 Enhancements:** Watchlist (`Favorites`), movie reviews and ratings (`Reviews`), full Admin Dashboard UI with basic booking and revenue statistics, booking rescheduling (via cancellation and rebooking), automated gateway refund confirmation, and email notifications (with optional SMS extension).

---

## Technology Stack

- **Frontend:** React.js (Vite), HTML5, CSS3, JavaScript, Bootstrap, Custom CSS, React Router, Axios, Socket.io Client
- **Backend:** Node.js, Express.js, Mongoose, Socket.io, `jsonwebtoken`, `bcryptjs`, Razorpay Node SDK
- **Database:** MongoDB Atlas
- **Hosting & Tooling:** GitHub, Vercel (frontend), Render (backend)

---

## Architecture Overview

IMovies follows a client-server **Model-View-Controller (MVC)** design:
- **View Layer (`client/`):** React.js (Vite) single-page application communicating with the backend over Axios (REST + JWT) and Socket.io (real-time seat availability per show room).
- **Controller, Routing & Service Layers (`server/`):** Express routes and middleware (`verifyToken`, `requireRole`, validation, rate limiting, centralized error handling) coordinate controllers and focused services for atomic seat locking, booking transactions, and Razorpay Test Mode verification.
- **Model Layer (`server/models/`):** Nine MongoDB collections managed with Mongoose (`Users`, `Movies`, `Theaters`, `Shows`, `Seats`, `Bookings`, `Payments`, `Reviews`, `Favorites`).

---

## Planned Development Phases

### Phase 1: Core MVP
- Express MVC setup, MongoDB Atlas connection, and authentication/RBAC middleware
- Movie, theater, and show models with public browsing/filtering and basic admin APIs
- Real-time seat layout, atomic seat locking, expiration release, and Socket.io updates
- Pending booking creation, Razorpay Test Mode checkout and server-side verification, transactional booking confirmation, booking history, and cancellation (`refund_pending` tracking)
- Initial deployment setup for Vercel and Render

### Phase 2: Enhancements
- Watchlist (`Favorites`) and movie reviews/ratings (`Reviews`)
- Automated Razorpay refund confirmation (`refund_pending` to `refunded`) and booking rescheduling (cancellation + rebooking)
- Full Admin Dashboard UI (catalog management, user management, review moderation, booking oversight, and basic revenue statistics)
- Notification service for booking confirmations, ticket details, receipts, cancellations, and upcoming movie alerts (email primary, SMS optional future extension)

---

## Documentation

- [Technical Architecture](./docs/technical-architecture.md)
- [ER Diagram and Database Design](./docs/er-diagram.md)
- [Features Specification](./docs/features.md)
- [Roles and Responsibilities](./docs/roles-and-responsibilities.md)
- [User Flow Documentation](./docs/user-flow.md)
- [MVC Pattern Architecture](./docs/mvc-pattern.md)
