# Security review

This is a focused, source-first review of the PHP app. It follows the guidance-mode checklist from
[cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill): attack classes, web
protocol and auth, client-side and the "obvious things" list. It covers SQL injection, XSS, CSRF,
auth and sessions, file upload, config and secrets, and deployment exposure. Every check was tested
locally against PHP 8.4 and MariaDB 11.8 (`tests/smoke.sh`, `tests/browser.test.js`).

**v2 re-review (December 2026)** covers the new attack surface: visitor reviews (the first anonymous write
path), CSV import (the first file upload), the service worker and offline cache, the JSON API, clean URLs,
sitemap/robots/canonical URLs, JSON-LD and the bilingual output helpers. See *v2 findings* below.

## Trust boundaries

- **Anonymous visitors** can read recipes, search and filter. Their favourites, shopping list, pantry, week
  plan and language choice stay in their own browser (`localStorage`), and public pages set no cookies.
  Since v2 they can also **submit a review**. That is the only anonymous write, and nothing they submit is
  shown to anyone until an admin publishes it.
- **Admin** is a single role that writes recipe content, moderates reviews and imports/exports CSV. It sits
  behind a session cookie.
- **Service worker** runs in the visitor's browser with the site's origin. It is a cache, not a privilege
  boundary, but a bad one could serve stale or private pages, so its rules are listed below.
- **Installer** is a one-time setup page. It is the most sensitive route until the first admin exists.

## Findings and fixes

| # | Area | Finding | Status |
|---|------|---------|--------|
| 1 | Installer | Anyone who reached `install.php` before the owner could create the first admin account. | **Fixed.** The installer asks for the database password from `config.php` (checked with `hash_equals`), locks once an admin exists (403), and tells the owner to delete it. |
| 2 | Auth | A per-IP login throttle alone allows distributed guessing. | **Fixed.** 5 failures per IP *and* 20 per username in 15 minutes return 429 even for the right password. Attempts are pruned daily. |
| 3 | Auth | A user that doesn't exist skipped password hashing, so the response time could reveal valid usernames. | **Fixed.** A dummy hash of the same algorithm is verified, and the error message is the same for both cases. |
| 4 | Passwords | Bcrypt silently truncates passwords at 72 bytes. | **Fixed.** Argon2id is used when PHP supports it, otherwise bcrypt with a 72-character limit. Hashes are upgraded on login (`password_needs_rehash`). |
| 5 | Redirect | The `force_https` redirect used the request's `Host` header (open redirect / cache poisoning risk). | **Fixed.** Uses `canonical_host` from config when set; otherwise the host must match a strict pattern or the request gets a 400. |
| 6 | Errors | An uncaught DB error (e.g. before install) gave a raw 500. | **Fixed.** A global exception handler logs the details and shows a generic page. `display_errors` is off unless `debug` is set in config. |

### v2 findings

| # | Area | Finding | Status |
|---|------|---------|--------|
| 7 | Reviews / CSRF | Public pages deliberately set no cookies, so the usual session CSRF token isn't available for the review form. | **Fixed.** The form carries a stateless HMAC token: `issued.hmac(app_secret, recipe_id, visitor_hash, issued)`. It can't be forged without the server key, is bound to the recipe and the visitor's hashed IP, must be at least 3 s and at most 24 h old, and is compared with `hash_equals`. POSTs whose `Origin` names another site get a 403. A forged or other-recipe token gets a 400. |
| 8 | Reviews / abuse | An anonymous write path invites spam and flooding. | **Fixed.** Limits are 3 per 10 minutes and 10 per day per visitor (429 with `Retry-After`). A hidden honeypot field and the minimum fill time make bots get a fake "thanks" while nothing is stored. Bodies with more than one link are rejected. **All reviews start as `pending`**, and only approved ones are shown, averaged or put in JSON-LD. |
| 9 | Reviews / privacy | Storing IPs for rate limiting is personal data. | **Fixed.** Only `HMAC-SHA256(app_secret, ip)` is stored (`reviews.ip_hash`), never the IP. |
| 10 | Reviews / XSS & spoofing | Names and bodies are attacker-controlled text, including bidi and zero-width tricks. | **Fixed.** Control characters, bidi overrides (U+202A–202E, U+2066–2069) and zero-width characters are stripped. Lengths are capped (name 60, body 1000). Output uses `e()` (+ `nl2br`) on the recipe page and in the admin list. Tested with `<img onerror>` and `<script>` payloads: they render as text in both places. |
| 11 | CSV export | Spreadsheet formula injection (`=HYPERLINK(…)`, `+`, `-`, `@`) when an admin opens an export. | **Fixed.** `csv_guard()` prefixes such cells with `'`, and import reverses exactly that prefix (round trip tested). The download is `Content-Disposition: attachment` with `nosniff`. |
| 12 | CSV import (upload) | First file-upload surface: size, type confusion, partial imports, unvalidated data. | **Fixed.** Admin-only, POST + CSRF. The file must pass `is_uploaded_file`, the 2 MB cap is checked before reading, and the bytes are read once from PHP's temp file (never moved into the web root, never included or executed). Non-UTF-8 files, missing columns and files over 500 rows are refused. Each row goes through the same `validate_recipe_input()` whitelist as the form. Import is one transaction: any bad row rolls back the whole file, and a dry run is on by default. A PHP file uploaded as CSV is rejected as "missing columns" (tested). `.csv` files are also denied by `.htaccess`. |
| 13 | Service worker | A cache could keep admin pages, POST results or tokens, or be abused cross-origin. | **Fixed.** The worker is served from the app root (`worker-src 'self'`, served `no-cache`). It ignores non-GET requests, `/admin/`, `review.php`, `install.php` and any response with `Cache-Control: no-store`, which covers every admin and session page. It caches only same-origin GETs (the app loads nothing from other origins). Cached pages are public HTML. A cached page may carry a stale review token, so the form fetches a fresh one when the visitor starts typing. Caches are versioned and old versions are deleted on activate. |
| 14 | Absolute URLs | Sitemap, canonical, OpenGraph and robots need the host, and a forged `Host` header could poison caches or search results. | **Fixed.** They use `canonical_host` from config when set. Otherwise the host must match `^[A-Za-z0-9.-]+(:port)?$` or `localhost` is used. Set `canonical_host` in production. |
| 15 | JSON-LD / inline JSON | Recipe text inside `<script type="application/ld+json">` could break out with `</script>`. | **Fixed.** `json_encode` with `JSON_HEX_TAG | JSON_HEX_AMP` (and `HEX_APOS/QUOT` for the page-data blocks). These blocks are data, not executed, so the CSP stays `script-src 'self'`. |
| 16 | i18n helper | `bi()`/`t()` emit both languages into the page. | **Checked.** Text-node output uses `e_text()` (`htmlspecialchars` without quote encoding, so it's safe only between tags). Attribute output goes through `t_attr()`, which uses `e()`. Both are unit-tested. Language is a `localStorage` flag that only toggles CSS. |
| 17 | API / filters | `api.php` and the new tag, cuisine and spice filters take user input. | **Fixed.** `api.php` answers only `?v=recipes` (404 otherwise) and returns public data. `tag` and `spice` are whitelisted, `cuisine` must match a letters-only pattern and is a bound parameter, and bad values are ignored (smoke-tested with `<script>` and `' OR 1=1`). Dashboard `GROUP BY` columns come from a fixed list. |
| 18 | Admin moderation | Bulk actions take arrays of IDs. | **Fixed.** POST + CSRF only (other methods get a 405). IDs are cast to int, capped at 200 and bound as placeholders, and `action` is whitelisted. |

No open findings remain in scope.

## Controls verified

- **SQL injection:** every query uses PDO prepared statements with `ATTR_EMULATE_PREPARES = false`.
  Dynamic SQL is only fixed fragments plus bound values. `LIKE` wildcards in search are escaped.
  Filters (region, diet, course, time) are whitelisted, and unknown values are ignored. Tested with
  `'; DROP TABLE` and `' OR 1=1--` payloads.
- **XSS:** all output goes through `e()` (`htmlspecialchars`, `ENT_QUOTES`, UTF-8). Recipe JSON
  for the browser is encoded with `JSON_HEX_TAG|AMP|APOS|QUOT` inside `type="application/json"`.
  The shopping list renders user data with `textContent` only; `innerHTML` is used for static icon
  markup alone. The admin "plate colour" is validated as `#RRGGBB` before it reaches SVG, and
  slugs are restricted to `[a-z0-9-]`. A strict **CSP** (`script-src 'self'`, no inline scripts or
  styles, `object-src 'none'`, `frame-ancestors 'none'`) backs this up. Tested: a `<script>` in search and
  `<img onerror>` / `<b>` in list data render as text.
- **CSRF:** every admin state change (create, edit, delete, password, logout, install) is POST-only and
  checks a 256-bit per-session token with `hash_equals`. Login has a token too (stops login-CSRF). The
  session cookie is `SameSite=Strict`. GET on `delete.php` returns 405. Bad tokens return 400.
- **Sessions:** strict mode, cookies only, `HttpOnly`, `Secure` on HTTPS, `SameSite=Strict`, scoped to the
  app path. The ID is regenerated on login and on password change, which stops fixation (verified:
  an attacker-chosen ID is refused). 2-hour idle timeout. Logout destroys the session and cookie.
  Admin pages send `Cache-Control: no-store` and `noindex`.
- **File upload:** only the admin CSV import (finding 12). Images are generated SVG, so there is no image upload.
- **Config and secrets:** no credentials in the repo and no default admin. `config.php` is git-ignored and
  `.htaccess` denies `config*.php`, `database.sql`, `*.py|sql|sh|log`, dotfiles, and the `includes/`,
  `tools/` and `tests/` folders (each also has its own `Require all denied`). The `tools/create_admin.php`
  CLI refuses to run over the web.
- **Headers:** CSP (with `worker-src 'self'` and `manifest-src 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and HSTS on HTTPS. All CSS,
  JS and fonts are self-hosted (no CDN), so every CSP source is `'self'`.
- **Outbound links:** grocery links are fully URL-encoded and open with `rel="noopener noreferrer"`.
  WhatsApp text is `encodeURIComponent`-encoded.
- **Abuse limits:** search input is capped at 80 characters, servings at 1–50, and admin fields have length caps.
  Reviews are rate-limited per hashed IP, and CSV imports are capped at 2 MB and 500 rows.
- **Client-side storage:** the pantry, planner, list and favourites are read back from `localStorage` and rendered with
  `textContent` only. `innerHTML` is used for fixed icon markup alone. The browser tests inject `<img onerror>` into
  the pantry and list storage and check that it shows as text.

## Residual risks and operator notes

- Throttling keys on `REMOTE_ADDR`. Behind a CDN or proxy, every visitor may share one IP, so the
  per-username limit becomes the main control. Use a strong admin password either way.
- Until `install.php` is deleted it stays on the server, locked. Delete it after installing.
- `localStorage` data (favourites, list, pantry, plan) and the offline page cache belong to the visitor and
  are not secret. Anyone using the same browser can see them. They contain only public recipe content and the
  visitor's own choices.
- A review token can be reused for up to 24 hours from the same IP. That is acceptable because every
  submission still passes the rate limit and moderation, but it is not a one-time nonce.
- Review rate limits key on `REMOTE_ADDR`, like the login throttle. Behind a CDN, configure the real client IP
  at the proxy, or the limit applies to the CDN's address.
- If `app_secret` is not set, a key derived from the DB credentials is used. Set a random `app_secret` so
  rotating the DB password doesn't silently invalidate review tokens, and vice versa.
- Nutrition figures are estimates and are labelled as such; they are not medical or dietary advice.
- Keep PHP updated through hPanel, and turn on `force_https` once SSL is active.

## Reporting

Please report vulnerabilities privately to the site owner rather than in public issues.
