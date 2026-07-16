#!/bin/bash
# ============================================================
# NewRay — Push to GitHub (Linux/macOS)
# ============================================================
# این اسکریپت پروژه را به GitHub پوش می‌کند.
#
# استفاده:
#   ./push-github.sh
#
# اولین بار:
#   ./push-github.sh https://github.com/USERNAME/newray.git
# ============================================================

set -e

echo ""
echo "============================================================"
echo "  NewRay — Push to GitHub"
echo "============================================================"
echo ""

# بررسی git
if ! command -v git &> /dev/null; then
  echo "❌ Git نصب نیست!"
  exit 1
fi

# تنظیم remote اگر آرگومان داده شده
if [ -n "$1" ]; then
  echo "🔗 تنظیم remote به: $1"
  git remote remove origin 2>/dev/null || true
  git remote add origin "$1"
  echo "✅ remote تنظیم شد."
  echo ""
fi

# بررسی remote
if ! git remote -v | grep -q origin; then
  echo "❌ remote تنظیم نشده!"
  echo ""
  echo "استفاده:"
  echo "  ./push-github.sh https://github.com/USERNAME/newray.git"
  exit 1
fi

# اضافه کردن همه فایل‌ها
echo "📦 اضافه کردن فایل‌ها..."
git add -A

# commit
echo "📝 commit..."
git commit -m "update: audit fixes + dictionary + extensible columns" || echo "ℹ️  هیچ تغییر جدیدی برای commit نیست."

# push
echo "🚀 push به GitHub..."
git push -u origin main 2>/dev/null || git push -u origin master 2>/dev/null || {
  echo "❌ push ناموفق بود!"
  exit 1
}

echo ""
echo "============================================================"
echo "✅ با موفقیت به GitHub پوش شد!"
echo "============================================================"
echo ""
echo "📋 قدم بعدی:"
echo "  1. به Vercel بروید: https://vercel.com"
echo "  2. 'New Project' → GitHub repo را انتخاب کنید"
echo "  3. Framework: Vite (خودکار تشخیص داده می‌شود)"
echo "  4. Deploy بزنید"
echo "  5. URL را کپی کنید و به GLM/ChatGPT بدهید"
echo ""
echo "============================================================"
