# lurii-finance-chrome-extension

Chrome extension MVP for syncing MEXC Earn balances to Lurii backend.

## Current behavior

- No source list pull from backend.
- `source_type` is resolved from current site hostname.
- Source identity is sent via webhook URL query params:
  - `source_type=<resolved from site>`
  - `uid=<MEXC digitalId>`
- `uid` is read live from MEXC `POST /ucenter/api/user_info` (`response.data.digitalId`).
- Adds a `Sync Lurii Finance` button directly into MEXC header.

Current mapping:

- `*.mexc.com` -> `source_type=mexc_earn`

## Settings

Only one setting:

- `webhookUrl`

Default:

```text
http://127.0.0.1:19274/api/v1/ext/snapshot?source_type={sourceType}&uid={uid}
```

Supported placeholders:

- `{sourceType}` (resolved from current site mapping)
- `{uid}` (resolved from `digitalId`)
- `{digitalId}` (alias of `{uid}`)

If query params are missing in URL, extension appends `source_type` and `uid` automatically.

## Universal body

Extension posts `schemaVersion = lurii.extension.snapshot.v1` with:

- `source.type = <resolved source_type>`
- `source.uid = <digitalId>`
- `snapshot.summary` and `snapshot.assets`
- raw provider payloads for debugging.

## Install (unpacked)

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this repo directory

## Usage

1. Log in to MEXC.
2. Open any `https://www.mexc.com/*` page (header must be visible).
3. Click **Sync Lurii Finance** in header.

Alternative:

1. Open extension popup.
2. Click **Sync Now**.

## Notes

- Requires active logged-in MEXC session.
- If MEXC web auth/cookie model changes, sync can break.
