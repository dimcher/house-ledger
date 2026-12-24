# House Ledger

[![CI](https://github.com/dimcher/house-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/dimcher/house-ledger/actions/workflows/ci.yml)

A small private app to record house expenses with receipts. It works in the browser and installs on iPhone and Android.

Category, subcategory, building, cost type and tags are separate lists. Pick a building and you see everything spent on it, across all categories. You can rename or hide any list and add your own.

| Add an expense                                                                       | See one building                                                                  | Yearly report                                                             |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Form with amount, building, category and a photo button](docs/screenshots/add.png) | ![All entries of one building with the total spent](docs/screenshots/entries.png) | ![Yearly totals by building and by category](docs/screenshots/report.png) |

**Contents:** [What it does](#what-it-does) · [Use it](#use-it) · [How it works](#how-it-works) · [Run it on your computer](#run-it-on-your-computer) · [Put it online](#put-it-online) · [Look after the live site](#look-after-the-live-site) · [Backup](#backup) · [Settings](#settings) · [Limits](#limits)

## What it does

- Records expenses, income and refunds, with photo or PDF receipts.
- Filters by any list and year, and searches vendor and description.
- Makes a yearly report, with a CSV download and a zip that also holds the receipts.
- Works with no signal. Entries wait on the phone and upload later.
- Keeps a receipt saved without an amount in an inbox, to finish later.
- Warns when an entry has the same date and amount as another one.
- Can fill in the form from the receipt ([optional](#read-receipts-automatically)).

## Use it

**Install on a phone**

- iPhone: open the site in Safari, then Share, Add to Home Screen.
- Android: open the site in Chrome and tap **Install** on the card at the top, or use menu, Install app.

On Android you can also:

- **Download the Android app:** [APK](https://github.com/dimcher/house-ledger/raw/main/android/app-release-signed.apk) (tap to install) or [AAB](https://github.com/dimcher/house-ledger/raw/main/android/app-release-bundle.aab) (Play Store). Source and build notes in [android/](android/).
- Share a receipt from Gallery, Gmail or Files: tap **Share**, then **Ledger**. It lands in a new entry. Files you share before saving go into the same entry.
- Hold the app icon to jump to **Add expense**, **Entries** or **Report**.

**First time**

1. Tap **Sign in with Google**.
2. In **Add**, take a photo of the receipt, type the amount, and pick a name from each list, or **+ Add new…** if it is not there yet. Every list can stay empty.
3. In **Lists**, rename or hide names, change the order, or make a new list.

**At tax time:** open **Report**, pick the building and year, and download the zip.

## How it works

```
phone or browser  ->  Worker API          ->  D1 (entries, lists)
(installable app)     (checks sign-in)    ->  KV (receipt files)
       |                     |
  saves here first           ->  Anthropic (optional receipt reading)
```

It runs on Cloudflare's free plan. Google confirms who is signing in, and only one account is let in.

Built with React, Hono and TypeScript.

| Folder        | What is in it                                                            |
| ------------- | ------------------------------------------------------------------------ |
| `src/web`     | The app: form, lists, report, and the queue for entries not uploaded yet |
| `src/worker`  | The API and the sign-in                                                  |
| `src/shared`  | Data rules, money and report code used by both                           |
| `migrations`  | Database changes, applied in order                                       |
| `test`, `e2e` | Automated tests, and browser tests at phone size                         |
| `scripts`     | Checks used by CI and after a deploy                                     |

### Safety rules

- **Closed by default.** Every request for data needs a sign-in checked by the server. If a sign-in setting is missing, everyone is refused.
- **Nothing saved is lost.** An entry is kept on the device first, then uploaded, and retried until it works. A retry never makes a second copy.
- **Delete means trash.** Deleted entries can be restored.
- **Money is whole cents.** No rounding errors in the totals.
- **A missing receipt is never hidden.** If one file cannot be fetched, no zip is made.
- **Extras fail quietly.** If receipt reading is off or broken, the form works as usual.

## Run it on your computer

You need Node.js 22.18 or newer, or 24.11 or newer.

```sh
npm install
cp .dev.vars.example .dev.vars
npm run build
npm run dev
```

Open the address Vite prints. There is no sign-in on `localhost`, and the data stays in `.wrangler/` on your computer.

### Checks

| Command                | What it checks                                  |
| ---------------------- | ----------------------------------------------- |
| `npm run check`        | Format, types and lint                          |
| `npm test`             | The API, sign-in, money and report rules        |
| `npm run test:browser` | The app in a browser at iPhone and Android size |

The browser tests use the last build, so run `npm run build` first. Before the first run: `npx playwright install chromium webkit`.

`npm run format` fixes the formatting.

To run the checks before every commit, and to block commits to `main`:

```sh
brew install pre-commit
git config core.hooksPath .git-hooks
```

GitHub runs the same checks on every pull request, and looks for known security problems in packages every night.

## Put it online

You need a Cloudflare account and a Google account. The free Cloudflare plan is enough.

**1. Create the storage and deploy**

```sh
npx wrangler login
npx wrangler d1 create house-ledger
npx wrangler kv namespace create house-ledger-receipts
```

Put the two printed ids into `wrangler.jsonc`: the first as `database_id`, the second as `id` under `kv_namespaces`. Then:

```sh
npm run deploy
```

It prints the address of the site. Everyone is refused until step 3 is done.

**2. Create the Google sign-in key**

1. Open https://console.cloud.google.com/auth/clients and create a client of type **Web application**.
2. Add one authorized redirect URI: `https://your-address/api/sign-in/callback`
3. Keep the page open. Google shows the secret only once.

**3. Add the secrets**

The first three ask for a value. The last one makes its own.

```sh
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put OWNER_EMAIL
openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET
```

**4. Check it**

```sh
scripts/check-live.sh https://your-address
```

It should say that the site is up and asks for sign-in. A new Google key can take from 5 minutes to a few hours to work.

### Deploy from GitHub (optional)

To deploy each merge to `main`, add these in the GitHub repository settings:

- Secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
- Variables: `DEPLOY_ENABLED=true` and `APP_URL`, the full address of the site

### Read receipts automatically

The app can fill in the amount, vendor, date and description from a photo or PDF. It only fills empty fields, and you can save without waiting for it.

This is off until you add an Anthropic API key from https://platform.claude.com:

- Live site: `npx wrangler secret put ANTHROPIC_API_KEY`
- Your computer: add `ANTHROPIC_API_KEY=...` to `.dev.vars`

When it is on, the first receipt you add to an entry with no amount is sent to Anthropic, which charges for each read. Set a monthly spend limit in the Anthropic console. Delete the key to turn it off.

## Look after the live site

| To do this                                              | Do this                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Check it is up and closed to strangers                  | `scripts/check-live.sh https://your-address`                                   |
| See live errors                                         | `npx wrangler tail`, or the Logs tab of the Worker in the Cloudflare dashboard |
| Go back to the version before                           | `npx wrangler rollback`. This does not undo database changes                   |
| Sign out every device, for example after losing a phone | `openssl rand -base64 48 \| npx wrangler secret put SESSION_SECRET`            |

## Backup

Every night GitHub copies all data and receipts, including the trash, into a second private repository named `<this repository>-backup`. Then it restores the copy into an empty database and compares the two. If anything fails, it opens an issue here.

The copy is not encrypted. Anyone who can open the backup repository can read it. A receipt that was copied once is never removed from it, and the git history keeps every older version of the data.

**Turn it on**

1. Create an empty private repository named `<this repository>-backup`, with a README so that it has a `main` branch.
2. Make a key pair with `ssh-keygen -t ed25519 -N '' -f backup-key`. Add `backup-key.pub` to the backup repository under **Settings, Deploy keys**, with write access. Save `backup-key` in this repository as the secret `BACKUP_DEPLOY_KEY`. Then delete both files.
3. In Cloudflare, create an API token with only **D1: Read** and **Workers KV Storage: Read**. Save it as the secret `CLOUDFLARE_BACKUP_TOKEN`. Save the account id as the secret `CLOUDFLARE_ACCOUNT_ID`.
4. Set the variable `BACKUP_ENABLED` to `true`, then run **Nightly backup** once from the **Actions** tab.

**Restore**

A restore only fills an empty database. It never writes over data that is already there.

1. Get the backup next to this folder: `git clone <address of the backup repository> ../ledger-backup`. For an older day, check out an older commit there.
2. Create new storage with the two `create` commands from [Put it online](#put-it-online), under new names, and put the new ids into `wrangler.jsonc`.
3. Run `scripts/ledger-backup.sh restore ../ledger-backup/ledger --remote`
4. Run `npm run deploy`, then open the site and look at a few entries and receipts.

To look at a backup without touching the live site, use `--local` in place of `--remote` in a fresh copy of this project, then run `npm run dev`.

## Settings

| Name                                            | Where            | What it does                                              |
| ----------------------------------------------- | ---------------- | --------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`      | Worker secrets   | The Google sign-in key. Required                          |
| `OWNER_EMAIL`                                   | Worker secret    | The only Google account let in. Required                  |
| `SESSION_SECRET`                                | Worker secret    | Signs the session cookie, 32 characters or more. Required |
| `ANTHROPIC_API_KEY`                             | Worker secret    | Turns on receipt reading. Optional                        |
| `LOCAL_USER`                                    | `.dev.vars`      | Skips sign-in, on `localhost` only                        |
| `DEPLOY_ENABLED`, `APP_URL`                     | GitHub variables | Automatic deploys, and the address to check after them    |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub secrets   | Let GitHub deploy. The backup uses the account id too     |
| `BACKUP_ENABLED`                                | GitHub variable  | Turns on the nightly backup                               |
| `CLOUDFLARE_BACKUP_TOKEN`                       | GitHub secret    | Lets the backup read the data. It cannot change anything  |
| `BACKUP_DEPLOY_KEY`                             | GitHub secret    | Lets the backup write to the backup repository            |

## Limits

- The [backup](#backup) runs once a night, so it can miss the changes of the last day.
- One person. There are no shared accounts.
- A sign-in lasts 90 days, then you sign in again.
- A receipt file can be up to 15 MB. Photos are made smaller before upload.
- The free plan holds 1 GB of receipts. When it is full, new receipts wait on the device and nothing is charged.
- The Entries tab shows the newest 500 matches. Totals and the report count all of them.

See [CHANGELOG.md](CHANGELOG.md) for what changed.
