# BTC Smart Money Machine Paid Version

This package uses the final customer landing page and the final BTC scanner build, wrapped with paid-product access control.

## What is included

- `index.html` — public landing page
- `trial.html` — £1 7 Day Trial checkout page
- `login.html` — customer login / account creation page
- `partners.html` — partner enquiry page
- `scanner.html` — protected BTC scanner page
- `app.js` / `styles.css` — customer scanner dashboard
- `netlify/functions/start-preview.js` — one-preview gate
- `netlify/functions/scanner-data.js` — protected scanner data proxy
- `netlify/functions/create-checkout-session.js` — Stripe checkout
- `netlify/functions/stripe-webhook.js` — Stripe subscription status updates
- `netlify/functions/scan-btc-smart-money.js` — scheduled BTC scanner
- `supabase/paid_schema.sql` — one SQL file to create all required tables

## Flow

Landing page → email-gated 90-second preview → locked scanner → £1 7 Day Trial → Stripe → login → protected scanner → £49/month subscription access.

## Supabase setup

1. Open the new paid Supabase project.
2. Go to SQL Editor.
3. Run `supabase/paid_schema.sql`.
4. Go to Authentication settings.
5. For easiest launch, either switch off email confirmation or be ready for users to confirm their email before login.

## Stripe setup

Create two prices in Stripe:

1. One-time price: `£1` — name it `BTC Smart Money Machine 7 Day Trial Fee`.
2. Recurring price: `£49/month` — name it `BTC Smart Money Machine Monthly`.

You will use the two Stripe price IDs in Netlify:

- `STRIPE_PRICE_ID_TRIAL_FEE` = the one-time £1 price ID
- `STRIPE_PRICE_ID_MONTHLY` = the recurring £49/month price ID

Create a Stripe webhook endpoint after deploying to Netlify:

`https://YOUR-DOMAIN/.netlify/functions/stripe-webhook`

Send these events:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`

Then copy the webhook signing secret into Netlify as `STRIPE_WEBHOOK_SECRET`.

## Netlify environment variables

Add these to the new paid Netlify project:

- `SITE_URL` = `https://btcsmartmoneymachine.com`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `TWELVE_DATA_API_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_ID_TRIAL_FEE`
- `STRIPE_PRICE_ID_MONTHLY`

Optional:

- `BTC_SYMBOL` = `BTC/USD`
- `BTC_ETH_CONFLUENCE_SYMBOL` = `ETH/USD`
- `BTC_CLOSED_CANDLE_MODE` = `true`

Do not expose the service role key publicly. It only belongs in Netlify environment variables.

## Important protection note

The scanner no longer reads Supabase directly from the browser. It now requests data through a Netlify function that checks either:

- a valid 90-second preview token, or
- a logged-in Supabase user whose Stripe subscription is active/trialing.

That is what stops people repeatedly opening the public scanner page for free.

## Quick test order

1. Deploy the ZIP to the new Netlify project.
2. Add Supabase variables.
3. Run the Supabase SQL.
4. Add Twelve Data key.
5. Trigger the scheduled function or wait one minute.
6. Open `/health` via `/.netlify/functions/health` to check env variables.
7. Test `View Live Scanner` from the landing page.
8. Add Stripe variables.
9. Test checkout in Stripe test mode first.
10. Add webhook.
11. Only then connect the live domain.
