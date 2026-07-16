@echo off
REM ============================================================
REM NewRay — ساخت خودکار .env.local (Windows CMD)
REM ============================================================
REM این فایل را اجرا کنید تا .env.local با پسورد شما ساخته شود.
REM
REM استفاده:
REM   setup-win.bat
REM   setup-win.bat Rahil1367@
REM ============================================================

setlocal enabledelayedexpansion

set "PASSWORD=%1"
if "%PASSWORD%"=="" (
  set /p PASSWORD="🔑 پسورد کاربر postgres را وارد کنید: "
)

if "%PASSWORD%"=="" (
  echo ❌ پسورد خالی است!
  exit /b 1
)

echo.
echo ============================================================
echo   NewRay — ساخت .env.local
echo ============================================================
echo.

REM حذف فایل قبلی
if exist .env.local del .env.local

REM ساخت فایل جدید
(
echo # NewRay-GLM_5.2 — پیکربندی محلی
echo # این فایل توسط setup-win.bat ساخته شده.
echo.
echo # --- PostgreSQL ---
echo POSTGRES_HOST=127.0.0.1
echo POSTGRES_PORT=5432
echo POSTGRES_DB=newray
echo POSTGRES_PASSWORD=%PASSWORD%
echo POSTGRES_APP_PASSWORD=%PASSWORD%
echo.
echo # نقش API — از postgres استفاده می‌کنیم
echo API_POSTGRES_USER=postgres
echo API_POSTGRES_PASSWORD=%PASSWORD%
echo.
echo # --- API محلی ---
echo LOCAL_API_PORT=3000
echo LOCAL_API_KEY=local-dev-anon-key-000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
echo LOCAL_API_JWT_SECRET=newray-dev-jwt-secret-min16chars
echo LOCAL_API_REQUIRE_SESSION=true
echo LOCAL_API_CORS_ORIGIN=http://127.0.0.1:5173
echo.
echo # Pool و محدودیت‌ها
echo API_POOL_MAX=40
echo API_POOL_IDLE_MS=30000
echo API_POOL_CONNECT_MS=10000
echo LOCAL_API_MAX_LIMIT=1000
echo LOCAL_API_MAX_BODY_MB=15
echo.
echo # Rate limit
echo LOCAL_API_RATE_WINDOW_MS=60000
echo LOCAL_API_RATE_MAX=2000
echo LOCAL_API_AUTH_RATE_MAX=20
echo.
echo # Storage buckets مجاز
echo LOCAL_API_STORAGE_BUCKETS=avatars,inspection-media,documents,attachments,org-logos
echo.
echo # کش کوتاه‌مدت GET
echo LOCAL_API_QUERY_CACHE_MS=30000
echo LOCAL_API_CACHE_TABLES=equipment
echo.
echo # --- فرانت (Vite) ---
echo VITE_API_URL=http://127.0.0.1:5173
echo VITE_API_KEY=local-dev-anon-key-000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
echo VITE_SUPABASE_URL=http://127.0.0.1:5173
echo VITE_SUPABASE_ANON_KEY=local-dev-anon-key-000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
echo VITE_INTERNAL_NETWORK=true
echo VITE_BASE_URL=/
echo.
echo # --- تنظیمات رمز عبور ---
echo MIN_PASSWORD_LENGTH=8
) > .env.local

echo ✅ فایل .env.local ساخته شد!
echo.
echo 📋 خلاصه:
echo    POSTGRES_PASSWORD: !PASSWORD:~0,2!***!PASSWORD:~-2!
echo    API_POSTGRES_USER: postgres
echo    LOCAL_API_PORT: 3000
echo    VITE_API_URL: http://127.0.0.1:5173
echo.
echo 🚀 حالا اجرا کنید:
echo    npm run db:setup
echo    npm run dev:stack
echo.
echo 🌐 مرورگر: http://127.0.0.1:5173
echo 🔑 ورود: admin / admin (یا رمز جدید شما)
echo ============================================================
echo.

endlocal
