# Changelog

All notable changes to House Ledger are documented here.

## [Unreleased]

### Added

- Your own lists: category, subcategory, building, cost type and tags to start with. Rename, hide or reorder them, or make new ones.
- Add a missing name straight from the dropdown on the Add screen.
- Nightly backup of all data and receipts to a private GitHub repository, with a restore check every night. Off until it is set up.
- Android: share a photo or PDF from another app straight into a new entry.
- A card with an update button when a new version is ready.
- Android: hold the app icon to jump to Add expense, Entries or Report.
- A card with an install button when the browser offers to install the app.
- Sign in with Google. Only the owner's account is let in.
- Browser tests at iPhone and Android size, run on every pull request.
- Nightly check for known security problems in packages. It opens an issue when it finds one.
- After every automatic deploy, a check that the live site is up and refuses visitors who are not signed in.
- Optional: amount, vendor, date and description are filled in from the receipt. Off until an Anthropic API key is set.
- Yearly report by building and category, with a CSV download and a zip that also holds the receipts.
- Record expenses, income and refunds with photo or PDF receipts, by building and category.
- Inbox for receipts saved without an amount, trash, search, copy and a duplicate warning.
- Entries saved with no signal wait on the device and upload later.

### Fixed

- One entry is now counted as "1 entry", not "1 entries".
