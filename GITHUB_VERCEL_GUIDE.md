# 🚀 راهنمای انتشار در GitHub + Vercel

> این راهنما برای انتشار NewRay روی GitHub و Vercel است.
> بعد از انتشار، URL را به GLM و ChatGPT بدهید تا ممیزی کاربری انجام شود.

---

## مرحله ۱: ساخت Repository در GitHub

1. به https://github.com بروید
2. روی **"New repository"** کلیک کنید
3. نام: `newray` (یا هر نام دلخواه)
4. **Private** انتخاب کنید (پروژه شما، امن بماند)
5. **"Create repository"** بزنید
6. URL را کپی کنید (مثلاً `https://github.com/USERNAME/newray.git`)

---

## مرحله ۲: Push پروژه به GitHub

### در ویندوز (CMD):

```cmd
push-github.bat https://github.com/USERNAME/newray.git
```

### در Linux/macOS:

```bash
chmod +x push-github.sh
./push-github.sh https://github.com/USERNAME/newray.git
```

**نکته:** اگر خطای authentication داد:
1. GitHub Personal Access Token بسازید (Settings → Developer settings → Personal access tokens)
2. وقتی username/password پرسید، token را به‌جای password وارد کنید

---

## مرحله ۳: انتشار در Vercel

1. به https://vercel.com بروید و با GitHub وارد شوید
2. **"New Project"** بزنید
3. Repository `newray` را انتخاب کنید
4. تنظیمات:
   - **Framework Preset:** Vite (خودکار تشخیص داده می‌شود)
   - **Build Command:** `vite build` (یا `npm run build`)
   - **Output Directory:** `dist`
   - **Install Command:** `npm install`
5. **"Deploy"** بزنید
6. صبر کنید تا build کامل شود (۲-۳ دقیقه)
7. URL را کپی کنید (مثلاً `https://newray-xxx.vercel.app`)

---

## مرحله ۴: تست

URL را در مرورگر باز کنید. باید صفحه ورود NewRay را ببینید.

### نکته مهم درباره API

Vercel فقط **frontend** را هاست می‌کند. API محلی (port 3000) روی Vercel اجرا نمی‌شود.
برای تست کامل:
- یا API را روی سرور جداگانه اجرا کنید
- یا برای تست UI، موقتاً `LOCAL_API_REQUIRE_SESSION=false` کنید

---

## مرحله ۵: اشتراک‌گذاری URL

URL Vercel را به GLM و ChatGPT بدهید:

```
URL: https://newray-xxx.vercel.app
ورود: admin / admin
```

تیم ممیزی می‌تواند:
- همه منوها را بررسی کند
- فرم‌ها را تست کند
- گزارش‌ها را ببیند
- UX را ارزیابی کند

---

## دستورات مفید

| دستور | کاربرد |
|---|---|
| `push-github.bat URL` | push اولیه |
| `git add -A && git commit -m "msg" && git push` | push بعدی |
| `npm run build` | تست build محلی |
| `npm run preview` | preview build محلی |

---

## عیب‌یابی

### صفحه سفید در Vercel
- کنسول مرورگر را بررسی کنید
- مطمئن شوید `vite.config.ts` تغییرات جدید را دارد (بدون `vendor-charts`)

### خطای authentication
- GitHub Personal Access Token بسازید
- یا GitHub CLI نصب کنید: `gh auth login`

### Build failed
- لاگ Vercel را بررسی کنید
- معمولاً خطای TypeScript است — `npm run typecheck` محلی اجرا کنید

---

**نکته:** فایل `.env.local` هرگز به GitHub پوش نمی‌شود (در `.gitignore` است).
