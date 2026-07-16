@echo off
REM ============================================================
REM NewRay — Push to GitHub (Windows CMD)
REM ============================================================
REM این اسکریپت پروژه را به GitHub پوش می‌کند.
REM
REM استفاده:
REM   push-github.bat
REM
REM اولین بار:
REM   push-github.bat https://github.com/USERNAME/newray.git
REM ============================================================

setlocal

echo.
echo ============================================================
echo   NewRay — Push to GitHub
echo ============================================================
echo.

REM بررسی git
where git >nul 2>nul
if errorlevel 1 (
  echo ❌ Git نصب نیست!
  echo    از https://git-scm.com دانلود و نصب کنید.
  exit /b 1
)

REM تنظیم remote اگر آرگومان داده شده
if not "%~1"=="" (
  echo 🔗 تنظیم remote به: %~1
  git remote remove origin 2>nul
  git remote add origin "%~1"
  echo ✅ remote تنظیم شد.
  echo.
)

REM بررسی remote
git remote -v | findstr origin
if errorlevel 1 (
  echo ❌ remote تنظیم نشده!
  echo.
  echo استفاده:
  echo   push-github.bat https://github.com/USERNAME/newray.git
  echo.
  echo یا اگر repo را در GitHub ساخته‌اید، URL آن را وارد کنید.
  exit /b 1
)

REM بررسی .env.local — نباید پوش شود
if exist .env.local (
  git check-ignore .env.local >nul 2>nul
  if errorlevel 1 (
    echo ⚠️  .env.local در gitignore نیست — اضافه می‌کنم...
    echo .env.local>> .gitignore
  )
)

REM اضافه کردن همه فایل‌ها
echo 📦 اضافه کردن فایل‌ها...
git add -A

REM commit
echo 📝 commit...
git commit -m "update: audit fixes + dictionary + extensible columns" 2>nul
if errorlevel 1 (
  echo ℹ️  هیچ تغییر جدیدی برای commit نیست.
)

REM push
echo 🚀 push به GitHub...
git push -u origin main 2>nul
if errorlevel 1 (
  git push -u origin master 2>nul
)
if errorlevel 1 (
  echo ❌ push ناموفق بود!
  echo.
  echo ممکن است نیاز باشد:
  echo   1. git config --global user.name "Your Name"
  echo   2. git config --global user.email "your@email.com"
  echo   3. GitHub Personal Access Token بسازید
  echo.
  exit /b 1
)

echo.
echo ============================================================
echo ✅ با موفقیت به GitHub پوش شد!
echo ============================================================
echo.
echo 📋 قدم بعدی:
echo   1. به Vercel بروید: https://vercel.com
echo   2. "New Project" → GitHub repo را انتخاب کنید
echo   3. Framework: Vite (خودکار تشخیص داده می‌شود)
echo   4. Deploy بزنید
echo   5. URL را کپی کنید و به GLM/ChatGPT بدهید
echo.
echo ============================================================
echo.

endlocal
