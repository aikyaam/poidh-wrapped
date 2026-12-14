# poidh Wrapped 2026

Your year on [poidh](https://poidh.xyz), wrapped: bounties posted and backed,
claims submitted and won, ETH in and out, and the moments that stood out.

**Live:** https://aikyaam.github.io/poidh-wrapped/

Built for [poidh bounty #1592](https://poidh.xyz/base/bounty/1592).

## How it works

- Read-only. No wallet connection, no signatures, no seed phrases, no funds moved.
- Resolves a wallet address or ENS name (via `api.ensideas.com`).
- Pulls the public account JSON from `https://poidh.xyz/account/<address>/data`.
- Counts only activity created in **2026 (UTC)**.
- Covers **Ethereum mainnet, Arbitrum and Base** — the API returns all chains; the
  UI filters by timestamp and links each item back to its chain-specific URL.
- ETH in = sum of `relationship.contributionAmountFormatted` for bounties the
  wallet funded in 2026.
- ETH earned = sum of `amountFormatted` from each won claim's bounty, fetched from
  its `dataUrl` (first 20 wins, for browser performance).
- Share card is drawn client-side on a 1200×630 canvas, sized for X and Farcaster.

## Run locally

```bash
python3 -m http.server 8080
# open http://localhost:8080/?address=0x...
```

No build step, no dependencies.

## Deploy

Static files, so GitHub Pages works as-is:

1. Push to `main`.
2. Settings → Pages → Deploy from branch → `main` / root.

## Limits

- ETH earned is capped at the 20 most recent won claims per wallet.
- ENS resolution depends on the public ensideas API.
- poidh's `/data` endpoints are convenience data; onchain state is authoritative.
- Wallets with no 2026 activity still get a card with zeros.

## License

MIT
