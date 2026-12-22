# House Ledger

Small expense tracker with receipts for web, Android and iPhone.

Every entry has a building and a category as two separate fields, so one building can be reviewed across all categories.

## How it works

```
phone or browser  ->  Cloudflare Access  ->  Worker API  ->  D1 (entries, lists)
(installable app)     (your email only)      (/api/*)    ->  KV (receipt files)
       |                                         |
  saves here first                               ->  Anthropic (optional receipt reading)
```

| Folder        | What is in it                                                            |
| ------------- | ------------------------------------------------------------------------ |
| `src/web`     | The app: form, lists, report, and the queue for entries not uploaded yet |
| `src/worker`  | The API and the sign-in check                                            |
| `src/shared`  | Data rules, money and report code used by both                           |
| `migrations`  | Database changes, applied in order                                       |
| `test`, `e2e` | Automated tests, and browser tests at phone size                         |
| `scripts`     | Checks used by CI and after a deploy                                     |

## Safety design

- **Closed by default.** Every API request needs a sign-in checked by the server. If the sign-in settings are missing, everything is refused.
- **Nothing typed is lost.** An entry is saved on the device first, then uploaded, and retried until it works. A retry never makes a second copy.
- **Delete means trash.** Deleted entries can be restored.
- **Money is whole cents.** No rounding errors in the totals.
- **A missing receipt is never hidden.** If one file cannot be fetched, no zip is made.
- **Extras fail quietly.** If receipt reading is off or broken, the form works as usual.

The free plan holds 1 GB of receipts and needs no card. When it is full, new receipts wait on the device and nothing is charged.

There is no backup outside Cloudflare yet. Until there is, download the yearly zip from the Report tab from time to time.

## Settings

| Name                                            | Where                      | What it does                                           |
| ----------------------------------------------- | -------------------------- | ------------------------------------------------------ |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`              | `vars` in `wrangler.jsonc` | Which sign-in to trust. Required on the live site      |
| `ANTHROPIC_API_KEY`                             | Worker secret              | Turns on receipt reading. Optional                     |
| `LOCAL_USER`                                    | `.dev.vars`                | Skips sign-in on `localhost` only                      |
| `DEPLOY_ENABLED`, `APP_URL`                     | GitHub variables           | Automatic deploys, and the address to check afterwards |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub secrets             | Let GitHub deploy                                      |

## Run it on your computer

```sh
npm install
cp .dev.vars.example .dev.vars
npm run build
npm run dev
```

Open the address Vite prints. Data stays in `.wrangler/` on your computer.

## Checks

```sh
npm run check
npm test
npm run build
npm run test:browser
```

The browser tests use the last build. Before the first run: `npx playwright install chromium webkit`.

`npm run format` fixes the formatting. To run the checks before every commit, and to block commits to `main`: `brew install pre-commit`, then `git config core.hooksPath .git-hooks`.

## First deploy

1. `npx wrangler login`
2. `npx wrangler d1 create house-ledger`, then add the printed `database_id` to `wrangler.jsonc`.
3. `npx wrangler kv namespace create house-ledger-receipts`, then put the printed `id` under `kv_namespaces` in `wrangler.jsonc`.
4. `npm run deploy`
5. In the Cloudflare dashboard, turn on Access for the app and allow only your email.
6. Put the Access team domain (without `https://`) and the application audience tag into `vars` in `wrangler.jsonc`, then deploy again.

Until step 6 is done, the API refuses every request on the public address.

For automatic deploys from `main`, add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and the variables `DEPLOY_ENABLED=true` and `APP_URL` (the full address of the site) in GitHub.

## Check the live site

- Is it up and closed to strangers: `scripts/check-live.sh https://your-address`
- Live errors: `npx wrangler tail`, or the Logs tab of the Worker in the Cloudflare dashboard.
- Go back to the version before: `npx wrangler rollback`. This does not undo database changes.

## Read receipts automatically (optional)

The app can fill in the amount, vendor, date and description from a photo or PDF. It only fills empty fields, and you can save without waiting for it.

This is off until you add an Anthropic API key from https://platform.claude.com:

- Live site: `npx wrangler secret put ANTHROPIC_API_KEY`
- Your computer: add `ANTHROPIC_API_KEY=...` to `.dev.vars`

When it is on, the first receipt you add to an entry with no amount is sent to Anthropic, which charges for each read. Delete the key to turn it off. Set a monthly spend limit in the Anthropic console.

## Install on a phone

- iPhone: open the site in Safari, Share, Add to Home Screen.
- Android: open the site in Chrome, menu, Install app.
