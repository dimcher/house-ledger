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

## Install on a phone

- iPhone: open the site in Safari, Share, Add to Home Screen.
- Android: open the site in Chrome, menu, Install app.
