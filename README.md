# Job tracker

A private job list with phone alerts. The site (`public/`, `api/`, `lib/`) runs on Vercel with a private Blob store. A GitHub workflow runs `checker/check.py` every 10 minutes: it reads the public job boards in `checker/boards.txt` and sends new openings to the site, which notifies the phone.

Vercel is not linked to GitHub, so a push does not deploy. A new deployment downloads the latest `main` (see `installCommand` in `vercel.json`).

Settings kept in Vercel, never here: `PASSCODE`, `SECRET`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `REPO`, `SITE_URL`.
