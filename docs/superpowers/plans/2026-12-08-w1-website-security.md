# W1 Website Security Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the security findings S2–S7, S9, S10 and S12 in the live resortstatus.com server before Stevens Pass opens, with tests, on a branch the owner deploys.

**Architecture:** Small, independent hardening changes in `is-stevens-open`. Two shared helpers carry the reusable parts: `src/core/html-safety.ts` (attribute escaping, inline-script serialization) and `src/core/log-redaction.ts` (secret query params). The `GET /` page gets a per-request CSP nonce instead of `'unsafe-inline'`. The Reddit OAuth setup routes are off unless explicitly enabled and keyed.

**Tech Stack:** Node 24, TypeScript, Express 4, helmet 8, plain `assert` tests run by `ts-node` via `scripts/run-tests.ts`.

**Spec:** `resort-status/docs/superpowers/specs/2026-12-08-resort-status-app-design.md` (Track W1, D10, D11). Findings: `resort-status/docs/website/09-risks-and-security.md`.

**Repo / branch:** `/Users/matheusgoncalves/CODE/GIT/is-stevens-open`, branch `fix/w1-security` from `main` (`678dc0f`).

## Global Constraints

- Never read `.env`. Never print, log or commit a secret value. Tests use obviously fake values (`test-secret`, `TESTTOKEN123`).
- Every new test file is added to the `testFiles` array in `scripts/run-tests.ts`, or it won't run.
- Tests follow the existing style: plain `assert`, `process.env` set before `require`, `loadApp()`/`startServer()` as in `tests/security-endpoints.test.ts`.
- Public behaviour for valid requests stays the same: valid `?resortKey=` still lands in icon/OG URLs, GA still loads, and the service worker still registers.
- No deploys, no Heroku config changes. The owner does both; the plan ends with their commands.
- Gate: `npm run build` (sass + tsc + ui bundle + all tests) exits 0 before every commit that touches `src/`.

## Review Focus

1. **A valid resort key with a query-string combination** (`/?resortKey=crystal-mountain&hostMode=multi-resort`): icon/OG URLs still carry `?resortKey=crystal-mountain`. Covered in Task 1.
2. **CSP blocking legit scripts:** GA snippet, service-worker registration and the injected config must all carry the nonce. If any inline `<script>` lacks it, the page breaks silently in production. Covered in Task 2 (every inline script has the nonce) plus the browser smoke check in Task 7.
3. **The `GET /` failure path:** `res.sendFile(index.html)` in the catch runs without nonces under the new CSP, so GA and service-worker registration are blocked there. This is accepted (an error path only) but must not throw. Covered in Task 2.
4. **Reddit setup when the flag is on but the key is wrong or missing:** must return 404, never redirect to Reddit. Covered in Task 3.
5. **Redaction of a URL with several params, or an encoded token:** `token=a%2Bb&other=1` → `token=[REDACTED]&other=1`. Covered in Task 4.

---

### Task 0: Branch and baseline

- [ ] **Step 1:** `cd /Users/matheusgoncalves/CODE/GIT/is-stevens-open && git switch -c fix/w1-security`
- [ ] **Step 2:** Run `npm run build`. Expected: exit 0. Record the pass count. If the baseline fails, stop and report; don't fix unrelated failures in this branch.

### Task 1: Stop reflecting raw input into `GET /` HTML (S3, part 1)

**Files:**
- Create: `src/core/html-safety.ts`
- Modify: `src/core/server.ts` (the `GET /` handler, ~lines 458–600)
- Test: `tests/root-html-injection.test.ts` (new; add to `scripts/run-tests.ts`)

**Interfaces:**
- Produces:
  - `escapeHtmlAttribute(value: string): string` escapes `& < > " '` to entities.
  - `serializeForInlineScript(value: unknown): string` is `JSON.stringify` with `<`, `>`, `&`, U+2028 and U+2029 escaped as `<`, `>`, `&`, ` `, ` `.

- [ ] **Step 1: Write failing tests** in `tests/root-html-injection.test.ts`. Reuse the `stubDependencies`/`loadApp`/`startServer` pattern from `tests/security-endpoints.test.ts`. Set `NODE_ENV=production` so invalid keys don't redirect.
  - `escapeHtmlAttribute('"><x>&\'')` → `'&quot;&gt;&lt;x&gt;&amp;&#39;'`
  - `serializeForInlineScript({ a: "</script><x>" })` → the result does not contain `</script>` and `JSON.parse` of it returns the input.
  - `GET /?resortKey=%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E` → status 200, body does not contain `"><script>alert(1)`, and the favicon `href` has no `?resortKey=` suffix.
  - `GET /?resortKey=crystal-mountain` → body contains `?resortKey=crystal-mountain"` in the favicon `href` and in `og:image`.
  - `GET /?resortKey=crystal-mountain&hostMode=multi-resort` → same as the previous case (Review Focus 1).
  - `GET /` with header `Host: evil.example"><x` → if Node rejects the header (400), accept that; otherwise the body does not contain `"><x`.
- [ ] **Step 2:** `npx ts-node tests/root-html-injection.test.ts`. Expected: FAIL on the reflection assertions.
- [ ] **Step 3: Implement the helpers** in `src/core/html-safety.ts`. In the handler:
  - Build `resortKeySuffix` only when `resortResolution.ok` and `typeof req.query.resortKey === "string"`, using `activeResortKey` (validated), never the raw query.
  - Wrap every interpolated attribute value (`webApp.*`, host-derived `ogImageAbsoluteUrl`, `requestResortConfig.key`) in `escapeHtmlAttribute`.
  - Replace each `JSON.stringify(x)` inside `constantsScript` with `serializeForInlineScript(x)`.
- [ ] **Step 4:** Run the test file. Expected: PASS. Then `npm run build`. Expected: exit 0.
- [ ] **Step 5: Commit** `fix(security): validate and escape values injected into index HTML`

### Task 2: Per-request CSP nonce, no `'unsafe-inline'` scripts (S3, part 2)

**Files:**
- Modify: `src/core/server.ts` (helmet config ~236–257; middleware before helmet; `GET /` handler)
- Test: `tests/root-html-injection.test.ts` (extend)

**Interfaces:**
- Consumes: Task 1's helpers.
- Produces: `res.locals.cspNonce: string` (base64, 16 random bytes) set by a middleware registered before `helmet`.

- [ ] **Step 1: Write failing tests:**
  - `GET /` → the `content-security-policy` header's `script-src` does not contain `'unsafe-inline'` and contains `'nonce-<n>'`.
  - Every `<script` tag in the body without a `src` attribute carries `nonce="<n>"` with the same `<n>`.
  - Two requests return different nonces.
  - `GET /terms.html` → 200 (static files unaffected).
- [ ] **Step 2:** Run. Expected: FAIL (`'unsafe-inline'` present, no nonce).
- [ ] **Step 3: Implement:**
  - Add the nonce middleware (`crypto.randomBytes(16).toString("base64")`).
  - In helmet `scriptSrc`, replace `"'unsafe-inline'"` with ``(_req, res) => `'nonce-${(res as Response).locals.cspNonce}'` `` and keep the GA hosts. Leave `styleSrc` as it is (S11 is deferred to the web build).
  - In `GET /`, after all replacements, rewrite every exact `<script>` opening tag (inline scripts only) to `<script nonce="${nonce}">`. The injected `constantsScript` uses `<script>`, so it's covered.
  - The catch-path `sendFile` stays as it is.
- [ ] **Step 4:** Run the test file. Expected: PASS. `npm run build`. Expected: exit 0.
- [ ] **Step 5: Commit** `fix(security): replace unsafe-inline scripts with per-request CSP nonce`

### Task 3: Lock the Reddit OAuth setup routes (S2, S6 for this route)

**Files:**
- Modify: `src/core/config.ts` (add a getter beside `REDDIT_EXTERNAL_KEY`, ~line 408)
- Modify: `src/routes/redditAuthRoute.ts`
- Test: `tests/reddit-auth-route.test.ts` (new; add to the runner)

**Interfaces:**
- Produces:
  - `config.REDDIT_OAUTH_SETUP_ENABLED: boolean` = `getBoolEnv("REDDIT_OAUTH_SETUP_ENABLED", false)`.
  - The `secretsMatch(expected, provided)` logic is reused by exporting it from `src/middleware/external-requests-secret.ts`, not copied.

Rules:
1. Flag off → both routes return 404 (`text/plain` "Not found").
2. Flag on → `/auth/reddit` requires `?key=` matching `REDDIT_EXTERNAL_KEY` (non-empty, constant-time); otherwise 404.
3. The callback accepts state **only** from the cookie. Remove the `REDDIT_EXTERNAL_KEY` fallback in `isValidState`.
4. Token-exchange and Heroku errors throw a message with the status only, never the response body.

- [ ] **Step 1: Write failing tests.** Fake env: `REDDIT_CLIENT_ID=id`, `REDDIT_REDIRECT_URI=https://x/cb`, `REDDIT_OAUTH_SCOPE=read`, `REDDIT_OAUTH_DURATION=permanent`, `REDDIT_EXTERNAL_KEY=test-key`. Each case uses `redirect: "manual"`.
  - Flag unset → `GET /auth/reddit` 404; `GET /auth/reddit/callback?state=test-key&code=c` 404.
  - Flag `true`, no key → 404 and no `location` header.
  - Flag `true`, `?key=wrong` → 404 (Review Focus 4).
  - Flag `true`, `?key=test-key` → 302, `location` starts with `https://www.reddit.com/api/v1/authorize`.
  - Flag `true`, callback with `state=test-key&code=c` and no cookie → 400 (the fallback is gone).
  - Unit: stub `fetch` to return 401 with body `secret-body`; the error thrown by the token exchange contains `401` and does not contain `secret-body`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** per the rules above. Apply rule 4 to `exchangeCodeForTokens`, `storeRefreshToken` and `src/fetchers/community/reddit/reddit-token.ts:75-79`. Update the 400 message text to drop the `REDDIT_EXTERNAL_KEY` mention. Add `REDDIT_OAUTH_SETUP_ENABLED=false` with a one-line comment to `.env.example`.
- [ ] **Step 4:** Run the new test and `tests/reddit-token.test.ts`. Expected: PASS. `npm run build`. Expected: exit 0.
- [ ] **Step 5: Commit** `fix(security): gate Reddit OAuth setup behind flag and key; drop state fallback`

### Task 4: Redact secrets from logged URLs (S4, S5)

**Files:**
- Create: `src/core/log-redaction.ts`
- Modify: `src/fetchers/snowfall/nws-wrh/nws-wrh-timeseries.ts:497,518`; `src/fetchers/forecast/noaa/noaa.ts:293,347,389` (no secrets today; apply for consistency)
- Test: `tests/log-redaction.test.ts` (new; add to the runner)

**Interfaces:**
- Produces: `redactUrlSecrets(url: string): string`. Replaces the value of any query param whose name matches, case-insensitively, `token`, `bearer_token`, `accesscode`, `access_code`, `key`, `api_key`, `apikey` or `client_secret` with `[REDACTED]`, keeping the other params and their order. Input that isn't a URL is returned with the same param-pattern replacement applied by regex.

- [ ] **Step 1: Write failing tests:**
  - `redactUrlSecrets("https://api.synopticdata.com/v2/stations/timeseries?stid=MTB42&token=TESTTOKEN123&recent=60")` → `"https://api.synopticdata.com/v2/stations/timeseries?stid=MTB42&token=[REDACTED]&recent=60"`
  - `...?AccessCode=abc&x=1` → `...?AccessCode=[REDACTED]&x=1`
  - `token=a%2Bb&other=1` → `token=[REDACTED]&other=1` (Review Focus 5)
  - A URL with no secret params is unchanged.
  - `"HTTP 500 for https://h/p?bearer_token=zzz"` (free text) → contains `bearer_token=[REDACTED]` and not `zzz`.
- [ ] **Step 2:** Run. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** At the throw/log sites listed above, use `redactUrlSecrets(url)`. Run `grep -rn -E '\$\{(url|requestUrl|fullUrl)\}' src` and confirm that every remaining hit in an `Error(` or `console.` call is wrapped.
- [ ] **Step 4:** Run the test file and `tests/fetchers/nws-wrh-timeseries.test.ts`. Expected: PASS. `npm run build`. Expected: exit 0.
- [ ] **Step 5: Commit** `fix(security): redact secret query params from logged URLs`

### Task 5: Smaller hardening: static path guard, error leakage, Brownrice dead agent (S7, S9, S10)

**Files:**
- Modify: `src/core/server.ts` (static guards ~376–383 and ~414–420; error handler ~658–666)
- Modify: `src/fetchers/road/cameras/brownrice/webcams.ts:28-31, 80-83`
- Test: `tests/security-endpoints.test.ts` (extend)

**Interfaces:**
- Produces: `isPathInside(baseDir: string, candidate: string): boolean` in `src/core/html-safety.ts`. It uses `path.relative`; false when the relative path is empty-but-different, starts with `..`, or is absolute.

- [ ] **Step 1: Write failing tests:**
  - `isPathInside("/a/assets", "/a/assets/x.png")` → true
  - `isPathInside("/a/assets", "/a/assets-evil/x.png")` → false
  - `isPathInside("/a/assets", "/a/x.png")` → false
  - `GET /assets/domain/..%2F..%2Fpackage.json` → status ≠ 200
  - Error handler: with `NODE_ENV=test`, a route that throws `new Error("internal detail")` → the response JSON has no `message` containing `internal detail`. Register the route via an exported test hook only if one exists. Otherwise test the handler function directly by exporting it as `errorHandler` from `server.ts`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - Use `isPathInside` in both static guards.
  - The error handler includes `message` only when `config.NODE_ENV === "development"`.
  - Brownrice: remove the ignored `https.Agent({ rejectUnauthorized:false })`. Keep the http fallback, and add a comment saying it's a reachability probe for a public stream with no credentials (S7 accepted as is).
- [ ] **Step 4:** Run the extended test file. Expected: PASS. `npm run build`. Expected: exit 0.
- [ ] **Step 5: Commit** `fix(security): harden static path guard, hide error details outside development`

### Task 6: Untrack local Claude settings (S12)

**Files:** `.gitignore`; remove `.claude/settings.local.json` from the index only.

- [ ] **Step 1:** Add `.claude/settings.local.json` to `.gitignore` under `# misc`.
- [ ] **Step 2:** `git rm --cached .claude/settings.local.json`. Expected output: `rm '.claude/settings.local.json'`. The file stays on disk; don't open or print it.
- [ ] **Step 3: Commit** `chore: stop tracking local Claude settings`

### Task 7: Branch verification and owner hand-off

- [ ] **Step 1:** `npm run build`. Expected: exit 0, test count = baseline + new files.
- [ ] **Step 2:** `npm run lint`. Expected: no new errors in touched files.
- [ ] **Step 3: Browser smoke check** (Review Focus 2). Run `NODE_ENV=production PORT=3999 node dist/core/server.js`. Open `http://localhost:3999/?resortKey=stevens-pass` in Chrome (DevTools MCP).
  - Expected: zero CSP violations in the console, the page renders resort data, the service worker is registered, and a `gtag` request is attempted.
  - Then open `/?resortKey="><script>alert(1)</script>`. Expected: no dialog, and the page renders the default resort.
  - Stop the server.
- [ ] **Step 4:** Run the code review (`/code-review` at the owner's chosen level) on the branch diff, and fix the confirmed findings.
- [ ] **Step 5: Hand-off.** Report the commits, the test counts and the smoke-check results. Give the owner these steps:
  1. Merge `fix/w1-security`.
  2. Deploy to Heroku the usual way (`npm run deploy`).
  3. Leave `REDDIT_OAUTH_SETUP_ENABLED` unset. Set it to `true` only during a Reddit re-auth, then unset it.
  4. Replace `HEROKU_API_KEY` with the narrowest Heroku authorization that can write config vars (`heroku authorizations:create --description "resortstatus reddit setup" --scope <scope>`). Check the current scope names in Heroku's docs first, and use a token that is never a full account key. Then check Heroku's config-var history for unexpected `REDDIT_REFRESH_TOKEN` writes.
