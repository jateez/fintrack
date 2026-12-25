# Fintrack

A personal spending tracker for iPhone and Android. It reads bank emails automatically, works
offline, and installs from the browser without an app store.

- **App:** React and Vite, saved on the phone in IndexedDB and synced when online
- **Server:** one Cloudflare Worker that serves the app and receives bank messages at `/api/ingest`
- **Database and login:** Supabase
- **Email capture:** a Google Apps Script inside your own Gmail

Bun installs packages and runs scripts and tests. Vite and `cf` need Node 24, because Cloudflare's
config loader does not support Bun.

## Put it on your phone

### 1. Database

1. Create a project at [supabase.com](https://supabase.com), in the Singapore region.
2. Upload the tables:

   ```sh
   bunx supabase login
   bunx supabase link --project-ref <project ref>
   bunx supabase db push --remote
   ```

3. In **Authentication > Users**, add yourself with an email and a strong password.
4. In **Authentication > Sign In / Providers**, turn off new sign-ups.
5. Copy the project URL and the *publishable* key into `PRODUCTION` in `shared/supabase-config.ts`.
   Never put the secret key there.

### 2. App

```sh
bunx cf auth login
bun run deploy
```

Open the address it prints on your phone and install it:

- **iPhone:** in Safari, choose **Share > Add to Home Screen**
- **Android:** in Chrome, choose **menu > Install app** or **Add to Home screen**

Sign in from the new icon once while online. After that it opens without a connection. The same
account works on several phones.

### 3. Gmail

1. In the app, open **Settings**, connect **Gmail** and copy the token.
2. Create a project at [script.google.com](https://script.google.com) and paste in `gmail/Code.gs`.
3. In **Project Settings > Script properties**, add `FINTRACK_URL` (the app's address, without a
   slash at the end) and `FINTRACK_TOKEN`.
4. Run `setUp` and allow access. It imports the last 31 days, then checks every 5 minutes.

Google shows a warning because the script is unpublished, and asks for full Gmail access because
Apps Script has no narrower option for this. The script only reads mail from the banks listed at the
top of the file.

### 4. GoPay and Shopee notifications

These arrive under **Review** with the amount filled in. You can add BCA, BRI and Jago notifications
the same way, with `BCA`, `BRI` or `Jago` as the sender. When a payment sends both an email and a
notification, they are paired and counted once: same bank, same amount, within 10 minutes.

**iPhone (iOS 27):**

1. In the app, open **Settings**, connect **iPhone** and copy the token.
2. In **Shortcuts > Automation**, add a notification trigger for the app and run it immediately.
3. Add **Get Contents of URL** with the address `<app address>/api/ingest`, method `POST`, the header
   `Authorization: Bearer <token>`, and this JSON body:

   | Key | Value |
   |---|---|
   | `channel` | `notification` |
   | `sender` | `GoPay` or `ShopeePay` |
   | `body` | the notification's message |

**Android:** use an automation app that can react to a notification and send a web request, such as
MacroDroid or Tasker.

1. In the app, open **Settings**, connect **Android** and copy the token.
2. Add a trigger for notifications received from the payment app.
3. Add a web request: method `POST`, header `Authorization: Bearer <token>`, content type
   `text/plain`, and the notification's text as the body. Use this address, with `ShopeePay` as the
   sender for Shopee:

   ```
   <app address>/api/ingest?channel=notification&sender=GoPay
   ```

## What it understands

| Message | Result |
|---|---|
| BRI QRIS payment | Saved as spending |
| BCA pocket top-up | Saved as a transfer, not spending |
| BRI BRIVA and other BRI types | Review: spending or transfer? |
| Other BCA transaction types | Review |
| Bank Jago and notifications | Review, with the amount filled in |
| One-time codes, failed payments, no amount | Ignored and not stored |

To support another format, add a parser in `worker/parsers` with a test. Use made-up names and
numbers in tests.

## Development

```sh
bun install
bunx supabase start      # needs Docker; add a user at http://localhost:54323
bun run dev
bun run test
bun run test:database    # needs supabase start
bun run lint
```

## Branches and releases

`main` is always releasable. Work happens on short-lived branches and reaches `main` through a
squash-merged pull request, so each change is one commit.

| Action | What runs |
|---|---|
| Push to `feature/*`, `fix/*` or any other branch | Nothing |
| Open or update a **draft** pull request | Nothing |
| Pull request ready for review | Lint, tests and build, if the app changed |
| The same, touching `supabase/`, `worker/` or `tests/` | Also the database tests |
| Merge to `main` | Nothing |
| Push a version tag such as `v0.2.0` | Deploys the database changes and the app |

```sh
git switch -c feature/weekly-budget
git push -u origin HEAD
gh pr create --draft          # stays quiet while you work
gh pr ready                   # runs the checks
gh pr merge --squash
```

To release, raise `version` in `package.json` through a pull request, then tag that commit on `main`:

```sh
git switch main && git pull
git tag v0.2.0 && git push origin v0.2.0
```

Commit messages and pull request titles use `type (domain/sub-domain): description`, for example
`feat (expense/review): confirm several payments at once`.

### Turning on automatic deploys

Deploys are skipped until these exist under **Settings > Secrets and variables > Actions**:

| Kind | Name |
|---|---|
| Secret | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |
| Secret | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` |
| Variable | `SUPABASE_PROJECT_REF` |
| Variable | `DEPLOY_ENABLED` set to `true`, last |
