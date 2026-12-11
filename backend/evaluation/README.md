# Final evaluation data

Scripts that prepare every row of the Seed List in the final-evaluation student pack, for an evaluation date **D**. Every row is created with synthetic data, the official reference IDs and EGP amounts.

| Command (run in `backend/`) | What it does |
|---|---|
| `npm run eval:seed -- --date YYYY-MM-DD` | Empties the evaluation database (reference data is kept), loads the official reference data and creates every seeded row relative to D. Writes the account list, a manifest and a reset snapshot to `evaluation/output/` (git-ignored). |
| `npm run eval:reapply` | Re-creates the rows that expire: the U4 lock (15 min), the S1 inactive U2 session (30 min), the HOLD-F5 hold (10 min), and today's FX rates. Run it right before the slot. |
| `npm run eval:reset` | Restores the evaluation database to the state right after the seed (same documents and IDs). Run `eval:reapply` again afterwards. |

All three scripts take `--db <name>`, which defaults to `travel_platform_eval`. They refuse the development database `travel_platform` unless you add `--force`. They compile into `dist-eval/`, so they never touch the `dist/` folder the dev server runs from.

## One-time setup

1. **Database access.** The Atlas database user needs `readWrite` on the evaluation database. In Atlas, open Database Access, edit the user, and add the specific privilege `readWrite` on `travel_platform_eval`.
2. **Root `.env`:**
   - `EVAL_PASSWORD`: the password of every seeded account. It needs 8+ characters, with at least one letter and one digit.
   - `STRIPE_SECRET_KEY`: a test key (`sk_test_...`).
   - `FXRATES_API_KEY`
3. **Reference data.** The Seed List needs the Cairo–Luxor route (CAI, LXR) and the city `luxor`, so the official dataset in `backend/reference-data/` must contain them. If they are missing, the seed stops before writing anything and says so.

## How the data is made

- **Business rules apply.** Accounts, providers, flights, rooms, holds, payments, cancellations, reviews, itineraries, posts, likes, comments, reports and admin actions all go through the backend's own services.
- **Confirmed bookings** (FB1, FB3, FB4, FB5, HB2, HB4, HB5) go through the real flow:
  1. A hold is created.
  2. A Stripe test PaymentIntent is created and paid with the 4242 test card.
  3. The booking is confirmed by the same function the webhook calls.

  If `stripe listen` is running at the same time, the webhook confirms the booking first and the seed's call does nothing.
- **FB2 and HB6** were paid, then cancelled with a real Stripe refund. These are the refunds shown in the dashboard.
- **FB7 and HB3** are holds whose PaymentIntent was started but never paid. They expired, the seat or room was released and the intent was cancelled.
- **Past rows** can't be booked through the app because their dates are already over: FB6 on the departed flight F6, the completed stay HB1, and the 12 reviewed stays of RV1. They are written directly, each with its own real Stripe test payment. These intents carry `metadata.seedBookingId`, not `bookingId`, so the webhook ignores them.
- **D's range.** D must be between today and 7 days from today. Past rows are dated relative to the day the seed runs, so they really are in the past, and future rows are dated relative to D.

## On the evaluation day

1. Point the backend at the evaluation data: set `MONGODB_DB_NAME=travel_platform_eval` in the root `.env`, then restart the backend. The startup log names the database.
2. Seed, ideally on the day before or the morning of D: `npm run eval:seed -- --date <D>`.
3. Open `evaluation/output/accounts.md` (all emails and the password) and `evaluation/output/manifest.md`. The manifest has every Seed ID with its data: booking references, Stripe IDs, F7's local and UTC times, the EMPTY route, and the live-creation values.
4. Start `stripe listen --forward-to localhost:3000/api/payments/webhook`. Its `whsec_` secret must match `STRIPE_WEBHOOK_SECRET`.
5. Log in one browser profile per role: traveller U1, admin A1, airline moderator M1 and hotel moderator M3. Then open Swagger (`/api/docs`), the Stripe test dashboard and a database viewer.
6. **Right before the slot:** run `npm run eval:reapply`.
   - **U4** is locked for 15 minutes.
   - **HOLD-F5** is a 10-minute hold by U7. Re-run the script just before FLT-S08 if it has expired.
   - **S1** is a separate U2 session that has been idle for 31 minutes. Its cookies and a curl command are in `evaluation/output/s1-session.md`. To show it in a browser, open a private window on `http://localhost:3001`, paste the two `document.cookie` lines into the console and reload. The U2 browser you are already logged into stays active. To expire every U2 session instead, add `-- --expire-u2-browser`.
7. **Bonus.** These bonus rows are claimed. Show them after the mandatory rows:
   - **ACC-02 / ACC-07 / GEN-01-B (email).** In development, mail goes to an Ethereal test inbox. Each email is logged in the backend console as `[mail] Sent "<subject>" to <address> - preview: <url>`, and the preview URL shows the message.
     - A new account must confirm its email before it can book. This includes the live registration. Open the "Confirm your email address" preview link from the console.
     - "Forgot your password?" on the sign-in page sends a reset link. The link expires after 30 minutes, works once, and is replaced by a newer request. The answer never says whether the email exists.
     - Every in-app notification and every moderator invitation is also emailed.
   - **FLT-27 (change flight).** Open a confirmed flight booking and choose **Change flight**. CAI to DXB Business on PPR301 (9,000) and OSL1101 (8,000) shows both cases:
     - Moving to the cheaper flight refunds the difference through Stripe.
     - Moving back holds the seats for 10 minutes and takes the difference by card. This needs `stripe listen` (step 4).
   - **FLT-28 (seat selection).** The **Seats** card on a confirmed flight booking lets each passenger choose a seat; infants have none. Taken seats are disabled, and the e-ticket and the moderator passenger CSV show the seats.
   - **HTL-26 (review replies).** Hotel moderator M3 opens **Reviews** and replies to a review. The reply appears on the hotel page and the reviewer is notified.
   - **ITN-27 (bookings in itineraries).** The **Your bookings** card on an itinerary links confirmed hotel and flight bookings to days, and their prices count in the budget.
   - **ITN-28 (PDF).** **Export PDF** on an owned itinerary, or **Download PDF** on a public one.
   - **BLG-13 (itinerary on a post).** In My stories, open a post and attach one of your public itineraries. It shows as a card on the post.
   - **BON-01 (admin analytics).** The admin dashboard shows bookings and revenue per provider over a selected period.
   - **BON-02 (favourites).** The heart on a hotel or public itinerary saves it to **Saved**.

## Notes for specific rows

- **FB3 / HB4 fallbacks.** Cancelling on D refunds 500 and 450, from the 3-day tier. Both are 5 days ahead, and the refund uses whole days remaining.
- **FXF (FX failure).**
  1. In the root `.env`, set `FXRATES_API_BASE_URL=https://fx-unavailable.invalid/latest?base={base}&api_key={key}` and restart the backend.
  2. Run `npm run eval:reapply -- --fx-stale`, so the next budget request calls the broken API. The backend then falls back to the cached rates and shows their rate date, or answers 503 if nothing is cached.
  3. Remove the line and restart the backend afterwards.
- **IMG.** The upload test files are in `evaluation/test-files/`: `valid.jpg`, `valid.png`, `doc.pdf`, `big.jpg` (6 MB, created by the seed), `image-1..6.jpg`, `airline-logo.png` (for AL3) and `hotel-photo.jpg` (for H3). Every image is synthetic.
- **After the evaluation.** `npm run eval:reset` restores the database. Stripe test payments and refunds made during the evaluation stay in the Stripe dashboard.
