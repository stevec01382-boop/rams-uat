# Hutchi RAMS Builder

Interactive Risk Assessment & Method Statement (RAMS) builder for Hutchi. Staff sign in with Microsoft Entra, build a RAMS (risk assessments, COSHH sheets, method statements), generate a PDF and email it.

## Stack
- React 18 + Vite 5 single-page app, hash routing (`src/`)
- Netlify Functions V2 (`netlify/functions/`), shared code in `netlify/functions/lib/`
- Netlify Blobs for storage: stores `rams-library`, `rams-submissions`, `rams-templates`
- Auth: Entra ID via MSAL (browser) and `jose` token validation (server)
- Email: Resend. PDFs: pdfmake (`src/lib/pdf.js`)

## Environments and repos
| | UAT | Production |
|---|---|---|
| GitHub | `stevec01382-boop/rams-uat` | `stevec01382-boop/rams` |
| Local folder | `C:\dev\hutchi-rams-UAT` | `C:\dev\hutchi-rams` (do not edit directly) |
| Netlify project | `uat-rams` (b564e4a8-50ce-4b91-be8f-bdd220db79af) | `rams-production` (9d4df51c-5098-4ebe-bc5c-e5f8c6bcd106) |
| URL | https://uat-rams.netlify.app | https://rams.hutchi.tech |
| Entra app | UAT app registration | Separate production app registration (made by Daniel Blackadder) |

DNS for hutchi.tech is in AWS Lightsail (`rams` CNAME points at the production Netlify site).

## Release process (important)
1. All development happens in the UAT folder, on `main`. Always `git pull origin main` first.
2. Commit and push to `origin` (rams-uat). Netlify deploys UAT automatically.
3. Test on UAT. Only when UAT is confirmed working: `git push prod main` from the UAT folder (the `prod` remote points at the rams repo), then tag both repos (`git tag vX.Y.Z`, push the tag to `origin` and `prod`).
4. Never edit the production folder directly. Never force-push to `prod main`. Ask before running any `git push prod` or tag push.
5. Every release is tested on UAT with the Release Test Pack (Word document kept by Steven) and signed before `git push prod main`. Releases so far: v1.0.0 (ea92b59, go-live), v1.0.1 (ec03f9c, sign-in hardening), v1.0.2 (tag on e727ccc, four-band risk ratings; the code change is b517e90 and e727ccc only adds CLAUDE.md). v1.0.3 (3fea970, library must load before use) is on UAT awaiting Release Test Pack sign-off; not yet on production or tagged.

## Auth and roles
- Token `roles` claim must equal exactly `Admin` or `User` (see `src/auth/msalConfig.js` and `netlify/functions/lib/auth.js`). The Entra app role Value must be `User`, not `Users`.
- Roles are assigned on the Enterprise application (Users and groups): groups RAMS-Admins and RAMS-Users. Users must sign out and back in after a role change.
- There is no dev-mode fallback. If the Entra variables are missing the app shows a locked "Sign-in isn't configured" screen. Local testing needs `VITE_ENTRA_*` values or mocked auth.
- Env vars (names only, never commit values): `VITE_ENTRA_CLIENT_ID`, `VITE_ENTRA_TENANT_ID`, `VITE_ENTRA_REDIRECT_URI`, `ENTRA_CLIENT_ID`, `ENTRA_TENANT_ID`, `RESEND_API_KEY` (secret), `RESEND_FROM_EMAIL`. Only `RESEND_API_KEY` is marked secret in Netlify, because secret `VITE_` values trip Netlify's secrets scan.

## Data and behaviour notes
- Netlify Blobs reads are eventually consistent by default. All stores use `getStore({ name, consistency: 'strong' })`. Keep it that way: stale reads made newly saved library entries vanish and risked lost updates.
- `readLibraryList` throws rather than re-seeding when stored data isn't an array, so admin edits are never wiped. Seeding happens only when the value is null/undefined.
- Library items are archived, never deleted (`archived: true`), so existing drafts keep working. Pickers show only non-archived items. The Home page counts live non-archived entries.
- References: RAs are two-digit (RA10), COSHH are COSHH26-xx, method statements SWMxx. Old Ref01-Ref30 COSHH and MS-CAB/TAC/BAL entries are archived.
- Project fields: `project.jobType` ('' | 'service' | 'project'), `project.hasPrincipalContractor`, `project.principalContractor`. Duplicating a RAMS clears all three; revisions keep them.
- Risk bands (`src/lib/riskBand.js`, 5x5 matrix): 1-4 Low, 5-10 Medium, 12-16 High, 20-25 Very High. Used by the pill and the PDF.
- Drafts autosave to localStorage key `hutchi-rams-draft-v1` after a short delay (wait about 1.2 s in tests before reading it).

## Library import scripts
- `scripts/import-library-2026.mjs` (Kevin King's 2026 document set). Always run as a dry run first, then `--apply --archive-old`. It writes a backup before changing anything.
- `scripts/copy-library-uat-to-prod.mjs` copies the UAT library to production.
- Scripts need a Netlify personal access token and `SITE_ID`. Never commit tokens, import PDFs or backup files.

## Testing
- No heavy test suite. Use Playwright with `/.netlify/functions/*` mocked via `page.route`, running against `vite preview`.
- After changing `riskBand`, `validate.js`, `pdf.js` or library code, run a quick script and `npx vite build`.

## Conventions
- When asked to change code, give complete replacement files rather than diffs (owner preference), unless Claude Code is editing the repo directly.
- UK English. Hutchi brand: blue `#3777FF`, midnight `#140D1C`, Calibri in Word documents.
- Avoid yellow for anything meant for print.
- Use fictional data in tests and UAT; never put real credentials or personal data in the repo.

## People
- Steven Cook: IT Projects lead and system owner (does not test his own work).
- Mark Hutchison: business owner. Kevin King: implementation lead and Admin-journey tester. Daniel Blackadder: makes Entra changes.
- UAT testers: AV Projects (Tom Farr, Dave West, Robyn Calder), Technical Solutions (Chris New), Service & Support (Graham Robertson), IT Projects (Debbie Lindsey), Engineering (Luke Coughlan, Gary Curran).

## Open items
- 2026 library confirmed on production by dry run on 2 Dec 2026 (all refs present, old entries archived). Do not re-run `--apply` there: it would overwrite admin edits.
- Documents (UAT Test Plan v1.3, Release Test Pack, User/Admin guides, What's New) were updated on 2 Dec 2026. Update the What's New note and any affected guide with each release.
- 10 COSHH assessments imported archived because unsigned: 04, 06, 11, 13, 15, 18, 19, 21, 25, 31. Restore each when Kevin signs it off.
- SWM04 links to RA11 Abrasive Wheels, which isn't in the 2026 RA set. MS-BAL-01 Balustrading is archived with no replacement.
- Method statement scope, PPE, plant and competence fields are stored but not yet shown in the app.
- Upgrade ideas (parked): mobile-friendly layout/PWA, server-side drafts, archive/delete RAMS, QA review and remote signing, notifications, dashboards, short-form service RAMS, photo attachments, integrations, multi-language PDFs.
