# Deploying BillBuddy on the free Firebase plan (Spark)

Nothing here needs a credit card. Firebase Hosting, Authentication and Firestore are free on the Spark plan.
Cloud Functions are not (they need Blaze), so the server-side work is done differently:

| What | How it works on the free plan |
|---|---|
| Subscription payments | The app records every charge that came due when you open it (catches up missed days, never twice). The scheduled job below does the same for everybody. |
| BNR exchange rates | A scheduled job fetches them (browsers cannot call BNR) and stores them in Firestore. The app reads them there. |
| Welcome and reminder emails | The same scheduled job. It runs on **GitHub Actions**, which is free. |

## 1. Firebase console (console.firebase.google.com)
1. **Authentication → Sign-in method:** enable **Email/Password** and **Google**.
2. **Firestore Database:** create the database (production mode). Any location is fine.
3. **Project settings → General → Your apps:** add a **Web app** (`</>`) and copy its config.

## 2. Connect this folder to the project
```bash
export JAVA_HOME=/usr/lib/jvm/java-25-openjdk PATH=$JAVA_HOME/bin:$PATH   # only needed for the emulators
npx firebase login
npx firebase use --add          # choose your project, alias: default
cp .env.example .env            # fill in the NUXT_PUBLIC_FIREBASE_* values from step 1.3
```
`npm run dev` keeps using the local emulators (`demo-finance`), never your real project.

## 3. Deploy the website, rules and indexes
```bash
npm run deploy
```
This builds the site and publishes it to Hosting (`https://YOUR-PROJECT.web.app`), plus the security rules and the
Firestore indexes. **Do not run a plain `firebase deploy`**: it would also try to deploy Cloud Functions and fail on the free plan.

Register on the live site and use it: expenses, bills, income, budget, bank import and subscriptions already work.
What still needs step 4 is the exchange rates for foreign currencies, the daily payments for people who do not open the
app, and the emails.

## 4. Turn on the scheduled job (rates, payments, emails)
1. **Service account:** Firebase console → Project settings → **Service accounts** → *Generate new private key*.
   Keep the downloaded file private, never commit it.
2. **GitHub repository → Settings → Secrets and variables → Actions:**
   - Secret `FIREBASE_SERVICE_ACCOUNT`: paste the whole JSON file.
   - Variable `GMAIL_USER` (optional): `contact.billbuddy1@gmail.com`.
   - Secret `GMAIL_APP_PASSWORD` (optional): a Google app password for that account (https://myaccount.google.com/apppasswords, needs 2-Step Verification). When both Gmail settings are set, emails are sent through Gmail.
   - Secret `RESEND_API_KEY` (optional, only used when the Gmail settings are empty): from resend.com. Without it, emails are only saved in the app (Settings → "Emails we sent you").
   - Variable `APP_URL` (optional): `https://YOUR-PROJECT.web.app`, used in the email links.
   - Variable `MAIL_FROM` (optional): the sender. Resend's `onboarding@resend.dev` only delivers to your own address until you verify a domain.
3. **Push the workflow to GitHub.** `.github/workflows/daily-jobs.yml` and the `Project/jobs/` folder must be committed and pushed
   to the default branch, otherwise GitHub has nothing to run:
   `git add .github Project/jobs Project/scripts Project/DEPLOY.md && git commit -m "scheduled jobs" && git push`
4. **Actions tab → Daily jobs → Run workflow** once, to fill the BNR rates right away. After that it runs every hour.
5. Check the run log: every step shows ✔ or ✘.

**Fastest first run, from your own computer** (loads only the BNR rates: no payments, no emails):
```bash
FIREBASE_SERVICE_ACCOUNT_FILE=/path/to/key.json npm run rates:sync
```
Run the whole job (rates, payments, emails) from your computer instead:
```bash
FIREBASE_SERVICE_ACCOUNT_FILE=/path/to/key.json npm run jobs:run
```

## Good to know
- GitHub only starts scheduled workflows on the default branch, may delay them by a few minutes, and pauses them in
  a public repository after 60 days without activity (re-enable in the Actions tab).
- Private repositories get 2,000 free Actions minutes a month. One run takes about a minute, so hourly is within the limit.
  Change the cron line in `.github/workflows/daily-jobs.yml` to run less often if you want.
- Spark limits are far above this app's use: 50,000 reads and 20,000 writes a day, 10 GB of hosting.
- Foreign-currency items show an error until the first rates job has run. RON works without it.
- Moving to the Blaze plan later: the Cloud Functions in `functions/` are ready (`firebase deploy` with functions).

## Working on the UI against the real project (`npm run dev:real`)
For a teammate who builds screens in her own copy of the app and wants real Firebase data instead of the local emulators.

```bash
git pull && npm install
cp .env.example .env        # fill in the NUXT_PUBLIC_FIREBASE_* values (ask your teammate, they are not secrets)
npm run dev:real            # http://localhost:3000
```
- Your own UI code, with hot reload, connected to the real Auth and Firestore. No Java, no emulators. Works on Windows, macOS, Linux.
- An amber bar at the top reminds you that you are on **real data**: what you change is saved in the real database.
- `npm run dev` is still the local, empty, safe version with the emulators.

**What data will you see?** The security rules are owner-only: every account sees only its own data. So you see the data
of the account you log in with, never the whole database. To get data to work with:
1. **Register your own account** on the real project and use **Import → Download a sample statement → Import file**.
   This creates six months of categorized expenses and income for your account in seconds. You can also connect the
   demo bank, add subscriptions and bills, and set an expected income on the Budget page.
2. Or **log in with a shared test account** that already has data (create one and share the password in your team chat,
   never in the repository).

Things that depend on the scheduled job (see step 4 above): foreign-currency rates and emails. Without a run of the
"Daily jobs" workflow, EUR or USD items show a "no BNR rate" error.

Please do not log in with someone else's personal account. If you want a safe place to experiment, create a second Firebase
project and use its settings in your own `.env`.

## Troubleshooting: "the BNR rate is not available"
The app shows this for subscriptions and bills in EUR, USD and other currencies, and it now prints the reason next to it.

| Message | Cause | Fix |
|---|---|---|
| "No BNR rate stored for EUR. Run the rates job" | Nobody has stored the BNR rates in Firestore yet | `npm run rates:sync` (service account needed), or run the "Daily jobs" workflow once |
| "The stored BNR rates are out of date (latest …)" | The job stopped running | Open the Actions tab: the workflow may be disabled or failing |
| "The database refused to read the exchange rates" | The security rules are not deployed | `npm run deploy` |

Reload the page after the rates are stored.
