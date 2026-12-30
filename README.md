# Job tracker

A private job list with phone alerts. The site (`public/`, `api/`, `lib/`) runs on Vercel with a private Blob store. A GitHub workflow runs `checker/check.py` every 10 minutes: it reads the public job boards in `checker/boards.txt` and sends new openings to the site, which notifies the phone. GitHub's schedule can be late or not start, so `api/latest.js`, which the phone widget reads all day, also starts the same check through `api/boards.py`, at most every 15 minutes.

Vercel is not linked to GitHub, so a push does not deploy. A new deployment downloads the latest `main` (see `installCommand` in `vercel.json`).

Settings kept in Vercel, never here: `PASSCODE`, `SECRET`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `REPO`, `SITE_URL`.

`gmail/Code.gs` is a Google Apps Script the owner runs in their own account. It adds jobs from job alert emails, and from a Google Sheet it makes, using the key shown under Sources.
