# Teamly user flow

Teamly follows the "Rivet" flow (landing, public pages, sign up, verification, optional two-factor, 4-step onboarding,
dashboard, sections, settings, simulated billing, security, help, lifecycle) adapted to team task management.
This file describes what is implemented, where it differs from the reference, and how to run the tests.

## Noun mapping
| Rivet | Teamly |
|---|---|
| project | workspace (tasks, members, invitations, activity log; already existed) |
| Explore / templates | public `/explore` page, and in-app **Templates** (`/templates`): Sprint board, Bug tracker, Content calendar. "Use template" creates a workspace pre-filled with starter tasks |
| Products / add-ons | dropped (no equivalent); plans differ by usage limits instead |
| starter kit, deployments | dropped |
| Files | dropped (no attachment feature in Teamly) |
| Analytics (requests, latency) | task throughput: created and completed per day for 7/14/30/90 days, overdue count, per-workspace totals. API request metrics are not recorded |
| Messages / inbox | Messages: support conversations (new, reply, close, reopen) |
| API keys | `tly_...` keys sent as `Authorization: Bearer` on the data endpoints |

## Flow
1. **Landing** `/`: static page for signed-out visitors (rewrite in `next.config.ts`, URL unchanged). Signed-in visitors are redirected to `/dashboard`.
2. **Public pages** (static HTML in `public/landing`): `/explore`, `/pricing` (Free $0, Plus $8, Pro $20; plan buttons go to `/register?plan=<key>`), `/about`, `/contact` (mailto form, nothing saved), `/guide` (quick start, configuration, authentication, API reference link, deployment, testing). `/docs` is the interactive API reference (Swagger). Each page ends with Sign up / Log in.
3. **Sign up** `/register`: name, work email, password (8+ characters, a letter and a number). A banner shows a plan chosen on Pricing. The account is created and signed in at once and a verification email is sent; it never blocks anything. A paid plan chosen at sign up starts immediately with a simulated test card.
4. **Log in** `/login`: email and password, Forgot password link, Sign up link. A deactivated account shows "Reactivate and log in" (login never reactivates silently). After login the user returns to the page first requested (`?next=`, same-site paths only), else the dashboard, else onboarding if unfinished.
5. **Email verification** `/verify-email?token=`: single-use link (24 h). A banner in the app lets the user resend. A verified email is required to create API keys and to turn on or receive emailed codes.
6. **Two-factor** `/verify-otp`: shown after a correct password when 2FA is on. Accepts an authenticator code, an emailed 6-digit code, or a recovery code. Turned on later in Security, never at sign up. Each challenge allows 5 wrong tries and lasts 10 minutes.
7. **OAuth**: not implemented. No Google/GitHub credentials are configured, so there are no buttons or routes (Profile says so).
8. **Password recovery** `/forgot-password`, `/reset-password?token=`: same response whether or not the email exists; 1 h single-use link; setting a new password signs the user out everywhere.
9. **Onboarding** `/onboarding` (forced until finished): 1 Profile (name, organization, role), 2 Preferences (main use, theme, email notification choices), 3 Initial setup (workspace name and optional template; creates the first workspace once), 4 Launch checklist (create workspace, verify email, invite a teammate, create first task, create an API key). Progress is saved on the server; steps open one at a time and finishing needs step 3. "Finish onboarding" goes to the dashboard.
10. **Dashboard** `/dashboard`: workspace selector, quick actions (use a template, new workspace, create API key, get help), counts (workspaces, unread notifications, open conversations), the existing task metrics, assigned-to-me and deadlines, Get started checklist (derived from real data), plan usage meters and recent activity.
11. **Sections** (sidebar): Dashboard, Workspaces (`/workspaces/[id]`, `/workspaces/[id]/settings`: existing tasks, members, invitations, activity), Templates, Analytics, Notifications, Messages, Profile (details, connected accounts, activity history).
12. **Account**: Settings (language, time zone, theme, notification choices, workspaces, logout, deactivate/delete), Billing (plan, upgrade/downgrade, cancel or resume at period end, cards, invoices; **simulated**), Security (authenticator app + recovery codes, emailed codes, change password, sessions with revoke, API keys), Help (searchable articles, support request that opens a Messages thread).
13. **Lifecycle**: Logout deletes the server-side session. Deactivation (password) signs out everywhere, stops API keys, keeps data. Deletion (password) permanently removes the account and its data.

## Rules
| Rule | Where it is enforced |
|---|---|
| Logged-out user on a protected page goes to login, then back | `src/middleware.ts` (cookie test, `?next=`) and `src/app/(app)/layout.tsx` (real session check; a stale cookie is cleared through `/api/v1/auth/expired`) |
| Unfinished onboarding redirects every page to `/onboarding` | `src/app/(app)/layout.tsx` |
| Logged-in user on login/register/recovery goes to the dashboard | `src/app/(auth)/layout.tsx` (and `/onboarding` redirects finished users away) |
| Unknown addresses go to dashboard (in) or login (out) | `src/app/[...rest]/page.tsx`; unknown `/api/*` stays a 404 |
| API keys and emailed codes need a verified email | `requireVerifiedEmail` (key creation, enabling emailed codes, sending them); key requests re-check at use |
| Destructive actions need the password | deactivate, delete, turn off 2FA, regenerate recovery codes, change password (`confirmPassword`) |

## Data model (migration `0001_account_flow.sql`, additive)
New columns on `users` (verification, status, onboarding, profile and preferences, TOTP, emailed codes) and `sessions` (user agent, IP); new tables `email_tokens`, `recovery_codes`, `api_keys`, `subscriptions`, `payment_cards`, `invoices`, `notifications`, `support_threads`, `support_messages`, `account_events`, `dev_emails`. The migration marks existing users as email-verified and onboarded and gives them a Free subscription, so existing accounts are not interrupted. Missing subscription rows are treated as Free.

## API additions (`/api/v1`)
`auth/verify-email`, `auth/resend-verification`, `auth/forgot-password`, `auth/reset-password`, `auth/mfa/verify`, `auth/mfa/email`, `auth/expired`; `account` (GET/PATCH/DELETE), `account/deactivate`, `account/password`, `account/sessions` (+`/[id]`), `account/api-keys` (+`/[id]`), `account/mfa/{setup,enable,disable,recovery-codes,email}`, `account/onboarding`, `account/events`; `billing` (+`plan`, `cancel`, `resume`, `cards`, `cards/[id]`); `notifications`, `support/threads` (+`/[id]`), `dashboard`, `analytics`, `help`, `templates`, `dev/mail` (404 in production). Existing routes keep their behaviour; `POST /workspaces` also accepts an optional `template`, and `POST /auth/login` an optional `reactivate`. When 2FA is on, login answers `{ mfaRequired, challenge, methods }` instead of a session.

## Security notes
- Passwords: bcrypt cost 12. Verification, reset, emailed-code and recovery tokens and API keys are stored only as peppered SHA-256 hashes (pepper = `SESSION_SECRET`; required in production). The authenticator secret is AES-256-GCM encrypted. TOTP is own RFC 6238 code (tested with the RFC vectors) and refuses code replay.
- Sessions are server-side rows (token hash in `sessions`), so they can be listed and revoked. Cookie: HttpOnly, SameSite=Lax, Secure in production. Deactivation, password reset and password change revoke sessions.
- CSRF: SameSite=Lax, an Origin/Referer check inside `requireAuth` for cookie-authenticated writes (existing), plus an Origin check on every state-changing `/api` call in the edge middleware. Bearer callers are exempt.
- Rate limits (login by IP and by email, sign up, forgot, reset, verify, 2FA, resend, support, password change) are in process memory. That fits one instance only; use a shared store before running several instances or serverless.
- Login and forgot-password do not reveal whether an email exists (a dummy bcrypt comparison equalises timing). Sign up does say an email is taken, which a usable form needs.
- Mail: no provider is configured, so mail is logged to the console and, outside production (or with `MAIL_DEV_OUTBOX=1`), stored in `dev_emails`. Read it from `GET /api/v1/dev/mail?to=<email>` or the table. Nothing is ever sent.
- Billing is simulated: card numbers are checked (Luhn, expiry) and discarded; only brand, last four and expiry are stored.

## Plans and limits (usage limits only, never feature gates)
| | Free | Plus ($8) | Pro ($20) |
|---|---|---|---|
| Workspaces you created | 3 | 10 | unlimited |
| Members per workspace (members + open invitations) | 10 | 50 | unlimited |
| Tasks per workspace | 100 | 2,000 | unlimited |
| API keys | 1 | 5 | 25 |
Member and task limits follow the plan of the workspace's creator. Downgrades are refused while usage exceeds the lower plan. Cancelling keeps the plan to the period end (30 days after upgrade); the move to Free happens when billing is next read.

## Deviations from the reference
- Top-level routes (`/dashboard`, ...) instead of `/app/`, as the app already used them. The public documentation page is `/guide` because `/docs` is the API reference.
- No OAuth, no Files, no Products/add-ons, starter kits or deployments (see mapping).
- Theme and language are saved to the account but the UI is English and light only for now.
- Onboarding step 4 shows the checklist read-only; it is actionable on the dashboard.
- Account deletion: a workspace you created that nobody else belongs to is deleted with its tasks. A shared workspace must first have another owner, who becomes its creator of record; otherwise deletion is refused with a message. Tasks you created in workspaces you leave are re-attributed to the workspace creator.
- No authenticator QR image: the setup key and an `otpauth://` link are shown.
- No browser (Playwright) tests: the repo had none. Flow and rules are covered by route-handler tests against a real database (`tests/integration/account-flow.test.ts`) and unit tests (`tests/unit/account-rules.test.ts`).
- `npm run lint` is not configured in this repo (`next lint` opens an interactive setup), so no lint result exists.
- The OpenAPI file (`/api/v1/openapi.json`) was not extended with the new account endpoints; they are listed above.

## Running the tests
Tests use a real PostgreSQL database and run migrations on it first. Use a local scratch database, never a remote one:

```
createdb teamly_test
DATABASE_URL=postgresql://localhost/teamly_test DATABASE_TEST_URL=postgresql://localhost/teamly_test npm test
```
`npm run test:unit`, `test:integration`, `test:security` and `test:e2e` run the groups. Typecheck with `npm run typecheck`; build with `npm run build`.
