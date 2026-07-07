# Task Manager

A multi-user to-do application. Each user registers, signs in, and manages only
their own tasks: create, edit, complete, delete (with undo), filter, and sort.

**Stack:** ASP.NET Core (.NET 10) + EF Core + SQLite · React 19 + TypeScript + Vite · Playwright

## Quick start

Prerequisites: [.NET 10 SDK](https://dotnet.microsoft.com/download), Node 20.19+ (22 recommended).

Two terminals:

```bash
# Terminal 1 — API on http://localhost:5177
cd backend/TaskManager.Api
dotnet run

# Terminal 2 — frontend on http://localhost:5173
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and either **register your own account** or sign in
as the seeded demo user — **demo@example.com / password123** — which comes with
sample tasks (one overdue, one upcoming, one completed, one undated).

The SQLite database is created and migrated automatically at
`backend/TaskManager.Api/app.db`. Data survives restarts; delete the file to
reset. The Vite dev server proxies `/api` to the backend, so cookies are
same-origin and CORS never comes into play.

## Tests

```bash
# Backend integration tests (31) — real HTTP pipeline against real SQLite
cd backend
dotnet test

# End-to-end tests (19) — real Chromium; boots both servers itself
cd frontend
npm install
npx playwright install chromium   # first time only
npm run e2e
```

The backend tests focus on the two highest-risk areas: **ownership enforcement**
(user A can never read, modify, delete, or restore user B's tasks — every probe
returns 404) and **validation** (empty/overlong titles, malformed dates, bad
emails, short passwords). They run through the full HTTP pipeline against real
SQLite (a held-open in-memory connection per test), not a mocked or relaxed
provider. The e2e suite drives every user flow in a real browser, sad paths
included: wrong password, duplicate email, empty title (input preserved),
editing a task deleted from another session, undo, a two-context
ownership-isolation test that probes the API directly with the second user's
cookies, and a timezone pair that renders due dates at UTC+14 and UTC−11 to
prove the calendar date never shifts.

## What's built

- **Auth:** register (auto-signs you in), login, logout, session restore across
  reloads. Cookie-based: HttpOnly, SameSite=Lax, 7-day sliding expiration.
  Passwords hashed with ASP.NET Core's `PasswordHasher` (PBKDF2).
- **Tasks:** title + optional due date + completed flag. Create, inline edit
  (pre-populated), complete/uncomplete, delete with a 5-second **undo** (soft
  delete + restore endpoint — a client-side delay would lose the task if the
  tab closed), filter tabs (All / Active / Completed), sort by due date or
  creation time. Completed tasks sink to the bottom; overdue dates are flagged.
- **Every mutation refetches the list** — the server is the single source of
  truth, so the visible list never drifts from the active filter/sort.
- **Error handling end to end:** all API errors are RFC 7807 ProblemDetails
  (including auth challenges and unhandled 500s); forms keep your input and
  show inline messages; list-level failures show a retry state; an expired
  session drops you at the login screen instead of breaking silently.
- **Due dates are calendar dates, not instants** — `DateOnly` in .NET,
  `yyyy-MM-dd` strings on the wire, `<input type="date">` in the UI. No
  `DateTime` conversion anywhere, so dates never shift across timezones.

## Design decisions

- **One backend project, controllers, EF Core used directly.** No repository or
  service layer: `DbContext` already is the unit-of-work/repository, and an
  abstraction with one implementation is complexity, not architecture. The
  ownership + soft-delete predicate lives in a single `FindOwnedTaskAsync`
  helper used by every single-task endpoint.
- **Framework cookie auth, not an external IdP and not hand-rolled crypto.**
  `PasswordHasher` and cookie authentication are the framework's first-party
  primitives. In production I would hand credential storage to a managed
  identity provider rather than operate it myself.
- **404 for anything that isn't yours.** Queries are always scoped
  `WHERE UserId = current`, so another user's task is indistinguishable from a
  nonexistent one — no resource-existence leak, and one code path instead of a
  fetch-then-check that can drift.
- **Login failures are deliberately vague.** "Invalid email or password" for
  unknown accounts and wrong passwords alike, and the unknown-account path
  burns an equivalent dummy hash verification so response *timing* doesn't
  reveal which emails are registered either.
- **No client-side router, no state library.** Two screens switch on session
  state; plain `fetch` behind one typed wrapper. Dependencies the app doesn't
  need are risks it doesn't have to carry.

## Deliberately left out (and why)

- **Rate limiting / login lockout.** Nothing throttles password guessing. A
  production deploy would add `AddRateLimiter` on the auth endpoints or an
  upstream throttle before anything else on this list.
- **Server-side session revocation.** Logout clears the cookie, but a captured
  ticket stays valid until expiry (standard for self-contained cookie auth) —
  and since ASP.NET Core persists its data-protection keys in the user profile
  by default, tickets even survive API restarts. Production would manage key
  storage and lifetime explicitly, and add a revocation list if invalidating
  stolen sessions mattered.
- **Email verification / password reset.** Registration accepts a plausible
  email shape (dotted domain, no whitespace); actually proving ownership of an
  address requires an email loop, which is out of scope.
- **Pagination.** The list returns all of a user's tasks. Fine into the
  hundreds; a `?page=` parameter is the obvious extension past that.
- **Purging soft-deleted rows.** Deleted tasks are kept forever to power undo.
  Production would garbage-collect tombstones past some age.
- **Optimistic concurrency.** Updates are last-write-wins. With two tabs open,
  toggling a checkbox on a stale row can overwrite a newer title (the toggle
  PUTs the row it sees). The fix is a rowversion/ETag protocol — machinery this
  app's realistic usage doesn't yet justify, so it's a known limitation instead.
- **HTTPS hardening.** The dev app runs plain HTTP, so the cookie has no
  `Secure` flag locally (`SecurePolicy` defaults to same-as-request; behind TLS
  it would be set). Production: `SecurePolicy = Always` and a `__Host-` prefix.

## What I'd do with another day

1. Rate limiting on auth endpoints (the top item above).
2. Optimistic concurrency (rowversion + `If-Match`, 412 on conflict, a "task
   changed elsewhere" refresh flow in the UI).
3. Pagination + a task counter on the filter tabs.
4. Persisted data-protection keys and the TLS cookie hardening.
5. CI running both test suites (deliberately skipped per the brief).

## How this was built

I drove this with an AI-assisted workflow (Claude Code: Claude Fable 5
orchestrating and reviewing, Claude Opus 4.8 subagents doing the
implementation, at high reasoning effort) and treated it the way I'd run a
small team: wrote a spec with every product and architecture decision
before any code; had implementation done against that spec; then verified
adversarially rather than trusting the output. Concretely: 8 independent
review passes over the finished code (line-by-line, contract audit, cross-file
tracing, reuse/simplification/efficiency/altitude), each candidate finding
then adversarially verified — 17 findings survived and were fixed (including a
registration race, a login timing oracle, and a stale-response race in the
UI); 5 proposed "improvements" were rejected as over-engineering for this
scope. A separate security audit live-probed IDOR, CSRF, XSS, injection, and
session handling. Every fix landed with the full gate green: zero-warning
builds, 31 backend tests, lint-clean strict TypeScript, 17 e2e tests.

The judgment calls — what to build, what to leave out, and what the code says
— are mine, and I'll happily defend any of them.
