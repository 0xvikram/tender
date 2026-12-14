# Tender

**Take any token. Get paid exactly.**

Tender turns an Android phone into a till. The shop types a price in its own money (euros, dollars, rupees, naira, pesos…). The customer pays with any Solana token in their wallet. The shop receives the exact amount in USDC. Before anyone signs, Tender checks the token against CoinGecko's market price and liquidity and gives a plain verdict: clear, caution or blocked.

- Site: https://tender-api-ten.vercel.app
- API: https://tender-api-ten.vercel.app/api/health
- Built for the CoinGecko × Superteam **Long Tail** hackathon, Seeker Mobile Apps track. Prices by CoinGecko.

## How it works

1. **Ring it up.** The shop enters an amount and a currency. The API converts it at CoinGecko's live rate into an exact USDC amount and shows a QR code. The code is a standard Solana Pay transaction request, and also a `tender://pay?...` link.
2. **Check, then pay.** The customer scans it. Tender reads the tokens in their wallet and quotes the bill in each one. A check card shows the verdict and the reasons:
   - **Clear:** the swap price is within 2% of CoinGecko's market price, the deepest pool holds more than $50k, and there are no red flags.
   - **Caution** (the customer must acknowledge it): 2–6% over market, a thin pool, high price impact, mint or freeze authority still live, concentrated holders, or a low CoinGecko trust score.
   - **Blocked:** more than 6% over market, no route, or under $10k in the deepest pool.
3. **Exact change.** On mainnet the API builds one transaction: a Jupiter **ExactOut** swap whose output lands in the shop's USDC account, with a `tender:<ref>` memo. The shop's amount is fixed, and the customer's side can move by at most 0.5% (50 bps). The customer signs it through **Mobile Wallet Adapter**. The shop's phone watches for the memo and prints the receipt.

Tender never holds funds and never sees a private key. The CoinGecko key lives only in the server's environment, never in the APK.

## Try it (judges)

1. Install the APK: [tender-1.0.0.apk](https://github.com/0xvikram/tender/releases/download/v1.0.0/tender-1.0.0.apk) (54 MB, arm64; [release notes](https://github.com/0xvikram/tender/releases/tag/v1.0.0)).
2. You need a Mobile Wallet Adapter wallet on the same phone: Phantom, Solflare, Seed Vault on Seeker, or Solana Mobile's test wallet ([fakewallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases)).
3. The app starts on **devnet** (toggle at the top). Fund the wallet from https://faucet.solana.com.
4. **Shop side:** type an amount, pick a currency and tap **Charge**. A QR bill appears.
5. **Customer side:** on a second phone, tap **Pay** and scan the QR. With one phone, open the bill's `tender://pay?...` link. Pick a token, read the check card and pay.

Devnet has no swap markets, so on devnet the shop takes SOL (worth the bill at CoinGecko's price) or devnet USDC directly. The Jupiter swap path runs on mainnet.

## Proof

- A real devnet payment through the live API, signed in Solana Mobile's test wallet on Android: a €2.00 bill paid with 0.035537 SOL, memo `tender:3611fc691dec`, [transaction](https://explorer.solana.com/tx/24bej8NLJxy164YeSRHgvUtY7En8Q8kZeKhhwVhSJ6wViTLytZsabtBa3uqZwoPe4fn5QMfonXvK7qRN84yXYLiL?cluster=devnet) (finalized).
- The same flow from the signed release APK (14 Dec 2026): a €1.50 bill paid with 0.028389 SOL, [transaction](https://explorer.solana.com/tx/5weA71W3UQgmnUx6K64SjYMUJ4fgoRug2sqsR1z9N6p5sZMLZDE2XLZHgvcr6aixSzWJfCjgVutifATPZyEsKNqb?cluster=devnet) (finalized).
- An earlier one: a ₹100 bill paid with 0.017448 SOL, [transaction](https://explorer.solana.com/tx/Cty38qtbF797M8YEFMPRxiMp34enEBw2Ady9ARgG2mhKJBZ46WdVWxoRpfjGmuViTkoE34JRkHP9B9NSKTbZVaw?cluster=devnet).
- A live mainnet check (7 Dec 2026): a €5 bill is 5.44 USDC, payable with 2,818,140 BONK via Whirlpool → PancakeSwap. Verdict clear: 0.1% from CoinGecko's price, $189k in the deepest pool.

## Architecture

```
Android app (Expo, React Native)          API (Hono on Vercel)                 Data
├─ Shop: keypad, fiat, QR bill  ───────►  /api/invoice  fiat → exact USDC ──► CoinGecko prices
│        polls /api/status               /api/status   finds the memo tx ──► Solana RPC
├─ Customer: scan, wallet tokens ──────►  /api/wallet   balances + prices ──► Solana RPC, CoinGecko
│        check card per token            /api/quote    route + check     ──► Jupiter, CoinGecko, GeckoTerminal
└─ Pay: Mobile Wallet Adapter signs ◄───  /api/pay      builds the tx      ──► Jupiter swap instructions
                                         (Solana Pay transaction request)
```

- App: `src/app` (screens: `index` counter, `invoice`, `scan`, `pay`), `src/features/tender` (API client, check card, the coin-drop animation, theme). Built on the `npx solana-mobile create` Expo template with `@solana/kit` and `@wallet-ui/react-native-kit`.
- API: `server/src` (`app.ts` routes, `check.ts` the verdict rules, `market.ts` CoinGecko, GeckoTerminal and Jupiter, `pay.ts` the transaction builder). Tests: `server/test`.
- Site: `server/public` (plain HTML, served by the same Vercel project).

## Run it yourself

```bash
# API
cd server && npm install && cp .env.example .env   # COINGECKO_API_KEY is optional (free tier works)
npm test && npm run dev                            # http://localhost:8787

# App (Android SDK + emulator or a device)
npm install
EXPO_PUBLIC_API_URL=http://localhost:8787 npm run android
```

Release APK: `bash scripts/release-apk.sh` (needs a keystore; see the script).

## Limits

- Hackathon build. Mainnet swaps have been run in simulation against live markets. Treat it as unaudited.
- Wallet support is whatever speaks Mobile Wallet Adapter. Tested with Solana Mobile's test wallet.
- The shop needs a USDC account. On mainnet the transaction creates it if it is missing, and the customer pays that rent.

## License

Apache 2.0 (see LICENSE).
