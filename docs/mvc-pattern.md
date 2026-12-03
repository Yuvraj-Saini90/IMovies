# MVC Pattern Architecture - IMovies

This document describes how the **Model-View-Controller (MVC)** architectural pattern will be applied to **IMovies**. It reflects the **planned** MERN stack implementation and aligns with [technical-architecture.md](./technical-architecture.md), [er-diagram.md](./er-diagram.md), [features.md](./features.md), [roles-and-responsibilities.md](./roles-and-responsibilities.md), and [user-flow.md](./user-flow.md).

---

## 1. MVC Overview Diagram

```mermaid
flowchart LR
    subgraph View["View Layer (React + Vite)"]
        Pages["Pages & UI Components"]
        Axios["Axios API Services"]
        SocketClient["Socket.io Client"]
    end

    subgraph Express["Controller & Routing Layer (Node.js + Express)"]
        Routes["Express Routes (/api/*)"]
        Middleware["Auth, RBAC, Validation & Error Middleware"]
        Controllers["Controllers"]
        Services["Services (Seat Lock, Booking, Payment)"]
        SocketServer["Socket.io Server (show_{showId})"]
    end

    subgraph Model["Model Layer (Mongoose ODM)"]
        Schemas["9 Mongoose Models (Users, Movies, Theaters, Shows, Seats, Bookings, Payments, Reviews, Favorites)"]
    end

    DB[("MongoDB Atlas")]
    Razorpay["Razorpay Test Mode"]

    Pages --> Axios
    Pages <--> SocketClient
    Axios -- "HTTP + JWT (JSON)" --> Routes
    Routes --> Middleware --> Controllers
    Controllers --> Schemas
    Controllers --> Services --> Schemas
    Services <--> Razorpay
    Services --> SocketServer
    SocketClient <-- "Real-Time seatsUpdated" --> SocketServer
    Schemas <--> DB
```

---

## 2. Model Layer

The Model layer will use **Mongoose** schemas on the Express backend to define document structures, field validations, `ObjectId` references, indexes, and database queries against MongoDB Atlas across the nine collections:

- **User (`Users`):** Shared model for both customers and administrators using `role` (`"user"` or `"admin"`), `name`, unique `email`, `phone`, `passwordHash`, and timestamps. No separate Admin model is used.
- **Movie (`Movies`):** Stores `title`, `description`, `genre`, `language`, `duration`, `cast`, `director`, `certification`, `releaseDate`, `posterUrl`, `trailerUrl`, and `createdAt`. Average ratings are derived from `Reviews` in Phase 2 rather than stored on `Movies`.
- **Theater (`Theaters`):** Stores `name`, `location`, embedded `screens` (screen details and base `seatLayout`), and `createdAt`.
- **Show (`Shows`):** References `movieId` and `theaterId` (`screenNumber`), storing UTC `startTime` and `endTime`, `ticketPrices` in integer paise, and `status` (`"scheduled"`, `"cancelled"`, `"completed"`).
- **Seat (`Seats`):** Persistent per-show seat documents (`showId`, `seatNumber`, `category`, `price` in paise, `status`: `"available"` / `"locked"` / `"booked"`, `lockedBy`, `lockExpiresAt`, `bookingId`) with a compound unique index on `(showId, seatNumber)`. Expired locks reset seats to `"available"` rather than deleting documents via a TTL index.
- **Booking (`Bookings`):** References `userId`, `showId`, and `seatIds`, with unique `bookingReference`, server-calculated `totalAmount` in paise, `status` (`"pending"`, `"confirmed"`, `"cancelled"`, `"expired"`), `paymentStatus` (`"pending"`, `"paid"`, `"failed"`, `"refunded"`), and timestamps.
- **Payment (`Payments`):** References `bookingId`, with unique `gatewayOrderId`, sparse unique `gatewayPaymentId`, `amount` in paise, `currency`, `paymentMethod`, `status` (`"created"`, `"success"`, `"failed"`, `"refund_pending"`, `"refunded"`), `paidAt`, and `createdAt`. A partial unique index on `{ bookingId: 1 }` across `["success", "refund_pending", "refunded"]` prevents duplicate settled payments even after a refund.
- **Review (`Reviews`):** References `userId` and `movieId`, validating `rating` between `1` and `5`, with a unique compound index on `(userId, movieId)`.
- **Favorite (`Favorites`):** References `userId` and `movieId`, with a unique compound index on `(userId, movieId)`.

---

## 3. View Layer

**React.js (Vite)** serves as the application's View (presentation) layer, styled with Bootstrap and custom CSS and navigated via React Router.

### Planned Pages and Components
- **Home and Movie Listings:** Browse available and upcoming movies, search by title, and filter by genre, language, theater location, and ratings (Phase 2).
- **Registration and Login:** Signup (`role: "user"` default) and login forms managing client auth state via React Context.
- **Movie Details and Showtimes:** Movie information, trailer link, local-timezone showtimes grouped by theater, and user reviews.
- **Seat Selection:** Interactive screen layout showing `available`, selected, `locked`, and `booked` seats by `seatNumber` and category.
- **Payment Checkout:** Booking summary with server-calculated amount and Razorpay Test Mode checkout trigger.
- **Booking Confirmation:** Digital ticket display with `bookingReference`, show details, and reserved seat numbers.
- **Booking History:** List of user bookings (`pending`, `confirmed`, `cancelled`, `expired`) with eligible cancellation controls.
- **User Profile:** View and update personal account details.
- **Watchlist and Reviews (Phase 2):** Dedicated saved-movies watchlist page and movie review creation/editing/deletion components.
- **Admin Dashboard (Phase 2):** Protected interface for managing movies, theaters, screens, shows, users, bookings, payment/refund tracking, review moderation, and basic revenue statistics.

### API and Real-Time Communication
- **Axios:** Configured API service modules attach the stored JWT (`Authorization: Bearer <token>`) to protected requests and parse JSON responses or error messages for UI state updates.
- **Socket.io Client:** When viewing a show's seat layout, the client joins the `show_<showId>` room and listens for `seatsUpdated` events to update seat statuses in real time without manual page reloads.

---

## 4. Controller Layer

Express controllers act as the coordination layer between incoming HTTP requests and database operations. Controllers parse request parameters, ensure input is validated, delegate complex multi-step workflows to service functions, and return consistent JSON responses.

Dedicated **services** are reserved only for operations requiring coordination across multiple models, transactions, or external APIs (such as atomic seat locking/expiration release, transactional booking confirmation/cancellation, Razorpay order/signature verification/refunds, and Phase 2 notifications). Simpler CRUD endpoints interact directly with Mongoose models.

### Planned Controller Responsibilities
- **Auth Controller:** Handles user registration (`bcryptjs` hashing, forcing `role: "user"`), login verification, JWT generation, and current-user lookup.
- **User Controller:** Retrieves and updates authenticated user profile data and supports admin user management in Phase 2.
- **Movie Controller:** Lists, searches, and filters movies, fetches single movie details (including aggregated `Reviews` ratings in Phase 2), and handles admin movie CRUD.
- **Theater Controller:** Handles admin creation/updates of theaters, embedded screens, and base seat layouts, plus theater listing by location.
- **Show Controller:** Queries scheduled shows for movies/theaters, validates non-overlapping showtimes on `(theaterId, screenNumber)`, and triggers initial `Seats` creation via service logic.
- **Seat Controller:** Returns show seat layouts (releasing any expired locks first) and delegates temporary seat locking/release to the seat management service.
- **Booking Controller:** Coordinates pending booking creation, server-side paise total calculation, user booking history, eligible cancellations, and admin booking oversight.
- **Payment Controller:** Creates Razorpay Test Mode orders (`gatewayOrderId`), triggers server-side HMAC-SHA256 verification and transactional confirmation, handles idempotent retries, and tracks `refund_pending` / `refunded` transitions.
- **Review Controller (Phase 2):** Manages user review submission, editing, deletion, and admin moderation.
- **Favorite Controller (Phase 2):** Adds, lists, and removes watchlist movies for the authenticated user.

---

## 5. Routing Layer

Express routes map REST API endpoints and HTTP methods to controller functions, applying authentication, RBAC, and validation middleware where required.

> **Architecture Note:** Although some backend MVC references describe server routing as the backend View layer, in this MERN architecture **React.js** serves as the presentation (View) layer, while Express routes act purely as the API request routing layer returning JSON payloads.

### HTTP Methods and Representative Endpoints

| Method | Purpose | Representative IMovies Endpoints |
| :--- | :--- | :--- |
| **GET** | Retrieve resources | `GET /api/movies`, `GET /api/shows/:id/seats`, `GET /api/bookings/my` |
| **POST** | Create resources or trigger actions | `POST /api/auth/register`, `POST /api/seats/lock`, `POST /api/payments/verify` |
| **PUT** | Replace or fully update a resource | `PUT /api/movies/:id`, `PUT /api/theaters/:id` |
| **PATCH** | Partially update a resource or state | `PATCH /api/users/profile`, `PATCH /api/bookings/:id/cancel` |
| **DELETE** | Remove a resource | `DELETE /api/favorites/:movieId`, `DELETE /api/reviews/:id` |

---

## 6. Middleware

Express middleware executes sequentially before or after controllers to enforce security, validation, and consistent error responses:

- **JWT Authentication (`verifyToken`):** Reads the `Authorization: Bearer <token>` header, verifies the JWT signature and expiry, and attaches user identity (`_id`, `role`) to `req.user`.
- **Role-Based Authorization (`requireRole`):** Checks `req.user.role` against allowed roles (for example, `requireRole("admin")` on theater/show/movie management routes).
- **Resource Ownership Validation:** Ensures standard users can read or modify only records they own (comparing `resource.userId` with `req.user._id` on bookings, profiles, favorites, and reviews).
- **Request Validation:** Validates required fields, data types, rating bounds (`1–5`), non-negative integer paise values, and sanitizes payloads against XSS and NoSQL injection (`$` / `.` keys).
- **Rate Limiting:** Restricts repeated requests on sensitive endpoints such as login, registration, and booking/payment actions.
- **Centralized Error Handling:** Catches errors forwarded via `next(err)` from `async/await` handlers and returns uniform JSON error responses without leaking stack traces or secrets in production.

### HTTP 401 vs. 403 Distinction
- **401 Unauthorized:** Returned when authentication fails—no token is provided, the JWT is malformed, the signature is invalid, or the token has expired.
- **403 Forbidden:** Returned when the user is authenticated (`401` passed), but lacks permission for the requested action—such as a `"user"` requesting an `"admin"` route or attempting to cancel another user's booking.

---

## 7. Request and Response Workflow

A standard request flows through the architecture as follows:

`User interaction in React` → `Axios HTTP request` → `Express route` → `Middleware` → `Controller` → `Service (when required)` → `Mongoose model` → `MongoDB Atlas` → `JSON response` → `Updated React interface`

### Example 1: Retrieving Available Movies (Simple Read)
1. A visitor selects a genre (`"Action"`) and city (`"Hyderabad"`) in the React movie listing page.
2. Axios sends `GET /api/movies?genre=Action&city=Hyderabad`.
3. The movie route passes optional query validation middleware and invokes `movieController.getMovies`.
4. `movieController` queries `Movies` (and matching `Shows` / `Theaters.location` via Mongoose) without needing a separate service.
5. MongoDB Atlas returns the matching documents, Express sends `200 OK` with JSON movie data, and React renders the filtered movie cards.

### Example 2: Booking Selected Seats and Verifying Payment (Transactional Flow)
1. An authenticated user selects seats `["A1", "A2"]` for a show in React and clicks **Proceed to Pay**.
2. Axios sends `POST /api/bookings/lock` with `{ showId, seatIds }` and the user's JWT.
3. Express routes the request through `verifyToken` and request validation middleware to `bookingController`.
4. The booking/seat service executes atomic `findOneAndUpdate` checks inside a MongoDB transaction confirming each seat is `"available"` (or `"locked"` with `lockExpiresAt <= now`), sets `status: "locked"`, `lockedBy`, and `lockExpiresAt`, calculates `totalAmount` in integer paise from DB `Seats.price`, creates a `pending` `Bookings` document with a unique `bookingReference`, and broadcasts `seatsUpdated` to `show_<showId>` via Socket.io.
5. React displays the server-calculated summary and requests `POST /api/payments/create-order`; the payment service creates a Razorpay Test Mode order (`gatewayOrderId`) and logs a `Payments` document (`status: "created"`).
6. After Razorpay test checkout completes, React sends `POST /api/payments/verify`. The payment service verifies the HMAC-SHA256 signature and confirms the lock has not expired:
   - If valid and locked by the user, a MongoDB transaction sets `Payments.status: "success"`, `Bookings.status: "confirmed"` (`paymentStatus: "paid"`), and `Seats.status: "booked"`, then emits `seatsUpdated`.
   - If the lock expired and seats were already reallocated, existing seats are never overwritten and the payment is marked `"refund_pending"` for reconciliation/refund.
7. Express returns `200 OK` with booking confirmation details, and React renders the digital ticket with `bookingReference`.

### Sequence Diagram (Seat Lock, Checkout, and Verification)

```mermaid
sequenceDiagram
    participant U as User (React View)
    participant API as Express Route & Middleware
    participant CS as Controller & Service
    participant DB as Mongoose / MongoDB Atlas
    participant RP as Razorpay Test Mode
    participant IO as Socket.io Room

    U->>API: POST /api/bookings/lock (JWT, showId, seatIds)
    API->>CS: verifyToken + validate -> bookingController
    CS->>DB: Atomic lock (available or expired lockExpiresAt) + create pending Booking (paise)
    DB-->>CS: Locked Seats & Booking (bookingReference)
    CS->>IO: Emit seatsUpdated (locked)
    CS-->>U: 201 Created (booking summary & totalAmount)

    U->>API: POST /api/payments/create-order (bookingId)
    API->>CS: verifyToken -> paymentController
    CS->>RP: Create test order (amount in paise)
    RP-->>CS: gatewayOrderId
    CS->>DB: Save Payment (status: created)
    CS-->>U: 200 OK (gatewayOrderId)

    U->>RP: Complete Test Checkout Modal
    U->>API: POST /api/payments/verify (orderId, paymentId, signature)
    API->>CS: verifyToken -> paymentController
    CS->>CS: Verify HMAC-SHA256 signature
    CS->>DB: Transaction: Payment=success, Booking=confirmed, Seats=booked
    DB-->>CS: Committed
    CS->>IO: Emit seatsUpdated (booked)
    CS-->>U: 200 OK (Confirmed Ticket)
```

---

## 8. Proposed Folder Structure

The following planned repository structure separates frontend views, backend MVC modules, and documentation (these code directories will be created in upcoming implementation tasks):

```text
IMovies/
├── client/
│   └── src/
│       ├── pages/        # Route-level React views (Home, MovieDetails, SeatSelection, Checkout, Admin)
│       ├── components/   # Reusable UI components (Navbar, MovieCard, SeatMap, TicketCard)
│       ├── services/     # Axios API clients and Socket.io connection helpers
│       └── context/      # React Context providers (AuthContext, BookingContext)
├── server/
│   ├── config/           # Database connection (MongoDB Atlas), Razorpay, and environment setup
│   ├── models/           # Mongoose schemas and indexes for the 9 collections
│   ├── controllers/      # Request handlers coordinating validation, services, and JSON responses
│   ├── routes/           # Express router definitions mapping HTTP endpoints to controllers
│   ├── middleware/       # JWT auth, RBAC role checks, input validation, rate limiting, error handler
│   └── services/         # Complex business logic (seat locking, booking transactions, payments, alerts)
└── docs/                 # Project architecture, ER diagram, features, roles, user flow, and MVC docs
```

---

## 9. Advantages of MVC

- **Separation of Concerns:** Keeps UI rendering (React), request handling (Express controllers/routes), and data rules (Mongoose models) cleanly isolated.
- **Maintainability:** Changes to Mongoose schemas, API validation, or React components remain localized without breaking unrelated layers.
- **Scalability:** Clear boundaries allow adding Phase 2 modules (reviews, watchlist, notifications, admin analytics) without restructuring the core MVP.
- **Reusability:** Shared Mongoose models, Express middleware (`verifyToken`, `requireRole`), and React UI components (`SeatMap`, `MovieCard`) can be reused across features.
- **Independent Testing:** Models, services, controllers, and frontend views can be tested separately with focused unit or integration tests.
- **Easier Debugging:** The predictable request lifecycle (`route -> middleware -> controller -> service -> model`) makes tracing errors straightforward.
- **Collaboration-Friendly Organization:** Conventional folder names allow frontend, backend, and database tasks to progress cleanly in parallel.
