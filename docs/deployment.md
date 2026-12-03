# Deployment Guide — IMovies

This guide explains how to deploy **IMovies - Movie Ticket Booking Made Simple** using:

- **Frontend:** Vercel (`client/`, React + Vite)
- **Backend & Socket.io:** Render (`server/`, Node.js + Express + Socket.io)
- **Database:** MongoDB Atlas (dedicated demonstration database `imovies_demo`)
- **Optional Transactional Email:** Resend HTTPS API (`https://api.resend.com/emails`)

> **Important Demonstration Notice:** For public demonstration hosting without live payment onboarding, run the backend with `PAYMENT_MODE=demo` on an isolated demonstration database (`imovies_demo`). Live `rzp_live_*` Razorpay keys are explicitly rejected by the server.

---

## 1. MongoDB Atlas Setup & Network Security

1. Create a **dedicated database user** scoped specifically to the `imovies_demo` database (`readWrite` on `imovies_demo`) rather than reusing a cluster-wide superuser or local development credentials.
2. Copy its SRV connection string (`mongodb+srv://...`) without committing it anywhere in Git.
3. **Avoid unrestricted (`0.0.0.0/0`) network access**:
   - After creating your Render Web Service, open your Render Dashboard -> your service -> **Connect** -> **Outbound** to view Render's outbound static IP addresses/CIDR ranges for that region.
   - Add only those Render outbound IP addresses (plus your temporary administrative workstation IP when seeding/creating an admin) under **MongoDB Atlas -> Security -> Network Access**.

---

## 2. Backend Deployment on Render (`server/`)

1. Push the repository (`https://github.com/Yuvraj-Saini90/IMovies.git`) to GitHub.
2. In Render Dashboard, select **New -> Web Service** (or apply the root `render.yaml` blueprint).
3. Configure the build and runtime settings:
   - **Root Directory:** `server`
   - **Runtime:** Node (supported LTS `>=20.18.0`, specified in `server/package.json` `engines`)
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. Generate a **fresh deployment `JWT_SECRET`** (do not reuse your local development secret):
   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
5. Add the backend environment variables in Render (`Environment` tab):

| Variable | Recommended Value / Safe Placeholder | Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables production runtime mode |
| `PORT` | `5000` | Overridden automatically by Render if assigned |
| `CLIENT_URL` | `https://<your-vercel-app>.vercel.app` | Exact Vercel origin (no trailing slash; comma-separated if multiple) |
| `MONGODB_URI` | `mongodb+srv://<demo_user>:<password>@<cluster>/imovies_demo?retryWrites=true&w=majority` | Scoped Atlas user for demonstration DB |
| `MONGODB_DB_NAME` | `imovies_demo` | Isolated demonstration database required for `PAYMENT_MODE=demo` |
| `JWT_SECRET` | `<newly_generated_64_char_hex_secret>` | Unique secret for hosted deployment |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime |
| `PAYMENT_MODE` | `demo` | `demo` (simulated) or `razorpay` (Test Mode only) |
| `RAZORPAY_KEY_ID` | `rzp_test_<optional_key_id>` | Required only when `PAYMENT_MODE=razorpay` (`rzp_live_` is blocked) |
| `RAZORPAY_KEY_SECRET` | `<optional_razorpay_test_secret>` | Server-side only; required when `PAYMENT_MODE=razorpay` |
| `RAZORPAY_WEBHOOK_SECRET` | `<optional_razorpay_webhook_secret>` | Server-side only; required for webhook HMAC verification |
| `RESEND_API_KEY` | `re_<optional_resend_api_key>` | Optional HTTPS email API key |
| `EMAIL_FROM` | `IMovies Demo <noreply@example.com>` | Verified sender address required when `RESEND_API_KEY` is set |
| `SEAT_LOCK_MINUTES` | `5` | Seat hold window in minutes |

6. Deploy the service and verify:
   - Startup logs confirm MongoDB connection, index synchronization (`ensureDatabaseIndexes`), and listening on `0.0.0.0:$PORT`.
   - `GET https://<your-render-service>.onrender.com/api/health` returns `200 OK` (`{"status":"ok","message":"IMovies server is running"}`).

---

## 3. Frontend Deployment on Vercel (`client/`)

1. In Vercel Dashboard, select **Add New -> Project** and import your GitHub repository.
2. Configure project settings:
   - **Root Directory:** `client`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Node.js Version:** `20.x` or `22.x` (`>=20.18.0`)
3. Add the frontend environment variable:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com` (no trailing slash)
4. Verify [client/vercel.json](../client/vercel.json) is present so nested React Router paths (`/movies/...`, `/shows/:id/seats`, `/bookings/...`, `/admin/...`) rewrite cleanly to `/index.html` on refresh or direct link navigation.
5. Deploy the Vercel project and copy your live `https://<your-vercel-app>.vercel.app` URL.

---

## 4. Final CORS, Socket.io & Seed Setup

1. Update **`CLIENT_URL`** in Render Environment Variables to the exact deployed Vercel origin (`https://<your-vercel-app>.vercel.app`) and allow Render to redeploy.
2. Seed the fictional catalog (`Horizon Echoes`, `Monsoon Express`, `Paper Lanterns`, sample theaters, and upcoming shows) against `imovies_demo` from a trusted shell (with your workstation IP temporarily allowed in Atlas Network Access):
   ```bash
   cd server
   MONGODB_DB_NAME=imovies_demo npm run seed
   ```
   *(On Windows PowerShell: `$env:MONGODB_DB_NAME="imovies_demo"; npm.cmd run seed`)*
3. Create your private administrator account securely on `imovies_demo` (never use a default password or public signup route):
   ```bash
   cd server
   MONGODB_DB_NAME=imovies_demo node scripts/createAdmin.js --name "Your Name" --email "admin@example.com" --phone "9876543210" --password "<StrongPrivatePassword>"
   ```
   If running directly inside a Render Shell on the live backend service (where `MONGODB_URI` and `MONGODB_DB_NAME` are already set):
   ```bash
   node scripts/createAdmin.js --name "Your Name" --email "admin@example.com" --phone "9876543210" --password "<StrongPrivatePassword>"
   ```

---

## 5. Optional Razorpay Test Mode & Webhook Configuration

If Razorpay Test Mode credentials (`rzp_test_...`) become available later and `PAYMENT_MODE=razorpay` is configured on Render:

- **Publicly Accessible Webhook Endpoint:**
  `https://<your-render-service>.onrender.com/api/payments/webhook`
- **Secret:** Copy the exact signing secret generated in Razorpay into **`RAZORPAY_WEBHOOK_SECRET`** on Render (keep it server-side only).
- **Dashboard Events to Enable (exact events handled in `server/services/paymentService.js`):**
  - `payment.captured`
  - `payment.failed`
  - `refund.processed`

*Note:* Webhook raw-body HMAC signature verification and duplicate-event safety are verified against synthetic signed payloads in automated backend tests; external delivery from Razorpay Cloud requires live Test Mode webhook setup on a deployed HTTPS endpoint.

---

## 6. Post-Deployment Verification & Free Hosting Limitations

After deployment, verify on the public URL:
- Home page loads over HTTPS with the 3 sample posters (`Horizon Echoes`, `Monsoon Express`, `Paper Lanterns`) and demo footer disclaimer.
- Direct reload on `/movies`, `/shows/<id>/seats`, and `/admin` serves the SPA cleanly via `client/vercel.json`.
- CORS allows browser requests from the Vercel domain with zero console errors.
- Socket.io negotiates secure WebSocket (`wss://`) on `/shows/<id>/seats` and reflects `"Live updates active"`.

**Free-Tier Hosting Considerations:**
- **Render Free Web Services:** Spin down after ~15 minutes of inactivity; the first request after idle triggers a cold start (~30–60 seconds) before `/api/health` and Socket.io respond.
- **Email Delivery:** Without `RESEND_API_KEY` + `EMAIL_FROM`, bookings complete normally and email notifications are marked `not_configured` (never falsely reported as sent).
