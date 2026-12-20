# End-to-end tests

The suite runs against a disposable installation of JulsKitchen, never against
the dev server or the dev database. The approach is luna's ADR 0006: the
production image in a throwaway Compose stack.

## Running

```sh
bun run test:e2e                                   # whole suite
bun run test:e2e -- tests/e2e/public/home.spec.ts
bun run test:e2e -- --grep "health"
bun run test:e2e -- --ui                           # or --headed, --debug
bun run test:e2e:report                            # open the last HTML report
```

Every argument after `--` goes to `playwright test`.

Needs Docker (with Compose), Bun, an internet connection and Playwright's
Chromium (`bun run test:e2e:install`). No `.env`, no dev database, no dev server.

## What a run does

`scripts/e2e/run.ts`, step by step (each step is logged with an `[e2e]` prefix):

1. Refuses to start while another run in the same checkout is alive (`tests/e2e/.run.lock`): runs share `test-results/` and `playwright-report/`. Run concurrent suites from separate worktrees.
2. Removes anything a crashed run left behind (Compose projects named `julskitchen-e2e-<runner pid>-*` whose runner process is gone). Stacks of runs still in progress are left alone.
3. Picks free ports and generates every secret fresh.
4. Builds the production `Dockerfile` from the working tree as `julskitchen:e2e`.
5. Starts Postgres 18, RustFS and Mailpit (`docker-compose.e2e.yml`), creates the media bucket (anonymous read) and the private backup bucket.
6. Starts the app. Its entrypoint applies the migrations, as in a deployment, and the runner waits for `/api/health`.
7. Seeds the default categories and the starter ingredient catalogue with `db:seed` inside the app container.
8. Creates the author with `auth:create-author` inside the app container, the password piped in as an operator would type it.
9. Runs Playwright with the stack described in `E2E_*` env vars (`stack-env.ts`).
10. Removes the stack and its volumes (`down -v`), also after a failure, Ctrl-C or SIGTERM. The image and build cache stay.

The run exits with Playwright's exit code. Reports, traces, screenshots and
videos stay in `playwright-report/` and `test-results/` after the stack is gone.

## Writing a spec

Import `test` from `fixtures/test.ts`, not from `@playwright/test`. It provides:

| Fixture | What it is |
| --- | --- |
| `page`, `context`, `request` | Playwright's own, signed out |
| `emptyPage` | A signed-out page in its own context and address |
| `authorPage` | Signed in as the author the runner created |
| `memberPage` | Signed in as this worker's own member, registered and confirmed through the real forms. Never sign it out or delete it |
| `bucket` | `{ client, name, backupName }`: an S3 client on the stack's RustFS and both bucket names |
| `db` | Drizzle on the stack's Postgres, for reads and the few writes no screen can make |
| `mailbox` | Mailpit: `latestTo(address)` waits for the newest mail to an address, `extractLink(mail)` returns its first link |
| `stack` | The `E2E_*` values (base URL, CDN URL, Mailpit URL, the author's credentials, the app container, …) |

`fixtures/accounts.ts` has the helpers for specs about accounts: `uniqueEmail`, `register`,
`registerAndVerify(page, mailbox, email)`, `followMailLink` and `signIn`.

- Specs that change data only assert on items they created, found by a prefix unique to the test.
- A spec about the stack before any data exists (the empty home page) goes in `fresh-stack/`:
  that project finishes before every other spec starts (`dependencies` in `playwright.config.ts`).
- A spec that would disturb the others while they run (it adds Bewertungen, which move every
  popularity score, or writes recipes past the editor) goes in `after-all/`: that project starts
  once every other spec is done.
- Every browser and API context sends its own random `x-forwarded-for`, which the stack
  trusts as one proxy hop (`TRUSTED_PROXY_HOPS: 1`), so each gets its own rate-limit bucket.
- The browser runs with locale `de-DE` and time zone `Europe/Berlin`, as the visitors do.

## Things that differ from dev

- Production mode: `Secure` cookies (Chromium accepts them on `http://localhost`),
  the rate limiters, and the Bun server's 10 second idle timeout.
- The app reaches RustFS as `host.docker.internal`, and the test browser maps that
  name to `127.0.0.1` (`--host-resolver-rules` in `playwright.config.ts`), because
  presigned URLs sign the host. Node-side code (`bucket`) uses `127.0.0.1` directly.
- RustFS ignores per-object ACLs. Assert privacy at the app's surfaces, never at the bucket.
- Mail goes to Mailpit over plain SMTP on port 1025 (`SMTP_SECURE=false`); nothing leaves the stack.
  Mailpit accepts only `@julskitchen.test` recipients, so a spec reaches a failing send with
  `undeliverableEmail()` (an `@unzustellbar.test` address).
