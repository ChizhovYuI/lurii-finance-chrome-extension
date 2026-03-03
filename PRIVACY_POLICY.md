# Privacy Policy — Lurii Finance Chrome Extension

Last updated: March 4, 2026

Lurii Finance Chrome Extension reads MEXC Earn snapshot data from pages on
`https://www.mexc.com/*` and sends it to a locally running `lurii-pfm` daemon
at `http://127.0.0.1:19274`.

## Data processed

- MEXC Earn balances and product metrics (amounts, APR/APY-related values,
  yesterday profit values)
- MEXC account identifier (`digitalId`)
- Technical request metadata required for synchronization

## Purpose

Data is used only to provide the extension's core functionality: syncing MEXC
Earn snapshots to the user's local `lurii-pfm` service.

## Storage

The extension does not persist user financial data in Chrome storage.

## Sharing and sale

- Data is not sold
- Data is not used for advertising
- Data is not shared with third parties, except being sent to the user's own
  local endpoint (`127.0.0.1`)

## Security

The extension runs on `https://www.mexc.com/*` and sends snapshots to
`127.0.0.1` over local loopback HTTP.

## Contact

For privacy questions: `chigovyi92@gmail.com`
