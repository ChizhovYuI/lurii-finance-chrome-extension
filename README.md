# lurii-finance-chrome-extension

Chrome extension for syncing balances from supported providers to Lurii Finance backend.

## Current behavior

- `source_type` is resolved from the current site hostname.
- Source identity is sent via local daemon URL query params:
  - `source_type=<resolved from site>`
  - `uid=<account identifier>`
- Adds a **Sync Lurii** button directly into the site header.
- Sync target is the local lurii-pfm endpoint:
  - `http://127.0.0.1:19274/api/v1/ext/snapshot?source_type={sourceType}&uid={uid}`

Current mapping:

| Site | source_type | uid |
|------|-------------|-----|
| `*.mexc.com` | `mexc_earn` | MEXC digitalId |
| `*.emcd.io` | `emcd` | EMCD account email |

## Universal body

Extension posts `schemaVersion = lurii.extension.snapshot.v1` with:

- `source.type = <resolved source_type>`
- `source.uid = <account identifier>`
- `snapshot.summary` and `snapshot.assets`
- Raw provider payloads for debugging.

## Install (unpacked)

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this repo directory

## Usage

### MEXC Earn

1. Log in to MEXC.
2. Open any `https://www.mexc.com/*` page (header must be visible).
3. Click **Sync Lurii** in header.

### EMCD Coinhold

1. Log in to EMCD.
2. Open `https://emcd.io/wallets/` (sidebar header must be visible).
3. Click **Sync Lurii** in the sidebar header.

## Notes

- Requires an active logged-in session on each site.
- If a site changes its web auth/cookie model, sync can break.
