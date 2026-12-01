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

Arabic only and not indexed. Every account must use a password and a 6-digit code from an authenticator app (2FA).

- **Add an account.** Open a terminal in the app container on Dokploy and run `node scripts/admin-user.mjs add you@example.com`. Locally, run `npm run admin:user -- add you@example.com`. It asks for a password of 12+ characters. 2FA is set up with a QR code on the first sign-in.
- **Lost phone or forgotten password.** Use `reset-2fa` or `password` with the same email. Either one signs the account out everywhere. `disable` blocks the account.
- **Reports** (`calc_reports`) can be filtered by status and tool. Each report shows the inputs, the result and the rule versions the visitor saw. Its status and an internal note are kept in the table.
- **Rules.** The JSON files in `src/data/rules` are the defaults.
  - An edit in the dashboard is stored in `rule_overrides` and used by the tools within a second, with no deploy.
  - `data` must keep the file's shape: same keys and types, and arrays can grow. `src/data/rules/validate.ts` checks this.
  - Every change goes to `rule_history`. Any version can be restored, and "reset" goes back to the file.
  - When a file's shape changes in code, older dashboard versions that no longer fit are refused on restore.

## SEO

- One URL per language (`/ar/...`, `/en/...`); `/` redirects by `Accept-Language`, nothing else does.
- Self-referencing canonical per page; hreflang (with `x-default` → English) lives in `/sitemap.xml`.
- `/robots.txt`, `/llms.txt` and JSON-LD are generated from the tool registry.
- Tools that are not live yet are `noindex, follow` and left out of the sitemap.
