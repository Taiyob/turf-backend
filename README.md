# TurfZone — Backend API (`turf-booking-server`)

Express + PostgreSQL (Prisma) + JWT + Firebase Admin + Stripe (Sandbox) REST API for **TurfZone**, a multi-role Turf & Court Booking platform.

## Problem Solved
Players often struggle to check real-time turf availability, avoid double bookings, and pay securely online, while turf owners manage bookings manually over phone calls. TurfZone provides role-based access for **Players**, **Turf Owners**, and **Admins** with real-time slot locking, Stripe sandbox payment verification, and owner approval workflows.

## Tech Stack
- **Runtime & Framework:** Node.js, Express.js (ES Modules)
- **Database & ORM:** PostgreSQL (Neon / Supabase) + Prisma ORM
- **Authentication:** Email/Password (`bcryptjs`) + Firebase Google Sign-In (`firebase-admin`) + Custom Backend JWT (`jsonwebtoken`)
- **Validation:** Zod
- **Payments:** Stripe Checkout (Sandbox / Test Mode) with server-side session verification
- **Security:** Helmet, CORS, Role-Based Access Control (`verifyToken`, `authorizeRoles`, `verifyAdmin`, `verifyOwner`), server-side ownership checks

## Roles & Permissions
| Role | Permissions |
| --- | --- |
| **PLAYER** | Browse turfs, book available hourly slots, pay via Stripe, edit notes / cancel own pending bookings, view own booking & payment history |
| **OWNER** | Full CRUD on own turfs (ownership verified on server), view bookings on own turfs, approve paid bookings, mark completed or cancel |
| **ADMIN** | View platform stats & all payments, manage all users (change role, block/unblock), oversee all turfs & bookings |

## Token Storage & Security Design Decision
- **Where the JWT is stored & why:** The Express server issues a signed JWT on login/register/Google sign-in and expects it via the `Authorization: Bearer <token>` header. The Next.js frontend stores it in `localStorage` and re-validates the session against `GET /api/auth/me` on app load. We chose `Authorization: Bearer` over cross-site cookies because deploying the frontend (Vercel) and backend (Render) on different domains causes third-party `SameSite=None` cookies to be blocked by modern browsers (Safari, Brave, Chrome Incognito). Every protected API request also checks the user's current `role` and `isBlocked` status in PostgreSQL so blocked users lose access immediately.
- **No Double Booking (Design Decision):** Enforced on the server inside a `prisma.$transaction` in `POST /api/bookings`. Before creating a booking, the server checks for any existing `PENDING`, `PAID`, `APPROVED`, or `COMPLETED` booking matching `(turfId, bookingDate, timeSlot)` and rejects duplicates with `409 Conflict`. Cancelled bookings automatically release the slot.

## Environment Variables (`.env`)
Copy `.env.example` to `.env` and fill in your credentials:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000
DATABASE_URL="postgresql://..."
JWT_SECRET="your-secret"
JWT_EXPIRES_IN="7d"
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
FIREBASE_PROJECT_ID="..."
FIREBASE_CLIENT_EMAIL="..."
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

## Local Setup
```bash
npm install
npm run prisma:generate
npm run prisma:push
npm run seed
npm run dev
```

## Demo Credentials (after seeding)
- **Admin:** `admin@turfzone.com` / `Admin123!`
- **Turf Owner:** `owner@turfzone.com` / `Owner123!`
- **Player:** `player@turfzone.com` / `Player123!`

## Key API Endpoints
- `GET /api/health` — Server & PostgreSQL health check
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `GET /api/auth/me`
- `GET /api/turfs` (server-side `search`, `sportType`, `city`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`)
- `GET /api/turfs/my`, `GET /api/turfs/:id?date=YYYY-MM-DD`, `POST /api/turfs`, `PATCH /api/turfs/:id`, `DELETE /api/turfs/:id`
- `POST /api/bookings`, `GET /api/bookings/my`, `GET /api/bookings/owner`, `GET /api/bookings`, `PATCH /api/bookings/:id`, `PATCH /api/bookings/:id/status`, `DELETE /api/bookings/:id`
- `POST /api/payments/create-checkout-session`, `POST /api/payments/verify-session`, `POST /api/payments/webhook`, `GET /api/payments/my`, `GET /api/payments`
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `PATCH /api/admin/users/:id/block`
- `GET /api/dashboard/stats`
