# IMovies Demo Recording Guide (4–6 Minutes)

Use this step-by-step walkthrough and narration script when recording a screen demonstration of **IMovies - Movie Ticket Booking Made Simple**.

---

## Pre-Recording Preparation

1. Start MongoDB-connected backend in Demo Mode against the isolated `imovies_test` / `imovies_demo` database:
   ```powershell
   cd server
   $env:MONGODB_DB_NAME = "imovies_demo"
   $env:PAYMENT_MODE = "demo"
   npm.cmd run seed
   npm.cmd run dev
   ```
2. Provision one private demo admin account cleanly (do not show passwords during recording):
   ```powershell
   $env:MONGODB_DB_NAME = "imovies_demo"
   node scripts/createAdmin.js --name "IMovies Admin" --email "<admin-email>" --phone "9000011223" --password "<admin-password>"
   ```
3. Start the Vite frontend:
   ```powershell
   cd client
   npm.cmd run dev
   ```
4. Open `http://localhost:5173/` at `1280x800` (and keep a second browser window/tab ready on `/shows/<id>/seats` to demonstrate real-time Socket.io seat locking).

---

## Walkthrough Sequence & Narration (Target: ~5 Minutes)

### 1. Introduction & Architecture (0:00 – 0:45)
- **Action:** Show the Homepage (`http://localhost:5173/`) and scroll slowly past the hero banner, Now Showing, and Upcoming sections.
- **Narration:**
  > "Welcome to IMovies — Movie Ticket Booking Made Simple. This is a full-stack MERN demonstration platform built with React, Vite, Bootstrap, Node.js, Express, MongoDB Atlas, and Socket.io. Notice the platform displays fictional sample films and theaters and clearly runs in demonstration mode with no real-money transactions."

### 2. Movie Discovery, Filtering & Details (0:45 – 1:30)
- **Action:** Use the quick search bar or click `Movies` (`/movies`), demonstrate filtering by genre/rating/sort order, clear filters, and open **Horizon Echoes** (`/movies/:id`). Show cast, synopsis, IST showtimes, and reviews section.
- **Narration:**
  > "On the Browse Movies page, users can search titles, filter by genre, language, city, date range, and rating, and sort results using backend pagination. Opening a film like Horizon Echoes displays full metadata, customer ratings, watchlist toggling, and upcoming showtimes converted to IST."

### 3. Customer Registration & Login (1:30 – 2:05)
- **Action:** Click `Register` (`/register`), register a synthetic demo customer, then sign in on `/login`.
- **Narration:**
  > "Next, let's register a customer account and sign in. Passwords are hashed on the backend using bcryptjs, and authenticated requests use signed JWT tokens checked against Express middleware."

### 4. Real-Time Seat Selection with Socket.io (2:05 – 3:00)
- **Action:** Open `/movies/:id/shows` -> click `Select Seats`. Show `"Live updates active"`. Select two seats (`A1` Regular and `C1` Premium) and point out accessible seat styling and category pricing. Optionally show a second open tab updating live when seats lock.
- **Narration:**
  > "Selecting a show opens the real-time seat map connected to a dedicated Socket.io show room. Different seat categories carry category-specific pricing, and non-color indicators distinguish available, selected, locked, and booked states. When seats are reserved, MongoDB atomic updates and transactions prevent double-booking and broadcast live updates to other viewers immediately."

### 5. Demo Mode Checkout, Digital Ticket & Watchlist (3:00 – 4:00)
- **Action:** Click `Continue to Checkout` (`/checkout/:bookingId`). Point out the countdown hold timer, server-calculated integer paise total, and `"Demo Payment - No real money involved"` banner. Click `Simulate Failure` to show failure tracking, then click `Complete Demo Payment` -> view `/bookings/:id/confirmation` (and Print button). Visit `/bookings` and `/favorites` and `/profile`.
- **Narration:**
  > "On checkout, totals are always calculated strictly on the server from seat records, and a countdown tracks the temporary seat lock. Because Razorpay onboarding isn't configured in this demo environment, explicit `PAYMENT_MODE=demo` enables a safe, isolated simulated checkout—zero card or bank details are collected. We can test failure handling or confirm a booking to generate a printable digital demo ticket, then manage reservations, favorites, and profile details."

### 6. Administrator Dashboard & Catalog CRUD (4:00 – 5:00)
- **Action:** Log out and sign in as administrator -> `/admin`. Show entity counts, booking breakdown, and INR settlement summary (`Includes Demo / Simulated` breakdown). Briefly open `/admin/movies`, `/admin/theaters`, `/admin/shows`, and `/admin/bookings`.
- **Narration:**
  > "Signing into the role-protected administrator portal provides live platform metrics—including clear separation of simulated demo revenue—plus full CRUD screens for movies, theater seat layouts, overlap-checked show scheduling, booking oversight, payment logs, and review moderation."

### 7. Closing Summary & Limitations (5:00 – 5:30)
- **Action:** Briefly return to GitHub repository / `README.md` or architectural summary.
- **Narration:**
  > "All booking transactions, seat locks, RBAC rules, and webhook/email safeguards are backed by 14 passing Node integration tests on an isolated test database. Known limitations include demo-mode checkout instead of live Razorpay transactions, optional email delivery via Resend when keys are configured, and Render free-tier cold starts when hosted publicly. The full source and documentation are available on GitHub at Yuvraj-Saini90/IMovies. Thank you for watching."

---

*Note: This document provides a structured guide for manual screen recording; no video recording file is generated automatically.*
