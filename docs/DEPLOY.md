# Publishing the lrnchess beta on GitHub Pages

Nothing here publishes anything by itself. The workflow runs only when you start it by hand.

## What is ready

- **Sub-path support.** GitHub Pages serves a project site from `https://<user>.github.io/<repo>/`. The build reads `LRNCHESS_BASE`, so links, pieces, sounds, puzzle data, fonts, the Stockfish worker and the offline cache all live under that path.
- **Deep links and refresh.** The build writes `404.html` as a copy of the app. GitHub Pages serves it for paths like `/lrnchess/train/puzzles`, and the app routes from there.
- **Feedback.** Send feedback emails reports privately to the support inbox through Web3Forms (see "Email feedback" below). Without the key, the form says sending is not set up.
- **Workflow.** `.github/workflows/pages.yml` installs packages, runs the tests, builds and deploys.

## Steps (one time)

1. Create a repository on GitHub, for example `lrnchess`. It can be public or private. Pages on a private repository needs a paid GitHub plan, and the site itself is always public.
2. Push this project to it. In Git Bash or PowerShell, from the project folder:
   ```
   git remote add origin https://github.com/<you>/lrnchess.git
   git push -u origin master
   ```
3. On GitHub, open the repository's **Settings → Pages**, and under **Build and deployment** choose **GitHub Actions**.
4. Open the **Actions** tab, pick **Deploy to GitHub Pages**, and choose **Run workflow**.
5. When it finishes, the site is at `https://<you>.github.io/lrnchess/`. Repeat step 4 after each update you want testers to see.

## Check before sharing

- Open the site on a phone and a computer: Home, a puzzle, a lesson, a game against the computer, Analyze (Stockfish should reach a depth above 0), Settings → About (licence links open).
- Refresh on a deep page such as `/lrnchess/progress`: it should open that page, not an error.
- Send yourself a test report and check it arrives in the support inbox.

## Test the Pages build on your computer

In Git Bash:
```
LRNCHESS_BASE=/lrnchess/ npm run build && node scripts/pages-preview.mjs
```
Then open `http://127.0.0.1:4179/lrnchess/`. Run `npm run build` afterwards to get the normal build back. (In PowerShell, set the variable first: `$env:LRNCHESS_BASE='/lrnchess/'; npm run build; Remove-Item Env:LRNCHESS_BASE`.) Git Bash may rewrite `/lrnchess/` into a Windows path; if the built links start with `/Program Files/`, put `MSYS_NO_PATHCONV=1 ` in front of the command.

## Email feedback (optional)

Send feedback needs this: reports are emailed privately to lrnchesssupport@gmail.com after the tester ticks a consent box. Without the key, the form explains that sending is not set up.

1. Go to web3forms.com and enter lrnchesssupport@gmail.com. Web3Forms emails that inbox an **access key**. It is free (250 emails a month at the time of writing; check their pricing page).
2. On GitHub: your repository → **Settings → Secrets and variables → Actions → Variables → New repository variable**. Name `WEB3FORMS_KEY`, value the key.
3. Run the Pages workflow again. Send yourself a test report from the live site and check the inbox (and spam folder) to confirm delivery.

Limits and safety: the key is public by design (it can only send mail to that one inbox). Spam is held back by a hidden honeypot field, one email a minute per browser, and Web3Forms' own filtering. The free plan cannot carry attachments, so the form has no screenshot option. If the monthly quota runs out, sending fails with a clear message and the report stays in the form, so nothing typed is lost.

## Live player counter (optional)

The "learning now" number above Send feedback appears only when this is set up and answering. It counts browsers with lrnchess open (several tabs count once), drops anyone quiet for 45 seconds, stores nothing on disk, and keeps no IP addresses or cookies.

Steps (PowerShell or Git Bash, from the project folder; needs a free Cloudflare account):

1. `presence/wrangler.toml` already allows https://lrnchess.github.io (and the local preview). Change `ALLOWED_ORIGINS` only if the site address changes.
2. `cd presence`, then `npx wrangler login` (opens the browser to sign in to Cloudflare), then `npx wrangler deploy`. It prints a URL ending in `workers.dev`.
3. Add a repository variable `PRESENCE_URL` with that URL, and run the Pages workflow again.

Limits: the free Workers plan allows 100,000 requests a day. Each open browser sends one small request every 15 seconds while a tab is visible (the browser asks permission once every two hours, not before each request), so that covers about 800 visitors a day who stay half an hour, about 17 people online around the clock, or a launch hour with 400 people (96,000 requests). Past the limit, requests fail and the counter simply hides until the next day; nothing else on the site is affected. Cloudflare's paid plan (5 USD a month) lifts the limit if you ever need it.

## Privacy and security

- **Saves are local.** Each tester's progress lives in their own browser (IndexedDB and localStorage) on that device. Nothing syncs, and nothing is sent to you. Backups are files the tester downloads from Settings → Your data.
- **No secrets.** The site has no server of its own. Build-time values are the base path, the repository name and, if you add them, the Web3Forms key and the presence URL. All of these are public by design and end up in the site's JavaScript; none of them can read anything.
- **What gets published.** The site is the `dist` folder: the app, the open data files and the licence notices. The repository is public too, so its source, tests and these deploy notes are readable. Private development documents (handoff notes, status, requirements, mockups, Claude settings) are listed in `.gitignore` and never committed to `main`. Commits use the account's GitHub no-reply address.
- **Licence.** lrnchess is GPLv3 (`LICENSE`), matching Stockfish and the GPL piece set it ships.
- **Licences.** Stockfish is GPLv3; its notice and source links ship in `/stockfish/`. Puzzle and opening data are CC0. Pieces and sounds are listed in their `NOTICE.txt` files, all linked from Settings → About.
- **Repeatable installs.** `package-lock.json` is committed and the workflow uses `npm ci`, so every deploy installs exactly the same package versions.
