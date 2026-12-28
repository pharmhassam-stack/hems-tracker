# HEMS

A single-user, responsive university application tracker. The overview separates upcoming deadlines, openings and personal follow-ups. Dates use Pakistan time. Submitted records keep follow-ups but drop application deadlines. Archived records and the recoverable bin are separate.

## Installation

Use Node 22 or 24. Run schema.sql on an empty Neon Postgres database, then configure DATABASE_URL and ACCESS_CODE as private server-only environment variables. Never commit credentials, exports or application history. Choose a long random access code for a public deployment. Run npm install, npm test and npm run dev with those variables available. Deploy the project root to Vercel with the Other preset and public output directory. The server requires HTTPS or localhost for its secure cookie.

## Data

Use Import & export to preview a JSON backup, CSV or tab-separated rows before adding programmes. Only university and programme are required. Headerless rows use university, programme, country, deadline (YYYY-MM-DD), link and notes. Existing IDs and matching university/programme/intake combinations are skipped. Full JSON includes the archive and bin. Keep backups private. An import adds new records and never overwrites edits.

The API uses a rolling 400-day device cookie and a database-backed five-attempt limit per 15 minutes across the workspace. Signing out revokes the current device. Revoke all devices in Postgres when rotating credentials. Updates require the current revision. The database keeps the original snapshot plus recent revisions for recovery. Full-list saves are designed for personal use only.

Icons from Lucide, see LICENSE.icons.
