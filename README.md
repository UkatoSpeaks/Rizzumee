# Rizzume

Finds startups that just raised, helps you pick the right person, reveals their email when you ask, and drafts a short cold email. You send it yourself from Gmail. Rizzume never sends email and never reads your mailbox. It only uses free tiers.

## First time

1. Install Docker, Node and pnpm, then run `pnpm install`.
2. Copy `.env.example` to `.env` and fill in the keys you have. Any key can be left empty; Settings shows it as "not connected".
3. Start the database and set it up:

   ```sh
   docker compose up -d
   pnpm db:migrate
   ```

4. Start the app with `pnpm dev` and open http://127.0.0.1:5173.
5. In **Settings**: save your email template, a one-line skills summary, and upload your resume PDF.

## Every day

1. **Start:** `docker compose up -d`, then `pnpm dev`.
2. **Pick startups:** the funding feeds are checked when you open the app (if the last check was over 6 hours ago), or press **Find new startups**. The best 8 a day are researched. Press **Keep** or **Skip** (keys K and S).
3. **Choose a person:** open a kept startup. Founders come first. Press **Reveal email** on one person. If nothing is found, use **Add email myself**, **Find on LinkedIn**, or **Write LinkedIn message**. If the article did not link a clear website, add it with **Add website**.
4. **Check emails:** press **Write email**, read and fix the draft, then **Open in Gmail**. Attach your resume with **Download resume** (Gmail links cannot attach files), press Send in Gmail, then answer **Yes, sent**.
5. **Track replies:** move each card to Replied, Interview, Closed or Bounced as things happen. After 5 days, **Any reply?** offers one follow-up.
6. **Stats:** sent, replies, reply rate, interviews, bounces and credits left. Under 20 sent, it says it is too early to judge.

## What it costs

Nothing, on purpose. These limits are fixed in code (`src/lib/server/budget.ts`):

- **Apify:** stops at $4.50 a billing month. Each lookup is capped at $0.02, one at a time. If Apify's usage cannot be read, nothing runs.
- **Skrapp:** stops at 50 credits a month.
- **Gemini and Groq:** stay under their free daily limits.
- The same person is never paid for twice. Settings and Stats show what is used, with a warning at 80%.

## Limits

- 10 emails a day by default (change it in Settings).
- Writing to a second person at the same company asks you first.

## Start at login (optional)

`pnpm app:start-on-login` builds the app and runs it at http://127.0.0.1:4321 every time you log in, restarting it if it crashes. Logs go to `logs/app.log`. After code changes run `pnpm app:update`. `pnpm app:stop-on-login` removes it. `pnpm dev` (port 5173) still works alongside it.

## Commands

```sh
docker compose up -d      # start Postgres
pnpm dev                  # start the app
pnpm check                # type check
pnpm lint                 # lint and format check
pnpm test                 # unit tests
pnpm test:e2e             # browser tests (own database, no real keys)
pnpm db:generate          # create a migration
pnpm db:migrate           # apply migrations
pnpm db:seed              # add sample data (--remove to take it out)
```
