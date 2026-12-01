# أدواتي — Adwaty

Free online tools for PDFs, images, video, Arabic text and more. Most tools run entirely in the browser, so files never leave the user's device.

أدوات مجانية لملفات PDF والصور والفيديو والنصوص العربية. أغلب الأدوات تعمل داخل المتصفح، فالملفات لا تغادر جهاز المستخدم.

## Stack

- **Next.js 16** (App Router, Cache Components) + **TypeScript**
- **Tailwind CSS 4**
- **PostgreSQL** (migrations with dbmate, queries with Drizzle) and **Redis**
- Deployed with **Dokploy** on a VPS behind **Cloudflare**

The full architecture is documented in the project's architecture doc.

## Getting started

Requires Node.js 22 (see `.nvmrc`).

```bash
npm install
cp .env.example .env.local
docker compose up -d     # PostgreSQL + Redis
npm run db:migrate
npm run dev
```

Open http://localhost:3000.

**macOS shortcut:** double-click `scripts/dev-mac.command` (or `bash scripts/dev-mac.command`). It picks free ports when other projects use 3000, 5432 or 6379, starts Docker services, installs, migrates, offers to create an admin account and runs `next dev`. What it did is in `.dev-run.log`.

## Scripts

| Script                  | What it does                      |
| ----------------------- | --------------------------------- |
| `npm run dev`           | Start the dev server              |
| `npm run build`         | Production build                  |
| `npm run start`         | Serve the production build        |
| `npm run lint`          | ESLint                            |
| `npm run typecheck`     | TypeScript, no emit               |
| `npm run format`        | Prettier                          |
| `npm run db:new <name>` | New migration in `db/migrations`  |
| `npm run db:migrate`    | Apply pending migrations          |
| `npm run db:rollback`   | Roll back the last migration      |
| `npm run db:status`     | List applied / pending migrations |

## Database migrations

Each file in `db/migrations` has a `-- migrate:up` and a `-- migrate:down` section, so any
migration can be rolled back. CI applies every migration, rolls all of them back and applies
them again. `db/schema.sql` is the current schema, dumped by dbmate. After changing the
schema, update `src/lib/db/schema.ts` (the Drizzle mirror used for queries).

## Deploying (Dokploy)

1. Create an application from this repo with the **Dockerfile** build type.
2. Build argument: `NEXT_PUBLIC_SITE_URL=https://your-domain` (inlined at build time).
3. Environment: `DATABASE_URL`, `REDIS_URL` (and `DATABASE_POOL_MAX` if needed).
4. Port `3000`. Health check: `GET /api/health`.
5. Pending migrations run on container start; set `SKIP_MIGRATIONS=1` to run them separately.
6. Cloudflare: proxy the domain, SSL mode **Full (strict)**.

## Admin dashboard (`/admin`)

The dashboard is Arabic only and is not indexed. Every account signs in with a password and a 6-digit authenticator code (2FA is required).

**Sections.** A sidebar on desktop and a drawer on phones lead to:

| Section       | What's there                                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Overview      | Headline numbers, a 30-day chart, top tools, open reports, rules due for review                                                          |
| Analytics     | 7/30/90 days: visitors, views, uses, per tool, countries, referrers, devices, languages                                                  |
| Tools         | Every tool with its stats and open reports. Each tool page has a **pause** switch: visitors see a maintenance notice until it is resumed |
| Rules         | See below                                                                                                                                |
| Reports       | —                                                                                                                                        |
| Users         | Placeholder: the site has no visitor accounts yet                                                                                        |
| Admin team    | Add members with a one-time password; change roles; disable; reset 2FA; sign out everywhere                                              |
| Server status | Postgres, Redis, the Go worker, background removal and Gotenberg, checked live                                                           |
| Activity log  | Every dashboard action, with who did it, when and from which IP                                                                          |
| My account    | Name, password, signed-in devices                                                                                                        |

**Roles.**

- **Owner:** everything.
- **Editor:** rules, tools, reports, analytics and server status.
- **Support:** reports and analytics.

**Accounts.** On the server run `node scripts/admin-user.mjs add you@example.com`; locally, run `npm run admin:user -- add you@example.com`. Accounts made this way are owners. Owners invite everyone else from the Admin team page. The script also takes `password`, `reset-2fa` and `disable`.

**Analytics.** The site uses no cookies and stores nothing personal.

- `src/components/analytics.tsx` sends a `view` on each page and a `use` on the first interaction with a tool.
- `/api/e` saves country (Cloudflare header), device, referrer host and a visitor id. The visitor id is a hash with a salt that changes every day, so a person is counted once a day and can't be followed across days.
- Bots are skipped, and so are browsers that send Do Not Track or Global Privacy Control.
- Rows are kept for 400 days.

**Rules.**

- The JSON files in `src/data/rules` are the defaults.
- An edit in the dashboard is stored in `rule_overrides` and used by the tools within a second, with no deploy.
- `data` must keep the file's shape (`src/data/rules/validate.ts`).
- Every change goes to `rule_history`. Any version can be restored, and "reset" goes back to the file.

## SEO

- One URL per language (`/ar/...`, `/en/...`); `/` redirects by `Accept-Language`, nothing else does.
- Self-referencing canonical per page; hreflang (with `x-default` → English) lives in `/sitemap.xml`.
- `/robots.txt`, `/llms.txt` and JSON-LD are generated from the tool registry.
- Tools that are not live yet are `noindex, follow` and left out of the sitemap.
