# 🚨 راهنمای چرخش کلیدهای محرمانه — URGENT

> **این راهنما را قبل از هرگونه استقرار اجرا کنید.**

## کلیدهای افشاشده (در `.env` و `.env.local`)

این کلیدها در فایل‌های پروژه موجودند و **باید فوراً revoke و چرخش شوند**:

### ۱. Google API Key (Gemini)
- **کلید افشاشده**: `AIzaSyBbrl8wKH28MYJn0yx2AZO6fqQUyhlm-KI`
- **اقدام**:
  1. به [Google Cloud Console](https://console.cloud.google.com/) بروید
  2. APIs & Services → Credentials
  3. کلید بالا را **Revoke** کنید
  4. کلید جدید بسازید
  5. در `.env.local` قرار دهید: `VITE_GEMINI_API_KEY=<کلید جدید>`
- **نکته**: در آینده، کلید Gemini را به بک‌اند منتقل کنید (نه در `VITE_`)

### ۲. PostgreSQL Password
- **پسورد افشاشده**: `Rahil1367@`
- **اقدام**:
  ```sql
  -- در psql (به‌عنوان postgres)
  ALTER USER postgres WITH PASSWORD '<پسورد جدید قوی>';
  ALTER USER newray_app WITH PASSWORD '<پسورد جدید قوی>';
  ```
  سپس `.env.local` را به‌روزرسانی کنید:
  ```env
  POSTGRES_PASSWORD=<پسورد جدید>
  API_POSTGRES_PASSWORD=<پسورد جدید>
  ```

### ۳. JWT Secret
- **secret افشاشده**: `newray-dev-jwt-secret-min16chars`
- **اقدام**:
  1. یک رشته تصادفی ۳۲+ کاراکتری بسازید:
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
  2. در `.env.local` قرار دهید:
     ```env
     LOCAL_API_JWT_SECRET=<رشته تصادفی تولیدشده>
     ```
  3. سرور را restart کنید
  4. **تمام کاربران باید دوباره login کنند** (نشست‌های قدیمی نامعتبر می‌شوند)

### ۴. Supabase Anon Key
- **کلید افشاشده**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` (در `.env`)
- **اقدام**:
  - اگر از Supabase Cloud استفاده نمی‌کنید (که نیستید)، این کلید مهم نیست
  - اما برای امنیت، در [Supabase Dashboard](https://app.supabase.com/) پروژه را review کنید
  - در `.env.local` مقدار `VITE_SUPABASE_ANON_KEY` را به همان مقدار `VITE_API_KEY` تغییر دهید (هر دو محلی هستند)

### ۵. API Key (محلی)
- **کلید فعلی**: `local-dev-anon-key-0000...` (نمونه)
- **اقدام**: برای production، یک کلید تصادفی بسازید:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
  و در `.env.local`:
  ```env
  LOCAL_API_KEY=<کلید جدید>
  VITE_API_KEY=<همان کلید جدید>
  VITE_SUPABASE_ANON_KEY=<همان کلید جدید>
  ```

---

## پاک‌سازی Git History (اگر کلیدها commit شده‌اند)

### بررسی
```bash
git log --all --source -- .env .env.local
```

### پاک‌سازی با git filter-repo (توصیه‌شده)
```bash
# نصب git-filter-repo
pip install git-filter-repo

# پاک‌سازی
git filter-repo --invert-paths --path .env --path .env.local --force

# force push (اگر remote دارید)
git push origin --force --all
git push origin --force --tags
```

### جایگزین: BFG Repo-Cleaner
```bash
# دانلود bfg.jar از https://rtyley.github.io/bfg-repo-cleaner/
java -jar bfg.jar --delete-files "{.env,.env.local}" --no-blob-protection
git reflog expire --expire=now --all
git gc --prune=now --aggressive
```

---

## پس از چرخش کلیدها

۱. سرور را restart کنید:
```bash
npm run dev:stack
```

۲. تست کنید که همه چیز کار می‌کند:
- Login با admin/admin (اگر بازنشانی شده)
- ثبت یک رکورد
- تغییر رمز

۳. `.env.local` را هرگز commit نکنید (در `.gitignore` است).

---

## چک‌لیست نهایی

- [ ] Google API Key قدیمی Revoke شد
- [ ] Google API Key جدید در `.env.local` قرار گرفت
- [ ] پسورد PostgreSQL تغییر کرد
- [ ] `.env.local` با پسورد جدید به‌روزرسانی شد
- [ ] JWT Secret جدید (۳۲+ کاراکتر) تولید و در `.env.local` قرار گرفت
- [ ] API Key جدید (برای production) در `.env.local` قرار گرفت
- [ ] سرور restart شد
- [ ] Login و ثبت رکورد تست شد
- [ ] Git history بررسی و در صورت نیاز پاک‌سازی شد
- [ ] همه کاربران دوباره login کردند

---

## توجه

- این راهنما فقط برای **محیط محلی** است. برای production، از secret manager (Vault, AWS Secrets Manager) استفاده کنید.
- اگر کلیدها در GitHub公開 شده‌اند، فرض کنید **به‌طور کامل لو رفته‌اند** و فوراً چرخش کنید.
- هرگز کلیدها را در chat، email، یا log قرار ندهید.
