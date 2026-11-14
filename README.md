# VELOOP Rewards · Giveaway experience

A responsive giveaway storefront and modular Node/Express API for VELOOP Rewards. The application serves configurable campaigns with multiple prize tiers, awards entries for eligible activities, and stores winner claims encrypted at rest.

> **Production readiness:** The campaign cards are configurable catalog records. Configure prize availability, rules, entry policy, and approved campaign dates before publishing a production catalog. Standalone accounts and the internal wallet are implemented. The wallet uses non-cash credits and is not connected to a payment processor or external VELOOP wallet.

## Experience

- Reward collection with a responsive campaign card, an individual giveaway detail route, a live countdown, and configurable multiple prize tiers.
- Standalone bcrypt-backed signup/login with signed access tokens; authenticated users earn entries through server-validated giveaway activities.
- One-time profile completion entries and once-per-UTC-day check-in entries are recorded atomically with participation totals and audit events; giveaway participation does not debit the internal wallet.
- Weighted winner selection uses earned entry counts while preventing one account from winning multiple prize tiers in the same draw.
- Previous-winner history, private winner-specific claim forms, accessible FAQ and expandable rules, reduced-motion support, loading / retry / empty states.
- Protected admin endpoints for giveaway configuration, lifecycle transitions, winner selection and claim processing.
- Role-gated admin dashboard for giveaway lifecycle actions, draw finalization, and audited claim review/status updates.
- Supplied giveaway artwork for the phone, watch, earbuds, gift box, ticket and Amazon voucher rewards.
- Production builds do not fall back to local sample giveaway data; content remains gated until its production approval setting is enabled.

## Stack

- **Frontend:** React 18, Vite, React Router, Bootstrap 5, Lucide React, CSS Modules and React Hooks.
- **API:** Node.js, Express, MongoDB, Mongoose, Zod, JWT, bcrypt, Helmet, CORS and express-rate-limit.
- **Claim privacy:** AES-256-GCM encrypted claim details. Public winner endpoints return masked IDs and never include submitted claim details.

## Requirements

- Node.js 20+ and npm.
- MongoDB configured as a **replica set**. Giveaway joins and winner finalization use MongoDB transactions; standalone MongoDB is not sufficient.
- No secrets are needed by the browser. API settings belong in `backend/.env`.

## Install and run

1. Install workspace dependencies from the repository root:

   ```bash
   npm install
   ```

2. Start the local development experience:

   ```bash
   npm run dev
   ```

   The launcher uses the installed MongoDB Server and `mongosh` to start an isolated, single-node replica set on `127.0.0.1:27018`. It leaves an existing MongoDB service untouched, stores the project database under `%LOCALAPPDATA%\Veloop\MongoDB`, generates ignored local secrets in `backend/.env`, and seeds the giveaway catalog if the database is empty. The catalog is visible on the public storefront. The web app is at `http://localhost:5173`; the API health check is `http://localhost:4000/api/health`. Development signups receive non-production balances for exercising VEs, SVEs and Tokens. Production signups receive no balance grant.

   The launcher requires MongoDB Server (`mongod.exe`) and MongoDB Shell (`mongosh.exe`) to be installed. If either is not on `PATH`, it checks common Windows installation paths. `backend/.env` is created only when absent; keep its values private and never commit it. The sample seed is guarded against production use. Configure the `SMTP_*` and `MAIL_FROM` values in production for account verification and password recovery.

   To create a dedicated local admin account, run `npm run admin:setup --workspace backend` in an interactive terminal. The password is entered without echo and only its hash is stored. Then sign in at `/login` and open `/admin`.

3. Build the production frontend:

   ```bash
   npm run build
   ```

   When the API is hosted on a different origin, set the non-secret frontend build variable `VITE_API_BASE_URL` to the API origin. Never place database credentials or signing/encryption keys in `VITE_*` values.

4. Run backend unit tests:

   ```bash
   npm test
   ```

   The MongoDB-backed account, giveaway entry, draw and claim lifecycle test is opt-in. Run it explicitly against the local replica set with:

   ```bash
   $env:RUN_INTEGRATION_TESTS="true"; npm run test:integration --workspace backend
   ```

## Project structure

```text
frontend/
  src/
    App.jsx                  Routes, page composition and UI states
    data/content.js          Currency labels and FAQ copy
    services/api.js          API client and request identifiers
    styles/Giveaway.module.css
    styles/global.css
backend/
  src/
    config/                  Environment and MongoDB setup
    controllers/             Auth, giveaway, participation, claim and admin handlers
    data/giveawayData.js     Development campaign, activity and prize configuration
    middleware/              Authentication, request IDs and error handling
    models/                  User, giveaway, participation, ledger, winner, claim and audit models
    routes/index.js
    services/                Atomic join, winner draw and encrypted claim helpers
    validators/              Request schemas
scripts/
  dev-local.ps1              Windows local MongoDB/bootstrap launcher
```

## API overview

| Method | Endpoint | Access |
|---|---|---|
| `POST` | `/api/auth/signup`, `/api/auth/login` | Public, rate limited |
| `POST` | `/api/auth/verify-email`, `/api/auth/resend-verification` | Public, rate limited |
| `POST` | `/api/auth/forgot-password`, `/api/auth/reset-password` | Public, rate limited |
| `GET` | `/api/auth/me` | Authenticated |
| `GET` | `/api/wallet` | Authenticated; internal non-cash balances and last 50 ledger entries |
| `POST` | `/api/admin/wallets/credits` | Admin only; idempotent audited credit issuance, production opt-in required |
| `GET` | `/api/health/live`, `/api/health/ready` | Liveness and MongoDB readiness probes |
| `GET` | `/api/giveaways`, `/api/giveaways/:id` | Public |
| `GET` | `/api/giveaways/previous/winners` | Public; masked winner IDs only |
| `GET` | `/api/giveaways/:id/my-status`, `/my-claim` | Authenticated |
| `GET` | `/api/giveaways/:id/winners` | Public; empty until finalized |
| `POST` | `/api/giveaways/:id/activities/:activityId/complete` | Authenticated, rate limited; records eligible earned entries |
| `POST` | `/api/giveaways/:id/claim` | Authenticated winner only, rate limited |
| `POST` | `/api/admin/giveaways` | Authenticated admin only |
| `GET` | `/api/admin/giveaways` | Authenticated admin only |
| `GET` | `/api/admin/claims` | Authenticated admin only; summaries only |
| `PATCH` | `/api/admin/giveaways/:id/status` | Authenticated admin only |
| `POST` | `/api/admin/giveaways/:id/select-winners` | Authenticated admin only, after end time |
| `GET`, `PATCH` | `/api/admin/claims/:claimId` and `/status` | Authenticated admin only |

### API reference

All JSON requests use `Content-Type: application/json`. Authenticated requests use short-lived signed access tokens. Signup and login use the application's own bcrypt-hashed accounts in every environment. Responses include a request identifier in the `X-Request-Id` header.

| Method and path | Authentication | Request | Successful response |
|---|---|---|---|
| `POST /api/auth/signup` | Public; rate-limited | `{ name, email, password }` | Development: account and access token. Production: account created pending email verification |
| `POST /api/auth/login` | Public; rate-limited | `{ email, password }` | Signed access token and account summary; production requires verified email |
| `POST /api/auth/verify-email` | Public; rate-limited | `{ token }` | Verifies the email with a single-use, one-hour token |
| `POST /api/auth/resend-verification` | Public; rate-limited | `{ email }` | Generic response; sends a verification link when required |
| `POST /api/auth/forgot-password` | Public; rate-limited | `{ email }` | Generic response; sends a one-hour reset link if the account exists |
| `POST /api/auth/reset-password` | Public; rate-limited | `{ token, password }` | Updates password, consumes the token, and invalidates prior sessions |
| `GET /api/giveaways` | Public | None | `{ giveaways: Giveaway[], stats: { giveaways, participants, prizesWon } }` |
| `GET /api/giveaways/:id` or `/api/giveaways/slug/:slug` | Public | None | `{ giveaway }`; includes status, activities, prize tiers, dates and rules |
| `GET /api/giveaways/:id/my-status` | User | None | Earned entries, completed activities, finalized result, winner prize and claim status |
| `GET /api/giveaways/:id/winners` | Public | None | `{ status: "PENDING" \| "FINALIZED", winners: [...] }`; finalized results only |
| `GET /api/giveaways/previous/winners` | Public | None | Up to 50 date-ordered winners with masked user IDs |
| `POST /api/giveaways/:id/activities/:activityId/complete` | User; rate-limited | `{}` | Server validates activity eligibility, records entries once per eligible period, and returns the entry total |
| `POST /api/giveaways/:id/join` | User; legacy fee-based campaigns only | `{}`; `Idempotency-Key` required; optional `X-Device-ID` is HMAC-hashed | `201` for a new participation or `200` for an idempotent replay |
| `POST /api/giveaways/:id/claim` | Selected winner; rate-limited | Physical: `{ fullName, phone, address, city, state, pinCode }`; digital/gift card: `{ email }` | `{ success, claim: { status, submittedAt } }`; private details are encrypted |
| `GET /api/giveaways/:id/my-claim` | Selected winner | None | Claim status and submission time only |
| `POST /api/admin/giveaways` | Admin | Validated event configuration; optional `prizes` array with unique `prizeId`, position, name, description, visual, value, prize type and per-tier winner count | `201 { giveaway: { id, slug, status } }` |
| `GET /api/admin/giveaways` | Admin | None | Event lifecycle, configured activities, prize tiers and draw state |
| `PATCH /api/admin/giveaways/:id/status` | Admin | `{ status: "ACTIVE" \| "ENDED" \| "ARCHIVED" }` | Updated event status; invalid lifecycle transitions are rejected |
| `POST /api/admin/giveaways/:id/select-winners` | Admin; after end time | `{}` | Backend-selected finalized winners, assigned within configured per-prize winner limits |
| `GET /api/admin/fraud-events` | Admin | None | Latest 100 privacy-conscious review signals; raw device hashes and personal contact data are omitted |
| `PATCH /api/admin/fraud-events/:eventId/review` | Admin | `{ status: "REVIEWED" \| "ESCALATED" }` | Updated review status; action is audited |
| `GET /api/admin/claims` | Admin | None | Claim summaries only; encrypted details are not returned |
| `GET /api/admin/claims/:claimId` | Admin | None | Decrypted claim details after access is audit logged |
| `PATCH /api/admin/claims/:claimId/status` | Admin | `{ status: "PROCESSING" \| "COMPLETED" }` | Updated claim status |
| `GET /api/wallet` | User | None | Internal non-cash balances and the latest 50 immutable ledger entries |
| `POST /api/admin/wallets/credits` | Admin; production opt-in required | `{ email, currency, amount, reason }`; `Idempotency-Key` required | Idempotent credit and ledger snapshot; issuance is audited |
| `POST /api/admin/sandbox-wallet-transactions/:transactionId/reversal` | Development demo admin only | `{ reason }` | Appends an idempotent compensating reversal, blocks the entry and updates the sandbox balance |
| `GET /api/health/live`, `/api/health/ready` | Public | None | Liveness or MongoDB readiness |

Example create request with multiple prize tiers:

```json
{
  "eventId": "GW-DEMO-001",
  "slug": "demo-reward",
  "title": "Demo Reward",
  "label": "DEMO",
  "description": "A test giveaway.",
  "descriptionLong": "A test giveaway with configured prize tiers.",
  "visual": "phone",
  "value": "Sample",
  "prizeType": "PHYSICAL",
  "status": "UPCOMING",
  "winnerCount": 1,
  "startsAt": "2026-12-01T00:00:00.000Z",
  "endsAt": "2026-12-10T00:00:00.000Z",
  "drawAt": "2026-12-10T00:00:00.000Z",
  "eligibility": "Demo eligible accounts.",
  "rules": ["Complete eligible activities to earn entries."],
  "activities": [
    { "activityId": "complete-profile", "title": "Complete your profile", "description": "Verify your account details.", "entries": 2, "type": "PROFILE_COMPLETION" },
    { "activityId": "daily-check-in", "title": "Daily check-in", "description": "Check in each UTC day.", "entries": 1, "type": "DAILY_CHECK_IN" }
  ],
  "prizes": [
    { "prizeId": "phone", "position": 1, "name": "Phone", "description": "Grand prize.", "visual": "phone", "value": "Sample", "prizeType": "PHYSICAL", "winnerCount": 1 },
    { "prizeId": "gift-cards", "position": 2, "name": "Gift cards", "description": "Additional prizes.", "visual": "voucher", "value": "Sample", "prizeType": "GIFT_CARD", "winnerCount": 5 }
  ]
}
```

Activity-completion requests accept no client-supplied entry count, activity definition, balance, winner status or user ID. The server configuration and authenticated account determine eligibility and award values. Common error codes include `LOGIN_REQUIRED`, `INVALID_REQUEST`, `GIVEAWAY_NOT_FOUND`, `GIVEAWAY_NOT_ACTIVE`, `GIVEAWAY_ENDED`, `ACTIVITY_NOT_COMPLETE`, `SUSPICIOUS_ACTIVITY`, `RATE_LIMITED`, `CLAIM_NOT_ALLOWED`, and `CLAIM_EXPIRED`. Error response shape is `{ code, message }`; internal errors do not expose database details.

Activity entries are server-configured and recorded transactionally with the user's participation total and audit event. Profile completion requires a verified account; daily check-ins can be completed once per UTC day. Draw selection weights each eligible account by its earned entries and prevents repeat wins across prize tiers in one draw. Giveaway participation does not debit the internal wallet. Older fee-based giveaway records continue to use their separate idempotent join flow.

The device signal is an HMAC hash of an optional browser identifier; the raw identifier is not stored. A shared-device signal blocks that participation attempt, records a review item, and does not debit the wallet; it does not automatically ban an account. Admins can review or escalate the signal. Detailed claim information is collected only from a winner and encrypted before persistence.

## Giveaway catalog

The development catalog in `backend/src/data/giveawayData.js` presents one campaign with four prize tiers: one iPhone, three Apple Watches, five AirPods and ten gift cards. It also configures a verified-profile activity and a daily check-in activity. Update the campaign dates, prizes, eligibility and rules to approved business values before publishing. The admin API can create additional campaigns with configurable prize tiers and activities.

The historical winner records seeded for local development remain hidden from public winner history; public winner results are created by completed, authorized draws. Campaign participant counts are initialized to zero and synchronized from participation records at API startup. To enable the local admin dashboard, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the ignored `backend/.env`, then run `npm run seed --workspace backend`; sign in at `/login` with that account and open `/admin`.

## Production readiness checklist

- Add the production SMTP host, credentials, and verified sender address to the API's secret manager; verification and single-use password recovery are implemented and production startup requires this configuration.
- Have VELOOP product/legal teams approve activity eligibility, entry weighting, draw method, claim deadlines, privacy notice, and dispute/fraud actions. Sample rule text is not legal advice or a confirmed platform policy.
- Put admin access behind the organization’s identity provider, MFA and least-privilege roles. Review/audit the protected PII claim access path.
- Configure production CORS, TLS, key rotation and secret management; add monitoring, backups, retention/deletion policy, internal wallet reconciliation, and abuse/risk review procedures.
- Review random draw fairness, reproducibility and audit evidence with the business before using the sample admin draw service for live prizes.
- Replace any non-production catalog entries and supplied artwork with approved production content/assets; provide actual support, privacy and terms URLs.
- A prior frontend deployment was reported at `https://veloop-rewards-mauve.vercel.app`; verify that deployment and its configuration with the owner. The production API host, approved MongoDB, and production environment secrets still need to be provisioned. Run end-to-end tests against the deployed API and database before enabling participation.

The API now refuses production startup unless `DEMO_MODE=false`, `PRODUCTION_CONTENT_APPROVED` is explicitly set, all configured browser origins use HTTPS, production secrets are not sample placeholders, and MongoDB uses a replica-set-capable URI (`mongodb+srv` or an explicit `replicaSet`). These checks prevent common misconfiguration; they do not implement or replace identity, legal, infrastructure, or operational approvals. The browser does not substitute bundled sample campaigns when the API is unavailable; it shows the normal loading, empty, or error state instead.

Production signup/login use the standalone application's account database. Email verification and password-reset links are single-use, expire after one hour, and are sent by authenticated SMTP; only token hashes are persisted. Password reset invalidates existing access tokens. Giveaway entries are earned through configured activities and do not spend wallet credits. Production giveaway, winner, and activity endpoints return `503` unless `PRODUCTION_CONTENT_APPROVED=true`; only set this after the production database contains the business-approved catalog, terms, and authorized results. No card/bank payment, deposit, withdrawal, transfer, or cash redemption integration is provided.

The internal wallet is available at `/wallet` for authenticated accounts. New production accounts start with zero balance; only local demo signups receive development credits. Admins can issue audited credits through the protected dashboard when `INTERNAL_WALLET_CREDITS_ENABLED=true`; this is false by default in production. Review the business policy for these non-cash credits before enabling issuance. The ledger records credits and giveaway debits and has no user-facing deposit, transfer, cashout, or redeemable refund endpoints.

## Production deployment preparation

- The GitHub Actions workflow runs backend tests and the frontend production build on pushes and pull requests. The MongoDB integration test runs only when `RUN_INTEGRATION_TESTS=true` and a test replica set is available.
- The frontend includes Vercel SPA route rewrites and static asset/security headers in `frontend/vercel.json`. Configure the Vercel project root as `frontend` and set `VITE_API_BASE_URL` to the HTTPS API origin when frontend and API are on different domains.
- `render.yaml` defines an opt-in Render Docker web service in Singapore using the root `Dockerfile` and the MongoDB readiness probe. Automatic deploys are disabled. The `starter` instance plan is paid; review Render's current pricing and approve account billing before creating the service.
- The Render blueprint leaves `MONGO_URI`, `JWT_SECRET`, `CLAIM_ENCRYPTION_KEY`, and `DEVICE_HASH_SECRET` unset for secure entry in Render's dashboard. Configure an Atlas replica-set connection URI and independently generated private secrets there; never commit them or put them in frontend build variables.
- Configure `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM` with the selected email provider's credentials and verified sender; the blueprint defaults to port 587 with STARTTLS.
- `PUBLIC_APP_URL` controls verification and reset links and must be an HTTPS origin also listed in `CLIENT_URL`. The blueprint currently uses the reported Vercel domain; change it to the final verified domain when DNS is configured.
- The root `Dockerfile` builds a production Node.js API image without copying local environment files. The blueprint sets `NODE_ENV=production`, `DEMO_MODE=false`, `PRODUCTION_CONTENT_APPROVED=false`, and `INTERNAL_WALLET_CREDITS_ENABLED=false`. Keep content approval false until approved campaigns and rules are loaded; enable admin credit issuance only after defining the internal credit policy.
- Bootstrap the first production administrator from an authorized terminal using the production `MONGO_URI` and secrets, with `ADMIN_BOOTSTRAP_ENABLED=true`, by running `npm run admin:setup --workspace backend -- --bootstrap-production`. The script requires an interactive terminal, hides password input, and refuses to create another admin once one exists. Unset the temporary bootstrap flag immediately after the command completes.
- The API exposes `/api/health/live` for process liveness and `/api/health/ready` for MongoDB readiness. The container health check uses readiness so it will not be marked healthy while disconnected from MongoDB.
- The prepared custom frontend domain is `vel.rewards.com`; attach it to the Vercel project and configure the DNS records Vercel provides at the domain registrar. The Render blueprint allows both this domain and the existing Vercel URL in `CLIENT_URL`.
- After Render creates the API service, add its HTTPS origin to the Vercel frontend's `VITE_API_BASE_URL` and redeploy. Vercel will issue TLS after the custom-domain DNS is verified.
- Use an Atlas replica set, allow network access only from the API host where practical, and create separate staging/production databases and credentials. Do not run `npm run seed` in production.
- Configure MongoDB network access, backups, monitoring/alerts, secret rotation, and data-retention controls with the infrastructure owner. This repository contains no provider credentials or production resources.
- Configure the API's production secrets, SMTP sender, and admin account. Complete the business/legal approvals before enabling the public campaign catalog and participation.

The deployment files prepare the Vercel frontend and an optional Render API service, but they do not provision resources. Creating the paid Render service, Atlas cluster, custom domains, production secrets, backups, monitoring, and alert destinations requires authorized provider accounts and billing approval.

## Screenshots

Add approved desktop, tablet, mobile, ended-giveaway, winner-tab and claim-flow screenshots after running the development app with seeded sample data.
