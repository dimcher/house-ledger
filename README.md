# House Ledger

Small expense tracker with receipts for web, Android and iPhone.

Every entry has a building and a category as two separate fields, so one building can be reviewed across all categories.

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
```

`npm run format` fixes the formatting. To run the checks before every commit: `pre-commit install`.

## First deploy

1. `npx wrangler login`
2. `npx wrangler d1 create house-ledger`, then add the printed `database_id` to `wrangler.jsonc`.
3. `npx wrangler r2 bucket create house-ledger-receipts`
4. `npm run deploy`
5. In the Cloudflare dashboard, turn on Access for the app and allow only your email.
6. Put the Access team domain (without `https://`) and the application audience tag into `vars` in `wrangler.jsonc`, then deploy again.

Until step 6 is done, the API refuses every request on the public address.

For automatic deploys from `main`, add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and the variable `DEPLOY_ENABLED=true` in GitHub.

## Read receipts automatically (optional)

The app can fill in the amount, vendor, date and description from a photo or PDF. It only fills empty fields, and you can save without waiting for it.

This is off until you add an Anthropic API key from https://platform.claude.com:

- Live site: `npx wrangler secret put ANTHROPIC_API_KEY`
- Your computer: add `ANTHROPIC_API_KEY=...` to `.dev.vars`

When it is on, the first receipt you add to an entry with no amount is sent to Anthropic, which charges for each read. Delete the key to turn it off. Set a monthly spend limit in the Anthropic console.

## Install on a phone

- iPhone: open the site in Safari, Share, Add to Home Screen.
- Android: open the site in Chrome, menu, Install app.
