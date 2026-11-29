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
npm run dev
```

Open http://localhost:3000.

## Scripts

| Script              | What it does               |
| ------------------- | -------------------------- |
| `npm run dev`       | Start the dev server       |
| `npm run build`     | Production build           |
| `npm run start`     | Serve the production build |
| `npm run lint`      | ESLint                     |
| `npm run typecheck` | TypeScript, no emit        |
