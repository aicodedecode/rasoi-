# Security review

This is a focused, source-first review of the PHP app. It follows the guidance-mode checklist from
[cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill): attack classes, web
protocol and auth, client-side and the "obvious things" list. It covers SQL injection, XSS, CSRF,
auth and sessions, file upload, config and secrets, and deployment exposure. Every check was tested
locally against PHP 8.4 and MariaDB 11.8 (`tests/smoke.sh`, `tests/browser.test.js`).

## Trust boundaries

- **Anonymous visitors** can read recipes, search and filter. Their favourites and shopping list stay in
  their own browser (`localStorage`), and public pages set no cookies.
- **Admin** is a single role that writes recipe content. It sits behind a session cookie.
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
- **File upload:** none. Images are generated SVG, so there is no upload surface.
- **Config and secrets:** no credentials in the repo and no default admin. `config.php` is git-ignored and
  `.htaccess` denies `config*.php`, `database.sql`, `*.py|sql|sh|log`, dotfiles, and the `includes/`,
  `tools/` and `tests/` folders (each also has its own `Require all denied`). The `tools/create_admin.php`
  CLI refuses to run over the web.
- **Headers:** CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and HSTS on HTTPS. Bootstrap
  CSS from the CDN is pinned (5.3.3) with Subresource Integrity.
- **Outbound links:** grocery links are fully URL-encoded and open with `rel="noopener noreferrer"`.
  WhatsApp text is `encodeURIComponent`-encoded.
- **Abuse limits:** search input is capped at 80 characters, servings at 1–50, and admin fields have length caps.

## Residual risks and operator notes

- Throttling keys on `REMOTE_ADDR`. Behind a CDN or proxy, every visitor may share one IP, so the
  per-username limit becomes the main control. Use a strong admin password either way.
- Until `install.php` is deleted it stays on the server, locked. Delete it after installing.
- `localStorage` data (favourites, list) belongs to the visitor and is not secret. Anyone using the same
  browser can see it.
- Keep PHP updated through hPanel, and turn on `force_https` once SSL is active.

## Reporting

Please report vulnerabilities privately to the site owner rather than in public issues.
