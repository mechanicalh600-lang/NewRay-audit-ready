# استقرار داخلی کارخانه (شبکه LAN)



این سند برای نصب **بدون اینترنت** روی سرور Windows/Linux داخل کارخانه است.



**چک‌لیست گام‌به‌گام:** [`deploy-checklist.md`](deploy-checklist.md)



## معماری



```

[مرورگر] ──LAN──► [Nginx/IIS :80/443]

                      ├── /           → dist/

                      ├── /rest/v1    → API :3000

                      ├── /auth/v1    → API :3000

                      ├── /storage/v1 → API :3000

                      └── /health     → API :3000

                            │

                            ▼

                      PostgreSQL (newray)

```



## پیش‌نیاز



| نرم‌افزار | نسخه |

|-----------|------|

| Node.js | 20 LTS |

| PostgreSQL | 16+ |

| Nginx یا IIS | reverse proxy |



---



## ۱ — آمادگی (PC توسعه)



```powershell

npm ci

npm run preflight

```



---



## ۲ — دیتابیس (روی سرور)



`.env.local` با `POSTGRES_PASSWORD`:



```powershell

npm run db:setup:production

npm run db:setup-app-role

npm run db:audit

```



> جایگزین قدیمی Windows-only: `npm run db:migrate:ps1`



---



## ۳ — env API (`.env.local` روی سرور)



```env

POSTGRES_HOST=127.0.0.1

POSTGRES_PORT=5432

POSTGRES_DB=newray

POSTGRES_USER=newray_app

POSTGRES_PASSWORD=<رمز-newray_app>



LOCAL_API_PORT=3000

LOCAL_API_KEY=<کلید-محلی-قوی>

LOCAL_API_JWT_SECRET=<حداقل-۱۶-کاراکتر>

LOCAL_API_REQUIRE_SESSION=true

MIN_PASSWORD_LENGTH=8

```



`LOCAL_API_KEY` باید **برابر** `VITE_API_KEY` در بیلد فرانت باشد.



---



## ۴ — بیلد فرانت



`.env.production`:



```env

VITE_API_URL=http://192.168.1.50

VITE_API_KEY=<همان-LOCAL_API_KEY>

VITE_INTERNAL_NETWORK=true

VITE_BASE_URL=/

```



```powershell

npm ci

npm run build

```



کپی `dist/` به سرور.



---



## ۵ — Nginx



`scripts/nginx-internal.example.conf` — HTTPS: `scripts/nginx-https-snippet.conf`



---



## ۶ — API (PM2 / NSSM)



```powershell

pm2 start scripts/pm2-ecosystem.example.cjs

pm2 save

```



یا Windows Service: `node scripts/local-api-server.mjs`



---



## ۷ — تست



```powershell

npm run db:smoke

```



از LAN: `http://IP/` → login



---



## بکاپ



```powershell

.\scripts\backup-db.ps1

```



---



## به‌روزرسانی نسخه



1. بکاپ DB

2. `npm run db:migrate` (در صورت migration جدید)

3. `npm run build` + جایگزینی `dist/`

4. ری‌استارت API



---



## امنیت



[`go-live-security.md`](go-live-security.md)



- PostgreSQL فقط localhost

- پورت 3000 فقط localhost

- JWT session الزامی

- نقش DB: `newray_app`

