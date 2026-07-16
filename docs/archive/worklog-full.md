# Worklog — پروژه رای‌نو (NewRay) کد ریویو تخصصی

این فایل لاگ مشترک تمام agent‌ها برای بررسی پروژه `rayno-review` است.
مسیر پروژه: `/home/z/my-project/upload/rayno-review`

## اطلاعات پایه پروژه
- نوع: اپلیکیشن سازمانی فارسی RTL (CMMS/EAM) — نگهداری و تعمیرات، گزارشات، HSE، HR، مهندسی، تأمین، گردش‌کار
- استک: React 18 + Vite 5 + TypeScript + Tailwind 3 + react-router-dom 6 (HashRouter) + Supabase/PostgreSQL
- بک‌اند: API محلی سفارشی (PostgREST-like) در `scripts/local-api-server.mjs` (~1094 خط)
- اندازه: ~452 فایل، ~63,535 خط کد TS/TSX
- PWA (vite-plugin-pwa)، bcryptjs، xlsx، recharts، lucide-react
- نسخه: 3.0.0

## یافته‌های اولیه بحرانی (توسط هماهنگ‌کننده)
1. **افشای کلیدهای محرمانه**: فایل `.env` شامل Supabase anon key واقعی، URL و **Google API Key** (AIzaSyBbrl8wKH28MYJn0yx2AZO6fqQUyhlm-KI). فایل `.env.local` شامل `POSTGRES_PASSWORD=Rahil1367@` و همان Google API Key. این فایل‌ها در آرشیو آپلود شده موجودند (احتمالاً committed شده‌اند).
2. مسیریابی با HashRouter (SPA) — همه مسیرها در `App.tsx`.
3. Guards احراز هویت در `routes/guards.tsx` فقط چک می‌کنند `user` و `isAdminRole(user.role)` — نیاز به بررسی عمیق‌تر.

---
Task ID: 0
Agent: coordinator
Task: استخراج و آشنایی اولیه با پروژه رای‌نو

Work Log:
- استخراج NewRay.rar به /home/z/my-project/upload/rayno-review
- شمارش فایل‌ها (452) و LOC (~63,535)
- مطالعه package.json، README.md، App.tsx، index.tsx، routes/guards.tsx، README-security.md
- مطالعه بخشی از scripts/local-api-server.mjs (بک‌اند API سفارشی)
- بررسی فایل‌های env و gitignore — کشف کلیدهای افشا شده

Stage Summary:
- پروژه اپ سازمانی بزرگ با ماژول‌های متعدد
- بک‌اند سفارشی PostgREST-like با session، rate limit، allowlist جداول
- کلیدهای محرمانه در فایل‌های env که در آرشیو موجودند (بحرانی)
- آماده dispatch ۵ ساب‌اجنت برای بررسی موازی ابعاد مختلف

---
Task ID: 3
Agent: security-reviewer (AppSec)
Task: بررسی امنیت بسیار دقیق و تخصصی پروژه رای‌نو پیش از بهره‌برداری

Work Log:
- مطالعه worklog.md و فایل‌های env (.env، .env.local، .env.example، .env.local.example، .env.production.example، .env.liara) و .gitignore
- بازرسی کامل `scripts/local-api-server.mjs` (1094 خط) — API سفارشی PostgREST-like
- بازرسی `scripts/lib/`: password-auth, session-token, db-session, sql-ident, allowed-tables, rate-limit-store, admin-role, bootstrap-admin, load-env, pg-pool, query-cache
- بازرسی `scripts/seed-admin.mjs`, `scripts/migrate-passwords.mjs`, `scripts/reset-app-user-passwords.mjs`, `scripts/smoke-test-api.mjs`, `scripts/setup-newray-app-role.mjs`
- بازرسی `services/auth.ts`, `services/accessControl.ts`, `utils/sessionToken.ts`, `utils/userRoles.ts`, `contexts/AppContext.tsx`, `apiClient.ts`, `lib/rayApi/client.ts`
- بازگیری `pages/auth/Login.tsx`, `components/SqlQueryBuilderModal.tsx`, `components/ChatAssistant.tsx`, `config/permissionCatalog.ts`, `config/bootstrapAdmin.ts`, `routes/guards.tsx`
- بازرسی migration‌های کلیدی: `supabase_migration_access_control.sql`, `supabase_migration_password_security.sql`, `supabase_migration_auth_rpc.sql`, `supabase_migration_newray_app_rls.sql`, `supabase_migration_rls_per_user.sql`, `supabase_migration_rls_hardening.sql`, `supabase_migration_rls_restrict_write_policies.sql`, `supabase_migration_personal_notes_anon.sql`, `supabase_migration_fix_linter_security.sql`, `supabase_migration_least_privilege_role.sql`, `supabase_migration_list_report_metadata.sql`, `sql_data_change_audit.sql`, `supabase/schema_full.sql` (verify_password_hash)
- بازرسی docs: `go-live-security.md`, `README-security.md`, `nginx-https-snippet.conf`, `nginx-internal.example.conf`
- بازرسی `package.json` و `vite.config.ts` و `dev-dist/sw.js`
- grep برای `dangerouslySetInnerHTML` (هیچ موردی یافت نشد)، `VITE_GEMINI_API_KEY` (در ChatAssistant.tsx و چند doc)، `Rahil1367` و `newray-dev-jwt-secret` (فقط در env)، `exec_read_only_query`

Stage Summary:

## خلاصه اجرایی

پروژه رای‌نو در حالت فعلی **نامناسب برای بهره‌برداری production** است. کنترل‌های پایه (SQL identifier allowlist، parameterized queries، bcrypt، JWT با timingSafeEqual، table allowlist، rate limit، password redaction) به‌خوبی پیاده شده‌اند، اما چند **ضعف بحرانی ساختاری** وجود دارد که پیش از go-live باید رفع شوند:

1. **افشای کامل secret‌ها**: فایل‌های `.env` و `.env.local` حاوی Google API Key واقعی، POSTGRES_PASSWORD (`Rahil1367@`)، و JWT_SECRET قابل پیش‌بینی (`newray-dev-jwt-secret-min16chars`) در آرشیو پروژه موجودند.
2. **کلید Gemini در فرانت‌اند**: کلید API گوگل در bundle فرانت embed می‌شود و برای هر کاربری قابل استخراج است.
3. **RLS per-user در دیتابیس عملاً غیرفعال است**: مهاجم با حداقل دسترسی (هر کاربر authenticated) می‌تواند همه رکوردهای `personal_notes`، `messages`، `system_logs`، `data_change_audit`، `app_users` و سایر جداول non-ADMIN_WRITE را بخواند/ویرایش/حذف کند. کنترل دسترسی فقط در سطح جدول است نه سطح ردیف.
4. **عدم invalidation نشست**: JWT stateless است و logout در فرانت فقط localStorage را پاک می‌کند؛ توکن تا انقضا معتبر می‌ماند.
5. **admin/admin به‌عنوان رمز پیش‌فرض**: API login با `is_default_password=true` را مسدود نمی‌کند — فقط فرانت به صفحه تغییر رمز می‌رود. دور زدن فرانت آسان است.

**رتبه ریسک کلی: بحرانی (Critical)** — امکان exfiltration کامل داده و privilege escalation افقی/عمودی توسط هر کاربر authenticated.

---

## جدول یافته‌ها

### 🔴 بحرانی (Critical)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| C1 | افشای کلیدهای محرمانه در فایل‌های env | `.env:3-5`, `.env.local:8-19` | `.env` شامل Supabase URL+anon key واقعی و Google API Key (`AIzaSyBbrl8wKH28MYJn0yx2AZO6fqQUyhlm-KI`). `.env.local` شامل `POSTGRES_PASSWORD=Rahil1367@`، `API_POSTGRES_PASSWORD=Rahil1367@`، `LOCAL_API_JWT_SECRET=newray-dev-jwt-secret-min16chars`، `LOCAL_API_KEY`، و همان Google Key. این فایل‌ها در `.gitignore` هستند اما در آرشیو آپلود موجودند → احتمالاً commit یا نشت کرده‌اند. | (1) Google API Key را بلافاصله revoke و بازتولید کنید. (2) پسورد postgres و newray_app را عوض کنید. (3) JWT secret را با 32+ کاراکتر تصادفی جایگزین کنید. (4) `git log --all -- .env .env.local` بررسی و در صورت commit، `git filter-repo` و rotation همه کلیدها. (5) migration به secret manager (Vault/AWS SM) یا حداقل environment variables سیستم‌عاملی. |
| C2 | کلید Google/Gemini در bundle فرانت‌اند | `components/ChatAssistant.tsx:109,115`, `App.tsx:133` | `import.meta.env.VITE_GEMINI_API_KEY` در فرانت استفاده می‌شود. تمام متغیرهای `VITE_*` در bundle نهایی JS embed می‌شوند و برای هر کاربر با DevTools قابل استخراج‌اند. کلید واقعی در `.env` و `.env.local` موجود است. | کلید Gemini را به یک endpoint بک‌اند proxy کنید (مثلاً `POST /api/ai/chat`); فرانت فقط با session خودی درخواست تولید متن بدهد. کلید فعلی را revoke کنید. |
| C3 | RLS per-user در دیتابیس غیرفعال/بای‌پس | `supabase/migrations/supabase_migration_newray_app_rls.sql:17-30`, `supabase/migrations/supabase_migration_personal_notes_anon.sql:6`, `scripts/local-api-server.mjs:129-146` | (1) `newray_app_rls.sql` برای نقش `newray_app` روی همه جدول‌های RLS-enabled policy `USING (true) WITH CHECK (true)` می‌سازد (کامنت صریح: «RLS واقعی per-user = P2»). (2) `personal_notes_anon.sql` به طور کامل `DISABLE ROW LEVEL SECURITY` روی `personal_notes`. (3) `assertTableAccess` در API فقط جدول و admin-write را چک می‌کند؛ هیچ فیلتر user_id روی WHERE اضافه نمی‌شود. **نتیجه**: هر کاربر authenticated می‌تواند: `GET/PATCH/DELETE /rest/v1/personal_notes?id=eq.X` (یادداشت دیگران)، `GET /rest/v1/messages` (همه پیام‌ها)، `GET /rest/v1/app_users` (همه کاربران با redact پسورد اما با role، personnel_id)، `GET /rest/v1/system_logs`، `GET /rest/v1/data_change_audit`، `PATCH /rest/v1/{equipment,work_orders,hse_reports,...}` (جداول non-ADMIN_WRITE) — همه بدون فیلتر مالک. | (1) policy `newray_app_all` را drop کنید. (2) برای جداول حساس (`personal_notes`, `messages`, `user_column_preferences`, `cartable_item_reads`) policy مالک از `rls_per_user.sql` را نگه دارید و مطمئن شوید migration order درست است (`personal_notes_anon.sql` را حذف یا override کنید). (3) برای جداول غیر حساس که نیاز به فیلتر مالک ندارند، حداقل سیاست «authenticated can read all, admin can write» نگه دارید اما «authenticated can write» را حذف کنید. (4) یا در لایه API، برای جداول owner-scoped، فیلتر `WHERE user_id = $session.userId` را به `buildWhereClause` اضافه کنید. |
| C4 | نشست JWT بدون invalidation در logout | `scripts/lib/session-token.mjs` (کل), `contexts/AppContext.tsx:510-552`, `scripts/local-api-server.mjs:161-172` | JWT HS256 کاملاً stateless است. هیچ deny-list یا revoked_tokens وجود ندارد. `handleLogout` در فرانت فقط `clearSessionToken()` (localStorage) را صدا می‌زند؛ هیچ درخواست به سرور نمی‌رود. توکن تا انقضا (8h پیش‌فرض) معتبر می‌ماند. اگر توکن به سرقت برود (XSS، log، referer leak)، خروج کاربر آن را باطل نمی‌کند. | (1) جدول `revoked_tokens(jti, exp)` یا Redis set اضافه کنید و در `verifySession` چک کنید. (2) یا کوتاه کردن TTL به 15min + refresh token (با قابلیت revoke). (3) endpoint `POST /auth/v1/logout` اضافه کنید که JTI فعلی را revoke کند. |
| C5 | JWT secret ضعیف/پیش‌بینی‌پذیر + افشا شده | `.env.local:16`, `scripts/lib/session-token.mjs:19,25` | `LOCAL_API_JWT_SECRET=newray-dev-jwt-secret-min16chars` (32 کاراکتر اما کاملاً predictable و در فایل env نشت کرده). با این secret، هر مهاجم می‌تواند JWT برای هر کاربری (از جمله admin) جعل کند و دسترسی کامل بگیرد. کد فقط `secret.length >= 16` را چک می‌کند که برای HS256 ضعیف است. | (1) secret را با 32+ کاراکتر تصادفی (`openssl rand -hex 32`) بازتولید کنید. (2) آن را از فایل env به secret manager یا env سیستم‌عاملی منتقل کنید. (3) validation را به `>= 32` ارتقا دهید. |
| C6 | admin/admin به‌عنوان رمز پیش‌فرض bootstrap + عدم اعمال در API | `scripts/lib/bootstrap-admin.mjs:2-3`, `scripts/seed-admin.mjs:57-101`, `scripts/reset-app-user-passwords.mjs:50-61`, `scripts/local-api-server.mjs:630-661` | `BOOTSTRAP_ADMIN_USERNAME='admin'`, `BOOTSTRAP_ADMIN_PASSWORD='admin'`. `seed-admin.mjs --reset-admin` همیشه admin را به `admin/admin` برمی‌گرداند. `reset-app-user-passwords.mjs` همه پسوردها را به `123456` یا کد پرسنلی بازنشانی می‌کند. **نکته بحرانی**: `handleAuthLogin` در API چک `is_default_password` انجام نمی‌دهد؛ توکن صادر می‌شود. فقط فرانت (`Login.tsx:113-118`) به صفحه تغییر رمز هدایت می‌کند. مهاجم می‌تواند مستقیماً `POST /auth/v1/login` با `{username:'admin', password:'admin'}` را صدا بزند و توکن بگیرد. | (1) در `handleAuthLogin`: اگر `row.is_default_password === true`، فقط نشست محدود (scope: change-password) صادر کنید یا 403 برگردانید. (2) اسکریپت‌های `db:reset-admin` و `db:reset-passwords` را با یک flag محیطی `ALLOW_DANGEROUS_RESET=1` gate کنید. (3) پسورد پیش‌فرض admin را به یک مقدار تصادفی یکبار مصرف تغییر دهید و در خروجی چاپ کنید. |

### 🟠 بالا (High)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| H1 | CORS پیش‌فرض `*` | `scripts/local-api-server.mjs:86` | `CORS_ORIGIN = process.env.LOCAL_API_CORS_ORIGIN \|\| process.env.VITE_APP_ORIGIN \|\| '*'`. هدر `Access-Control-Allow-Headers` شامل `apikey, authorization, x-session-token`. اگر `LOCAL_API_CORS_ORIGIN` در production ست نشود، `*` است. چون apikey در bundle فرانت embed شده و به‌راحتی extract می‌شود، هر سایتی می‌تواند با apikey به API درخواست بزند. | `LOCAL_API_CORS_ORIGIN` را در production به origin واقعی (مثلاً `https://newray.local`) محدود کنید. اگر چند origin: whitelist با تطبیق exact (نه regex به wildcard). |
| H2 | RBAC فقط روی مسیر فرانت، نه روی داده در API | `services/accessControl.ts:230-239`, `config/permissionCatalog.ts:47-84`, `scripts/local-api-server.mjs:129-159` | `permission_definitions` + `group_permissions` + `user_permission_overrides` فقط برای کنترل **مسیر فرانت** (`canAccessPath`) طراحی شده‌اند. API هیچ کاری با این جداول ندارد. اگر کاربر غیر-admin شناسه یک مسیر/جدول را بداند و مستقیم به API بزند، فقط `ADMIN_WRITE_TABLES` او را متوقف می‌کند؛ بقیه جداول باز هستند. | RBAC واقعی در لایه API: برای هر table+method، permission key لازم را چک کنید (مثلاً `data:work_orders:read`). نقش admin به طور پیش‌فرض همه مجوزها را دارد. |
| H3 | fallback به پسورد plain-text در verifyPassword | `scripts/lib/password-auth.mjs:21-34`, `supabase/schema_full.sql:602-614` | اگر `password_hash` bcrypt نباشد و `password` (plain) ست شده باشد، مقایسه متنی ساده انجام می‌شود (`text === String(row.password)`). `verify_password_hash` در schema_full.sql همین منطق را دارد. هر رکوردی که پسورد plain داشته باشد در صورت نشت DB در معرض خطر است. | (1) CHECK constraint در DB: `password IS NULL` (پس از migration نهایی). (2) fallback plain-text را حذف کنید. (3) trigger که INSERT/UPDATE با plain password را reject کند. |
| H4 | rate limit auth = 60/min و بدون account lockout | `scripts/local-api-server.mjs:96-99,977-981` | `AUTH_RATE_MAX=60` در پنجره 60s. فقط IP+user مبنای rate limit است؛ مهاجم با چند IP (botnet، proxy) می‌تواند brute-force کند. هیچ lockout روی username نیست. با bcrypt cost 12، 60/min از یک IP هم ممکن است سرور را تحت فشار بگذارد. | (1) account lockout بعد از 5 تلاش ناموفق روی username به مدت 15min. (2) کاهش AUTH_RATE_MAX به 10/min برای IP تکی. (3) CAPTCHA یا delayed response بعد از 3 تلاش ناموفق. |
| H5 | خطای 500 پیام خطای داخلی را به کلاینت نشت می‌دهد | `scripts/local-api-server.mjs:1060-1063` | `catch (e) { console.error(e); json(res, 500, { message: e.message \|\| String(e) }); }`. پیام خطای PostgreSQL معمولاً شامل نام ستون/جدول، جزئیات schema و گاهی قطعه‌ای از query است. | در production، یک پیام عمومی («خطای داخلی سرور») برگردانید و `e.message` فقط در server log. اضافه‌اً یک correlation ID در response بدهید تا در log قابل ردیابی باشد. |
| H6 | health endpoint نام دیتابیس را نشت می‌دهد | `scripts/local-api-server.mjs:1056` | `return json(res, 200, { ok: true, db: DB.database });`. نام دیتابیس (`newray`) به هر کسی که `/health` را صدا بزند leak می‌شود. | در production فقط `{ ok: true }` برگردانید. یا `/health` را به internal-only (localhost) محدود کنید. |
| H7 | exec_read_only_query یک SECURITY DEFINER با SQL داینامیک + GRANT به anon/authenticated | `supabase/migrations/supabase_migration_list_report_metadata.sql:94-119`, `scripts/lib/allowed-tables.mjs:231`, `components/SqlQueryBuilderModal.tsx:301` | تابع `exec_read_only_query(query_text text)` فقط چک می‌کند query با `SELECT` شروع شود، سپس در subquery wrap و EXECUTE می‌کند. اگرچه API gate فقط admin می‌تواند آن را صدا بزند، اما `GRANT EXECUTE ... TO anon, authenticated` در SQL (line 119) یعنی هر کسی با دسترسی مستقیم به DB (Supabase Cloud، نسخه قدیمی API) می‌تواند آن را صدا بزند. admin می‌تواند هر داده‌ای را extract کند (`SELECT password_hash FROM app_users`). | (1) `REVOKE EXECUTE FROM anon, authenticated; GRANT EXECUTE TO newray_app;`. (2) در API، علاوه بر admin role، یک allowlist جدول/ستون برای `exec_read_only_query` اضافه کنید (parse query). (3) یا تابع را به `pg_read_only_user` با محدودیت schema DataGov اضافه کنید. |

### 🟡 متوسط (Medium)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| M1 | session token در localStorage (XSS risk) + بدون CSP | `utils/sessionToken.ts:11-16`, `scripts/nginx-internal.example.conf` (بدون CSP) | توکن در `localStorage` ذخیره می‌شود که در صورت XSS قابل سرقت است. هدر CSP در nginx تنظیم نشده. هیچ `Content-Security-Policy` وجود ندارد. | (1) در صورت امکان، httpOnly cookie با `SameSite=Strict` (نیازمند تغییر معماری). (2) حداقل CSP strict در nginx اضافه کنید: `default-src 'self'; script-src 'self'; connect-src 'self' https://generativelanguage.googleapis.com; ...`. (3) از `localStorage` برای session migration به sessionStorage یا memory. |
| M2 | bcrypt cost = 12 (قابل قبول اما نه بهینه) | `scripts/lib/password-auth.mjs:6` | `ROUNDS = 12`. OWASP ≥10 توصیه می‌کند؛ برای سخت‌افزار مدرن 13-14 بهتر است. در bcryptjs (pure JS) کندتر از bcrypt بومی. | ارتقا به 13، یا migration به `bcrypt` بومی Node. |
| M3 | MIN_PASSWORD_LENGTH = 8، بدون چک پیچیدگی یا HIBP | `scripts/lib/password-auth.mjs:8`, `utils/sessionToken.ts:40`, `supabase/migrations/supabase_migration_auth_rpc.sql:73` | حداقل طول 8. هیچ چک char classes، none در لیست پسوردهای نشت‌کرده (HIBP)، none check الگوی تکراری. | (1) حداقل 10-12 برای admin. (2) بررسی در برابر HIBP API یا لیست local. (3) NIST: عدم الزام به char classes، اما طول کافی. |
| M4 | path traversal sanitization ضعیف در storage | `scripts/local-api-server.mjs:924,935` | `objectPath.replace(/\\/g, '/').replace(/\.\./g, '')`. این روش قابل اعتماد نیست (مثلاً ترکیب‌های encodable، مسیرهای absolute، رفتار path.join روی پلتفرم‌های مختلف). | از `path.resolve(dir, safeName)` استفاده و چک کنید نتیجه با `path.resolve(dir) + path.sep` شروع شود. اگر نه، 400 برگردانید. یا نام فایل را با UUID جایگزین کنید. |
| M5 | عدم اعتبارسنجی نوع/اندازه فایل در upload | `scripts/local-api-server.mjs:916-952` | `handleStorageUpload` فایل را بدون بررسی mime/extension ذخیره می‌کند (بجز body limit 15MB). `handleStoragePublic` فایل را با content-type بر اساس extension سرو می‌کند. اگر کاربر فایلی با `.html` آپلود کند و آن را در iframe باز کنند، XSS stored. | (1) allowlist از extension/mime per bucket. (2) بررسی magic bytes. (3) محدودسازی نام فایل (UUID). (4) `Content-Disposition: attachment` برای فایل‌های non-image. (5) `X-Content-Type-Options: nosniff`. |
| M6 | audit logging actor ناقص | `supabase/migrations/sql_data_change_audit.sql:49-53` | trigger `audit_data_change` از `current_setting('request.jwt.claim.sub', true)` استفاده می‌کند، اما local-api-server این setting را ست نمی‌کند (آن `app.user_id` و `app.role` را ست می‌کند). **نتیجه**: `changed_by` همیشه `'app-local-user'` است — هیچ شناسه کاربر واقعی در audit log. | trigger را آپدیت کنید: `actor := coalesce(nullif(current_setting('app.user_id', true), ''), nullif(current_setting('request.jwt.claim.sub', true), ''), 'app-local-user');` |
| M7 | JSON.parse بدنه بدون try/catch جدا | `scripts/local-api-server.mjs:1008,1019,1024,1045,1049` | `JSON.parse((await readBody(req)).toString('utf8') \|\| '{}')` در صورت JSON نامعتبر exception می‌اندازد که در catch کلی (H5) گرفته می‌شود و پیام خطای parse با جزئیات schema نشت می‌کند. | parse جدا با try/catch و 400 با پیام عمومی برگردانید. |
| M8 | data_change_audit open policy برای anon و authenticated | `supabase/migrations/sql_data_change_audit.sql:26-36` | policy `using (true)` برای SELECT و `with check (true)` برای INSERT، به `anon, authenticated`. هر کاربر authenticated می‌تواند رکورد audit جعلی INSERT کند. | (1) `REVOKE INSERT ON data_change_audit FROM anon, authenticated`. (2) INSERT فقط از طریق trigger با SECURITY DEFINER. (3) SELECT را به admin محدود کنید. |

### 🟢 پایین (Low)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| L1 | وابستگی‌های قدیمی/آسیب‌پذیر | `package.json:52-91` | `xlsx@^0.18.5` (CVE-2023-30533 prototype pollution، CVE-2024-22363 ReDoS)، `@google/genai@*` (wildcard)، `vite@^5.1.6` (advisory تاریخ دار). | (1) `xlsx` را به 0.20.2+ یا `exceljs` (قبلاً در deps). (2) pin `@google/genai`. (3) `npm audit --production` و remediation برای high/critical. |
| L2 | nginx config نمونه شامل TLS بصورت comment | `scripts/nginx-https-snippet.conf`, `scripts/nginx-internal.example.conf` | HTTPS بصورت comment است؛ `nginx-internal.example.conf` فقط port 80. در LAN داخلی، session token در plain text منتقل می‌شود. | HTTPS را پیش‌فرض کنید؛ redirect HTTP→HTTPS؛ HSTS. |
| L3 | service worker precache `index.html` | `dev-dist/sw.js:79-82`, `vite.config.ts:40-53` | SW `index.html` را precache می‌کند. اگر در آینده اطلاعات حساس در HTML embed شود، leak. اما runtimeCaching برای `/rest/`, `/auth/`, `/storage/` `NetworkOnly` است — خوب. | مراقب باشید که env variableها در HTML embed نشوند. |
| L4 | logs شامل stack trace با اطلاعات حساس | `scripts/local-api-server.mjs:1061` | `console.error(e)` در catch کلی stack trace با جزئیات DB schema و query می‌تواند چاپ کند. اگر stdout به file می‌رود و file در backup است، خطرناک. | error را serialize: `console.error({ message: e.message, code: e.code, table: e.table })`. |
| L5 | config/bootstrapAdmin.ts و scripts/lib/bootstrap-admin.mjs duplicate | `config/bootstrapAdmin.ts:2-3`, `scripts/lib/bootstrap-admin.mjs:2-3` | دو کپی از همان مقادیر `admin/admin`. اگر یکی عوض شود و دیگری نه، inconsistency. | یک منبع واحد (مثلاً JSON مشترک یا import cross-runtime). |
| L6 | PWA SW در dev فعال | `vite.config.ts:54-57` | `devOptions: { enabled: true }` در dev SW را فعال می‌کند که می‌تواند state قدیمی نگه دارد. مشکل امنیتی حاد نیست اما کار operations را پیچیده می‌کند. | در dev غیرفعال کنید (`enabled: false`). |
| L7 | اسکریپت‌های reset-passwords در repository | `scripts/reset-app-user-passwords.mjs`, `scripts/seed-admin.mjs --reset-admin` | اگر در production server موجودند، اپراتورها می‌توانند به طور ناخواسته پسوردها را بازنشانی کنند. | این اسکریپت‌ها را به dev-only repository منتقل کنید یا require flag `ALLOW_DANGEROUS_RESET=1`. |
| L8 | data_change_audit در ADMIN_WRITE_TABLES نیست | `scripts/lib/allowed-tables.mjs:185-217` | `data_change_audit` در ALLOWED_TABLES هست اما در ADMIN_WRITE_TABLES نیست. هر کاربر authenticated می‌تواند `POST/PATCH/DELETE` رکورد audit (با policy open از M8). | اضافه کردن به ADMIN_WRITE_TABLES. |

---

## کنترل‌های مثبت (Points forts)

- `assertSafeIdent` (`scripts/lib/sql-ident.mjs`) با regex strict `/^[a-zA-Z_][a-zA-Z0-9_]*$/` روی تمام شناسه‌ها (table, column, order, filter key, embed).
- مقادیر در query‌ها پارامتریک (`$1, $2, ...`)؛ هیچ string interpolation روی مقدار دیده نشد.
- `ALLOWED_TABLES` allowlist + `ADMIN_WRITE_TABLES` برای write و `ADMIN_ONLY_RPC` برای RPC حساس.
- bcrypt cost 12 + `isPasswordHash` check + migration plain→bcrypt در startup.
- JWT با HS256 + `crypto.timingSafeEqual` برای مقایسه امضا.
- `redactAppUserRows` حذف `password` و `password_hash` از پاسخ‌ها.
- body size limit (`MAX_BODY_BYTES`) و `MAX_API_LIMIT` (کپ 5000).
- rate limit با Redis optional و fallback in-memory.
- `force password change` در فرانت با `is_default_password` (اما نه در API — C6).
- Service Worker از cache داده‌های API (`/rest/`, `/auth/`, `/storage/`) با `NetworkOnly` جلوگیری می‌کند.
- مرتب‌سازی migrations و وجود `rls_per_user.sql` نشان می‌دهد تیم آگاه است؛ نیاز به تکمیل.
- `dangerouslySetInnerHTML` در هیچ فایلی استفاده نشده (XSS reactive کم).
- smoke test (25+ case) برای API.

---

## خلاصه توصیه‌ها (اولویت Go/No-Go)

**باید قبل از go-live (P0):**
1. Rotation همه کلیدهای افشا شده (Google، POSTGRES_PASSWORD، JWT secret، LOCAL_API_KEY) — C1, C2, C5.
2. حذف `.env` و `.env.local` از repository history با `git filter-repo`.
3. پیاده‌سازی RLS per-user واقعی یا فیلتر `user_id` در API برای جداول owner-scoped — C3.
4. مسدود کردن login با `is_default_password=true` در API — C6.
5. محدود کردن CORS_ORIGIN به origin واقعی — H1.
6. پاک‌سازی پیام خطای 500 — H5.

**هفته اول production (P1):**
7. invalidation نشست در logout (denied JTI list یا short TTL + refresh) — C4.
8. account lockout بر اساس username — H4.
9. RBAC واقعی در API برای جدول+عملیات — H2.
10. CSP strict در nginx — M1.
11. HTTPS پیش‌فرض در nginx — L2.
12. ارتقا `xlsx` — L1.
13. actor در audit logging — M6.

**فاز بعدی (P2):**
14. proxy بک‌اند برای Gemini — C2.
15. validation فایل upload — M5.
16. hardening path traversal — M4.
17. ارتقا bcrypt cost — M2.
18. password policy با HIBP — M3.

---

## نتیجه نهایی

پروژه کنترل‌های امنیتی پایه خوبی دارد اما **به دلیل ترکیب (الف) افشای کلیدها، (ب) غیرفعال بودن RLS per-user، و (ج) admin/admin قابل دور زدن، در حالت فعلی نباید به production برود**. سه مورد اول P0 باید قبل از هرگونه بهره‌برداری رفع شوند. پس از رفع، توصیه می‌شود تست نفوذ خارجی (pentest) انجام شود.


---
Task ID: 6
Agent: frontend-ux-performance-reviewer
Task: بررسی بسیار دقیق فرانت‌اند رای‌نو از نظر کارایی، کاربرپسندی، دسترس‌پذیری، RTL، State Management، Rendering و UX

Work Log:
- مطالعه worklog.md و آشنایی با یافته‌های هماهنگ‌کننده (افشای کلیدها، HashRouter، guards)
- بررسی فایل‌های پیکربندی: index.html، index.tsx، App.tsx، vite.config.ts، tailwind.config.js، postcss.config.js، vite-env.d.ts، package.json، manifest.json
- بررسی کامل contexts/AppContext.tsx (789 خط)، components/Layout.tsx (936 خط)، components/SmartTable.tsx (974 خط)، components/DynamicFormRenderer.tsx (1226 خط، قسمت‌های کلیدی)، components/ChatAssistant.tsx
- بررسی کامپوننت‌های اصلی: SplashScreen، SnowEffect، FeedbackModal، ConfirmModal، ShamsiDatePicker، ClockTimePicker، IranianPlateInput، MatrixCellInput، DataPage، ReportModulePage، PwaInstallButton، ThemeAppPreview
- بررسی hooks: useUnreadPolling، useNoteReminders، useServerTable، useReportFieldOptions، useMasterTableOptions، usePwaInstall، useReportModuleLayoutBack
- بررسی pages: Login.tsx، Dashboard.tsx (بخش کلیدی)، Reports.tsx (بخش کلیدی)
- بررسی config: menuItemsCore.ts، dashboardQuickAccess.ts، colorThemes.ts، themePatterns.ts، utils/colorTheme.ts
- بررسی utils: feedback.ts، performanceDisplay.ts، pdfExport.ts
- بررسی index.css (442 خط شامل انیمیشن‌ها، skeleton، focus-visible، prefers-reduced-motion)
- بررسی dev-dist/sw.js (service worker تولیدشده توسط Workbox)
- جستجوی الگوها با Grep: setInterval، localStorage، aria-/role=، alt=، tabIndex، dangerouslySetInnerHTML، React.lazy، React.memo، alert(، prefers-reduced-motion، font preload، RTL plugin
- cross-check بخش‌های مختلف برای کشف موارد بحرانی (کلید Gemini در فرانت، نبود focus trap، عدم توقف polling در تب مخفی برای useNoteReminders و غیره)

Stage Summary:
گزارش کامل در زیر آمده است. خلاصهٔ نهایی:
- **۵ مسئله بحرانی** (بحرانی): نشت کلید Gemini در فرانت، ErrorBoundary بیش از حد درشت با `localStorage.clear()`، نبود aria-label روی دکمه‌های آیکن‌محور در Layout، ادعای آفلاین PWA بدون fallback واقعی برای API، نبود احترام به `prefers-color-scheme`
- **۱۳ مسئله بالا** (high): polling ۱۵ ثانیه‌ای useNoteReminders بدون توقف در تب مخفی، عدم memoization مقدار AppContext، تأخیر مصنوعی Splash، نبود virtualization در SmartTable، ایمپورت سنگین `xlsx` به‌صورت eager، نبود preload فونت Vazirmatn، استفاده گسترده از `alert()`، نبود keyboard nav منو، `user-scalable=no`، alt‌های غیرتوصیفی، نبود focus trap در مودال‌ها
- **نقاط قوت کلیدی**: lazy loading همه صفحات، manualChunks هوشمند، prefers-reduced-motion، :focus-visible، useDeferredValue برای جستجو، توقف polling در تب مخفی (useUnreadPolling)، 8 تم رنگی با الگوهای SVG، PWA Workbox، فونت محلی، بهینه‌سازی re-render با reqIdRef در useServerTable
گزارش کامل در ادامه:

---

# گزارش تخصصی بررسی فرانت‌اند، UX و کارایی — پروژه رای‌نو (Task ID: 6)

## ۱) خلاصه اجرایی

پروژه رای‌نو یک اپ سازمانی بزرگ با ~63,535 خط TS/TSX، React 18 + Vite 5 + Tailwind 3 + HashRouter است. معماری فرانت‌اند به‌طور کلی **بالغ و مهندسی‌شده** است: code-splitting قوی (تمام صفحات `React.lazy`)، `manualChunks` سفارشی در Vite، Service Worker با Workbox، 8 تم رنگی با الگوهای SVG، ماژول‌های accessibility پایه (`:focus-visible`، `prefers-reduced-motion`) و طراحی RTL-native.

با این حال **۵ مسئله بحرانی** و **۱۳ مسئله high-priority** وجود دارد که برخی آن‌ها (نشت کلید API، ErrorBoundary مخرب، عدم احترام به `prefers-color-scheme`) باید پیش از go-live برطرف شوند. اجرای `alert()` به‌جای toast/modal، نبود focus trap در مودال‌ها، polling ۱۵ ثانیه‌ای بدون توقف در تب مخفی و `user-scalable=no` از نظر UX و دسترس‌پذیری نیازمند بازطراحی هستند.

---

## ۲) نقاط قوت UX / فرانت

| # | مورد | شاهد |
|---|------|------|
| 1 | Code-splitting جامع — همه 50+ صفحه با `React.lazy` | `App.tsx:7-70` |
| 2 | `manualChunks` هوشمند: vendor-charts، vendor-xlsx، vendor-icons، vendor-ai، admin، report-design، shift-report | `vite.config.ts:96-114` |
| 3 | Suspense با `PageLoader` یکدست | `App.tsx:72-77, 139` |
| 4 | `prefers-reduced-motion` برای احترام به ترجیح کاربر | `index.css:386-395` |
| 5 | `:focus-visible` سراسری برای دسترس‌پذیری کیبورد | `index.css:379-383` |
| 6 | `useDeferredValue` برای جستجوی جدول (non-blocking typing) | `SmartTable.tsx:93, 375` |
| 7 | `useUnreadPolling` توقف هوشمند polling در تب مخفی | `useUnreadPolling.ts:47-54` |
| 8 | Race-condition guard در `useServerTable` با `reqIdRef` | `useServerTable.ts:99, 113, 132, 139` |
| 9 | جلوگیری از flicker با `hasRowsRef` | `useServerTable.ts:100, 114, 136, 141` |
| 10 | فونت Vazirmatn محلی (بدون CDN) با `font-display: swap` | `index.css:6-12` |
| 11 | 8 تم رنگی با RGB triplet + `<alpha-value>` و الگوهای SVG (data URI، بدون HTTP اضافی) | `config/colorThemes.ts`، `config/themePatterns.ts` |
| 12 | PWA با manifest، maskable icon، `apple-touch-icon`، `theme-color` | `index.html:24-32`، `vite.config.ts:17-58` |
| 13 | ChatAssistant فقط وقتی `user` و `VITE_GEMINI_API_KEY` موجود باشد mount می‌شود (lazy) | `App.tsx:133-137` |
| 14 | `ClockTimePicker` از `createPortal` استفاده می‌کند تا z-index درست باشد | `ClockTimePicker.tsx:245` |
| 15 | `IranianPlateInput` aria-label‌های توصیفی فارسی دارد | `IranianPlateInput.tsx:142, 149, 165, 185, 219, 226, 242, 254` |
| 16 | انیمیشن‌ها در `@layer utilities` متمرکز شده‌اند (fadeIn، slideUp، scaleIn، shake، float، shimmer skeleton) | `index.css:223-355` |
| 17 | `useMasterTableOptions` کش ماژول‌سطح با TTL 30s و pub/sub با listeners | `useMasterTableOptions.ts:5-7, 9-11` |
| 18 | `usePwaInstall` استاندارد (`beforeinstallprompt` + `appinstalled` + standalone check) | `usePwaInstall.ts:8-14, 21-41` |
| 19 | `dynamicReportSubmenu` با lazy import `reportModules` | `Layout.tsx:120-134` |
| 20 | `SmartTable`: تغییر اندازه ستون، drag-reorder، visibility، فیلتر checkbox، جستجوی عمیق، مرتب‌سازی، حالت server-side | `SmartTable.tsx` کلاً |
| 21 | `Layout.tsx` اعلان سراسری، یادآور یادداشت‌ها، تأیید خروج، شناسایی مسیر بازگشت سلسله‌مراتبی | `Layout.tsx:258-315, 416-472, 630-659` |
| 22 | `SplashScreen` با انیمیشن SVG (morph line → triangle، rotate، rhombus stack) | `SplashScreen.tsx:131-204` |
| 23 | `DynamicFormRenderer` بخش‌بندی هوشمند با tone بر اساس نام (`resolveSectionTone`) | `DynamicFormRenderer.tsx:421-428` |
| 24 | CSS variables برای تم (`--color-primary-rgb`، `--theme-header-l1-rgb`) با mix tripet | `utils/colorTheme.ts:36-62` |
| 25 | `useReportFieldOptions` جدول‌های موردنیاز را از فیلدها استخراج و کش می‌کند | `useReportFieldOptions.ts:14-39` |

---

## ۳) مسائل یافته‌شده

### 🔴 بحرانی (Critical)

**C1. نشت کلید Google Gemini در باندل فرانت‌اند**
- شاهد: `components/ChatAssistant.tsx:109` — `const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';`
- سپس `components/ChatAssistant.tsx:115` — `new GoogleGenAI({ apiKey })`
- توضیح: هر متغیری با پیشوند `VITE_` در باندل نهایی قرار می‌گیرد. هر کاربری می‌تواند با DevTools یا باز کردن فایل JS در `dist/assets/` کلید را استخراج کند و از quota سازمان استفاده کند. هماهنگ‌کننده نیز افشای این کلید در `.env` committed را تأیید کرده.
- توصیه: کلید باید در بک‌اند (مثلاً `scripts/local-api-server.mjs` یا یک Edge Function) نگه‌داری شود و فرانت از طریق یک endpoint داخلی (با session) درخواست پاسخ Gemini را بفرستد. در صورت نیاز به دسترسی مستقیم، از Restriction IP/HTTP referrer در Google Cloud Console استفاده شود.

**C2. ErrorBoundary بیش از حد درشت با `localStorage.clear()` مخرب**
- شاهد: `index.tsx:36-98` (یک Boundary کل `<App />`)؛ خط 73 — `localStorage.clear(); window.location.reload();`
- توصیه: (الف) Boundaryهای granular در سطح `<Layout>` و هر `<Route>` قرار گیرند تا باگ یک صفحه کل اپ را نگیرد؛ (ب) به‌جای `localStorage.clear()` فقط کلیدهای مخرب (مثلاً `currentUser` و `lastActivityTime`) پاک شوند؛ ترجیحاً "بازخوانی" و "پاکسازی حافظه" دو دکمه مجزا باشند.

**C3. نبود `aria-label` روی دکمه‌های آیکن‌محور در Layout**
- شاهد: `Layout.tsx:689-691` (دکمه بستن سایدبار موبایل — فقط `<X>` بدون label)، `Layout.tsx:706-712` (دکمه collapse سایدبار — فقط `title`)، `Layout.tsx:910-912` (دکمه hamburger)، `Layout.tsx:914-916` (دکمه بازگشت)، `Layout.tsx:884-892` (دکمه‌های تم و خروج — فقط `title`)
- توضیح: `title` attribute برای screen readerها به‌عنوان نام قابل اعتماد نیست. WCAG 4.1.2 نام‌گذاری همه کنترل‌ها را الزامی می‌کند.
- توصیه: همه دکمه‌های آیکن‌محور باید `aria-label` فارسی داشته باشند.

**C4. ادعای PWA آفلاین بدون fallback واقعی برای API**
- شاهد: `vite.config.ts:44-52` — `runtimeCaching` فقط `NetworkOnly` برای `/rest/`، `/auth/`، `/storage/` تعریف کرده (بدون `options.fallback`)؛ `dev-dist/sw.js` تأیید می‌کند فقط `index.html` precache شده.
- توضیح: `OFFLINE_GUIDE.md` فقط درباره build/serving استاتیک حرف می‌زند، نه درباره دسترسی داده آفلاین. کاربر در حالت آفلاین shell را می‌بیند اما هر کلیک روی منو به API می‌رسد و fail می‌شود — بدون پیام خطای مودال یا صف همگام‌سازی.
- توصیه: (الف) برای endpoint‌های GET read-only با `NetworkFirst` یا `StaleWhileRevalidate` و fallback به صف آفلاین؛ (ب) یک کامپوننت `<OfflineBanner>` سراسری که هنگام `navigator.onLine === false` نمایش داده شود؛ (ج) صف mutation برای POST/PUT در IndexedDB (با `workbox-background-sync`).

**C5. عدم احترام به `prefers-color-scheme`**
- شاهد: `AppContext.tsx:139` — `useState<boolean>(() => cachedUser?.darkMode ?? localStorage.getItem('theme') === 'dark')`؛ جستجوی Grep برای `matchMedia('prefers-color-scheme')` هیچ نتیجه‌ای نداد.
- توصیه: در صورت نبود ترجیح کاربر، با `window.matchMedia('(prefers-color-scheme: dark)').matches` مقدار اولیه تعیین شود.

### 🟠 بالا (High)

**H1. `useNoteReminders` هر ۱۵ ثانیه poll می‌کند و در تب مخفی متوقف نمی‌شود**
- شاهد: `hooks/useNoteReminders.ts:99` — `const reminderInterval = setInterval(checkReminders, 15000);`
- توضیح: برخلاف `useUnreadPolling` که با `visibilitychange` polling را متوقف می‌کند، این hook همیشه فعال است. در موبایل، باتری و CPU زیادی مصرف می‌شود و در fallback آفلاین، خطا هر ۱۵ ثانیه در console لاگ می‌شود.
- توصیه: (الف) فاصله به 60-120s افزایش یابد؛ (ب) با `document.visibilityState` متوقف/راه‌اندازی شود؛ (ج) هنگام بازگشت به تب، یک check فوری انجام شود.

**H2. مقدار `AppContext` غیر memoize — re-render سراسری**
- شاهد: `contexts/AppContext.tsx:734-770` — آبجکت `value` در هر رندر AppProvider بازسازی می‌شود.
- توصیه: با `useMemo` و deps صریح `[user, darkMode, snowMode, colorThemeId, showSplash, autoLogoutModal, effectivePermissions, apiSessionReady, handleLogin, handleLogout, handleUpdateUser, setDarkMode, setSnowMode, setColorThemeId, setAutoLogoutModal, canAccessPathFn, reloadPermissions]` مemoize شود؛ یا Context به AuthContext، ThemeContext، SessionContext شکافته شود.

**H3. Splash با تأخیر مصنوعی و progress bar ناقص**
- شاهد: `AppContext.tsx:586-596` — `setTimeout(... 1800/2800)`؛ `SplashScreen.tsx:14` — `const duration = 6000;` (progress bar هرگز به 100٪ می‌رسد چون splash در 1.8-2.8s بسته می‌شود).
- توصیه: splash بر اساس `apiSessionReady` و آماده‌شدن داده‌های اولیه بسته شود، نه تایمر ثابت. duration نوار پیشرفت با delay واقعی هماهنگ شود.

**H4. نبود virtualization برای لیست‌های بزرگ**
- شاهد: `SmartTable.tsx` (975 خط) — هیچ `react-window`/`react-virtual`/`@tanstack/react-virtual` استفاده نشده. جستجوی Grep برای `virtualiz|react-window|react-virtual` هیچ نتیجه‌ای نداد.
- `useServerTable.ts:77` — `maxRows = 15000` و `SmartTable` صفحه‌بندی کلاینت-side انجام می‌دهد. اگر کاربر page size = 200 انتخاب کند، 200 ردیف با 20 ستون همزمان رندر می‌شود.
- توصیه: virtualization روی tbody یا استفاده از `@tanstack/react-virtual` برای جدول‌هایی که ممکن است >100 ردیف داشته باشند.

**H5. ایمپورت eager پکیج سنگین `xlsx` در `DataPage`**
- شاهد: `components/DataPage.tsx:6` — `import * as XLSX from 'xlsx';` (~1MB)
- توضیح: `DataPage` در بسیاری از صفحات استفاده می‌شود و در باندل مشترک قرار می‌گیرد. اگرچه `vite.config.ts:109` آن را به chunk `vendor-xlsx` جدا می‌کند، اما در مسیر ناوبری اولین صفحه‌ای که از `DataPage` استفاده کند لود می‌شود — حتی اگر کاربر هرگز export نزند.
- توصیه: `const XLSX = await import('xlsx')` داخل `handleDefaultExport` (در `DataPage.tsx:101-111`).

**H6. فونت Vazirmatn preload نمی‌شود**
- شاهد: `index.html` (39 خط) — هیچ `<link rel="preload" as="font">` وجود ندارد. جستجوی Grep تأیید کرد فقط `font-display: swap` در `index.css:10` وجود دارد.
- توصیه: `<link rel="preload" as="font" type="font/woff2" href="/fonts/Vazirmatn-wght.woff2" crossorigin>` به `<head>` اضافه شود (با `crossorigin` الزامی).

**H7. استفاده گسترده از `alert()` برای feedback کاربر**
- شاهد: `utils/feedback.ts:5` — `alert(message)`؛ جستجوی Grep بیش از 60 مورد `alert(` در کد داشتیم — از جمله `utils/validateDynamicForm.ts` که در یک حلقه چندین alert پشت سر هم می‌زند (خط 46، 52، 56، 60، 74، 81، 91، 95، 103، 112، 116، 132).
- توضیح: alert بلاک‌کننده است، طراحی اپ را ندارد، و روی موبایل تجربه بدی‌ است.
- توصیه: یک سیستم Toast سراسری (مثلاً `react-hot-toast` یا custom) و برای validation، inline error per-field با `aria-invalid` و `aria-describedby`.

**H8. نبود keyboard navigation در منوی اصلی**
- شاهد: `Layout.tsx:762-808` — دکمه‌های منو `<button>` هستند (خوب)، اما: (الف) `aria-expanded` روی دکمه‌های دارای submenu نیست؛ (ب) navigation با کلیدهای Arrow Up/Down/Left/Right پشتیبانی نمی‌شود؛ (ج) Escape زیرمنو را نمی‌بندد؛ (د) tooltip سایدبار collapse‌شده (`Layout.tsx:802-807`) فقط `:hover` است و در focus کیبورد نمایش داده نمی‌شود.
- توصیه: الگوی WAI-ARIA MenuButton / Menu برای submenuها؛ `aria-expanded={isExpanded}`؛ `onKeyDown` برای Arrow/Escape.

**H9. `user-scalable=no` در viewport — نقض WCAG 1.4.4**
- شاهد: `index.html:5` — `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />`
- توضیح: کاربران کم‌بینا نمی‌توانند zoom کنند.
- توصیه: `content="width=device-width, initial-scale=1.0"` کافی است؛ `maximum-scale` و `user-scalable=no` حذف شوند.

**H10. alt‌های غیرتوصیفی برای تصاویر**
- شاهد: `Layout.tsx:729` (`alt="User"`)، `Logo.tsx:27` (`alt="Company Logo"`)، `features/inspection/components/Navbar.tsx:23` (`alt="Avatar"`)، `pages/admin/AdminForms.tsx:277, 643` (`alt="Profile"`)، `pages/system/SystemConfig.tsx:328` (`alt="Logo"`)، `pages/reports/ShiftHandoverReport.tsx:243` (`alt="Admin"`)، `pages/reports/ReportTemplateDesign.tsx:1101, 1105, 1196`
- توضیح: کلمات انگلیسی generic در UI فارسی، و برای تصاویر تزئینی باید `alt=""` باشد.
- توصیه: فارسی (`alt="تصویر کاربر"`) یا برای تصاویر تزئینی `alt=""` و `aria-hidden`.

**H11. نبود focus trap در مودال‌ها**
- شاهد: `FeedbackModal.tsx`، `ConfirmModal.tsx`، مودال‌های داخل `Layout.tsx` (اعلان، یادآوری، خروج، auto-logout) — هیچکدام focus را در مودال محدود نمی‌کنند و focus را به trigger برنمی‌گردانند.
- توضیح: Tab می‌تواند از مودال خارج شود و به محتوای زیرین برسد. نقض WCAG 2.4.3.
- توصیه: یک hook `useFocusTrap` سراسری + `initialFocus` روی دکمه اصلی + `restoreFocus` هنگام بستن. کتابخانه‌های سبکی مثل `focus-trap-react` یا پیاده‌سازی دستی.

**H12. auto-logout بدون هشدار قبلی و countdown**
- شاهد: `App.tsx:110-132` — مودال پس از logout نمایش داده می‌شود. `AppContext.tsx:131` — `inactivityLimit = 300000` (5 دقیقه پیش‌فرض).
- توصیه: 60 ثانیه قبل از logout یک modal با countdown و دکمه "ادامه نشست" نمایش داده شود. مقدار 5 دقیقه برای اپ سازمانی کوتاه است؛ پیشنهاد 15 دقیقه.

**H13. نوشتن `localStorage.setItem('lastActivityTime', ...)` در هر mousemove**
- شاهد: `AppContext.tsx:600-610` (`resetInactivityTimer`) و `AppContext.tsx:614-634` — listener‌های `mousemove`، `keydown`، `scroll`، `touchstart` همگی به `resetInactivityTimer` وصل‌اند که در هر فراخوانی `localStorage.setItem` می‌زند.
- توضیح: `mousemove` در یک صفحه فعال می‌تواند ده‌ها بار در ثانیه fire شود → نوشتن همزمان localStorage در each event = عملیات I/O سنگین.
- توصیه: throttle با 30 ثانیه (فقط اگر آخرین write > 30s پیش بود، دوباره بنویس)؛ و `lastActivityTime` را به‌جای localStorage در `sessionStorage` یا یک ref نگه‌داری کنید.

### 🟡 متوسط (Medium)

**M1. `ChatAssistant` قبل از هر پیام، context کامل را از Supabase fetch می‌کند**
- شاهد: `ChatAssistant.tsx:29-97` — `collectSystemContext()` هر بار 20 work order + 10 part request از `cartable_items` می‌گیرد و `JSON.stringify` می‌کند.
- توصیه: context یک‌بار در session ساخته و با TTL 60s کش شود؛ یا فقط هنگام تغییر داده‌ها refresh شود.

**M2. نام مدل Gemini `gemini-3-flash-preview` اشتباه است**
- شاهد: `ChatAssistant.tsx:122` — `model: 'gemini-3-flash-preview'`
- توضیح: این مدل در Google AI وجود ندارد (مدل‌های واقعی: `gemini-1.5-flash`، `gemini-2.0-flash-exp`، `gemini-2.5-flash`). احتمالاً typo است؛ چت در runtime fail می‌شود.
- توصیه: اصلاح به `gemini-2.5-flash` یا `gemini-1.5-flash`، با fallback.

**M3. Prompt template با SQL hardcoded در system instruction**
- شاهد: `ChatAssistant.tsx:91` — "When user asks for 'کوئری بررسی نشست کاربری' or 'کوئری دیتابیس' provide: SELECT id, org_name, session_timeout_minutes ..."
- توصیه: این backdoor برنامه‌ریزی‌شده را به یک intent handler صریح تبدیل کنید؛ یا حذف و اجازه دهید مدل از روی داده‌ها پاسخ دهد.

**M4. dynamic import داخل callback polling در useUnreadPolling**
- شاهد: `useUnreadPolling.ts:19-20` — `await import('../services/messaging')` و `await import('../services/cartableQueries')` داخل `checkUpdates`.
- توصیه: hoist به بالای effect یا به یک module-scope lazy؛ Vite آنها را در chunk جدا می‌گذارد اما هر 60s یک `import()` call اضافی است.

**M5. `SmartTable.getDeepValues` بازگشتی در هر filter pass**
- شاهد: `SmartTable.tsx:329-348`، استفاده در `SmartTable.tsx:377` — `res.filter(item => getDeepValues(item).toLowerCase().includes(lowerTerm))`.
- توصیه: یکبار per row رشته جستجوی pre-index شده بسازید (در `useMemo` وابسته به `data`) و سپس filter روی آن.

**M6. MatrixCellInput با SQL خام**
- شاهد: `MatrixCellInput.tsx:29` — `fetchMatrixCellCustomSql(src.sql)`. SQL از فرم schema خوانده می‌شود (admin-controlled) اما سمت سرور باید READ-ONLY و timeout داشته باشد.
- توصیه: در API endpoint، فقط `SELECT` بدون `;` مجاز باشد؛ با `pg_hint` یا `statement_timeout` محدود شود.

**M7. `useServerTable` صفحه‌بندی سرور-side جعلی**
- شاهد: `useServerTable.ts:129` — `q = q.limit(maxRowsRef.current)` (15000)؛ سپس `SmartTable` slice کلاینت-side انجام می‌دهد. `total: rows.length`، `pageSize: rows.length || 10`.
- توصیه: صفحه‌بندی واقعی با `range(from, to)` و `count: 'exact'` در API.

**M8. `vite.config.ts` `chunkSizeWarningLimit: 1600` بدون visualizer**
- شاهد: `vite.config.ts:90`
- توصیه: `rollup-plugin-visualizer` اضافه شود تا رگرشن اندازه chunk قابل ردیابی باشد.

**M9. Splash duration داخلی با delay بستن splash ناهماهنگ**
- شاهد: `SplashScreen.tsx:14` (`duration = 6000`) در مقابل `AppContext.tsx:590-593` (1800/2800). نوار پیشرفت همیشه قبل از 100% unmount می‌شود.
- توصیه: duration از prop گرفته شود و یا progress به‌صورت logarithmic نزدیک به 100% بماند.

**M10. Reports.tsx الگوی متفاوت از سایر صفحات (SmartTable/DataPage)**
- شاهد: `pages/reports/Reports.tsx` (836 خط) — جدول سفارشی با recharts، نه `SmartTable`. 
- توصیه: هماهنگ‌سازی با `SmartTable` و `DataPage` برای UX یکدست.

**M11. Reports.tsx useEffect با dependency ناقص**
- شاهد: `Reports.tsx:139-155` — `useEffect(... [selectedSource])` اما `loadData` و `sourceDefinitions` و `numericColumns` در closure استفاده شده‌اند؛ ESLint exhaustive-deps flag می‌زند.
- توصیه: یا `loadData` را داخل effect قرار دهید یا با `useCallback` memoize کنید.

**M12. Reports.tsx هنگام تغییر source، `currentPage` را reset نمی‌کند**
- شاهد: `Reports.tsx:139-155` — `setSortConfig(null)` دارد اما `setCurrentPage(1)` ندارد.
- توصیه: `setCurrentPage(1)` اضافه شود.

**M13. fetchSessionTimeout هر 120s بدون توقف در تب مخفی**
- شاهد: `AppContext.tsx:486` — `setInterval(fetchSessionTimeout, 120000)`.
- توصیه: شبیه `useUnreadPolling`، با visibilitychange متوقف/راه‌اندازی شود.

**M14. لمس دکمه موبایل back در Dashboard با history.pushState**
- شاهد: `Layout.tsx:211-228` — `window.history.pushState(null, '', window.location.href)` برای capture دکمه back موبایل و نمایش مودال خروج.
- توصیه: این الگو در PWA standalone منطقی است اما در مرورگر وب hostile است؛ با `window.matchMedia('(display-mode: standalone)')` گارد شود.

**M15. Layout با استفاده هم‌زمان از props و context (دو منبع حقیقت)**
- شاهد: `Layout.tsx:37, 58` — `Layout` هم `user`, `darkMode`, `toggleDarkMode` را از props می‌گیرد و هم `useApp()` را صدا می‌زند.
- توصیه: یکی انتخاب شود (ترجیحاً همه از context).

**M16. ChatAssistant موقعیت `fixed bottom-6 left-6` بدون collision detection**
- شاهد: `ChatAssistant.tsx:166`. ممکن است با PwaInstallButton (که `top-4 left-4` در Login است) یا سایر UIهای floating همپوشانی کند.
- توصیه: `bottom-6` کافی است، اما بررسی کنید در صفحاتی که toast نمایش داده می‌شود همپوشانی نکند.

**M17. Dashboard در هر mount، تمام داده‌ها را بدون کش fetch می‌کند**
- شاهد: `Dashboard.tsx:140-250` — بدون SWR/React Query، بدون memoization نتایج.
- توصیه: SWR یا React Query با `staleTime: 60_000` معرفی شود.

**M18. `useReportFieldOptions` ممکن است باعث re-render زنجیره‌ای شود**
- شاهد: `useReportFieldOptions.ts:41-56` — `useMemo` با dep `fields` (آبجکت آرایه). اگر parent آرایه را در هر رندر بازسازی کند، useMemo invalidate می‌شود.
- توصیه: parent باید `fields` را با `useMemo` پایدار کند.

**M19. `useMasterTableOptions` TTL 30s برای داده master کم است**
- شاهد: `useMasterTableOptions.ts:4` — `CACHE_TTL_MS = 30_000`. برای داده‌هایی مثل لیست واحدها، تجهیزات، کدها که به‌ندرت تغییر می‌کنند، 5-10 دقیقه مناسب‌تر است.
- توصیه: TTL را به 300_000 (5 دقیقه) افزایش دهید و با invalidate روی `master-data-changed` به‌روزرسانی کنید.

**M20. `dynamicReportSubmenu` در هر `report-modules-changed` از نو load می‌شود**
- شاهد: `Layout.tsx:136-147` — `handleChange` به `loadReportSubmenu` وصل است؛ اگر رویداد چندبار fire شود، چندبار fetch انجام می‌شود.
- توصیه: debounce یا inflight promise.

### 🟢 پایین (Low)

**L1. `manifest.json` در `public/` اضافی است** — `vite.config.ts` manifest خود را تولید می‌کند و `index.html:27` به `/manifest.webmanifest` لینک می‌دهد. فایل `public/manifest.json` استفاده نمی‌شود.

**L2. inline script در `index.html` برای GitHub Pages redirect** (`index.html:7-23`) — در همه deployment‌ها اجرا می‌شود. کوچک اما می‌تواند شرطی شود.

**L3. `postcss.config.js` بدون cssnano** — Vite از esbuild برای minify استفاده می‌کند اما cssnano برای CSS حرفه‌ای‌تر است.

**L4. `Layout.tsx` `handleBack` با `window.dispatchEvent` به صفحات signal می‌فرستد** (`Layout.tsx:449, 454, 459, 463, 467`) — coupling ضمنی، سخت برای تست.

**L5. `setTimeout` در Login.tsx بدون cleanup** (`Login.tsx:161`) — اگر کاربر در 1.5s navigate کند، setState روی unmounted رخ می‌دهد.

**L6. `tailwind.config.js` بدون `safelist`** — اگر class رنگی به‌صورت dynamic از سرور ساخته شود، purge می‌شود. باید با `safelist` پشتیبانی شود یا از inline style استفاده شود.

**L7. `tsconfig.json` بررسی نشد** — `strict: true` تأیید شود.

**L8. `Reports.tsx` `RefreshCcw` import شده اما کاربردش نامشخص است** — ممکن است unused باشد.

**L9. `ThemeAppPreview` eager import شده** (`components/ThemeAppPreview.tsx`) — فقط در Settings استفاده می‌شود، می‌تواند lazy باشد.

**L10. نبود skeleton loader در صفحات** — کلاس `.skeleton` در `index.css:336-354` تعریف شده اما فقط در `features/inspection/components/AnalyticsDashboard.tsx:139-141` استفاده می‌شود. SmartTable از spinner یکدست استفاده می‌کند (`SmartTable.tsx:828-836`).

**L11. empty state‌ها فقط متن هستند** — `"موردی یافت نشد."` بدون illustration.

**L12. `PwaInstallButton` در همه صفحات header نمایش داده می‌شود** (`Layout.tsx:924`) — در iOS Safari هرگز ظاهر نمی‌شود چون `beforeinstallprompt` پشتیبانی نمی‌شود.

**L13. tooltip‌های سایدبار collapse‌شده فقط با `:hover`** (`Layout.tsx:802-807`) — `opacity-0 group-hover:opacity-100` در focus کیبورد نمایش داده نمی‌شود.

**L14. `document.documentElement.dir === 'rtl'` در هر رندر خوانده می‌شود** (`SmartTable.tsx:788`، `ClockTimePicker.tsx:30`) — می‌توان یک‌بار در module scope کش کرد.

**L15. RTL plugin در Tailwind فعال نیست** — `tailwind.config.js:32` — `plugins: []`. اکثر کلاس‌های `pr-`, `pl-`, `mr-`, `ml-`, `left-0`, `right-0` فیزیکی هستند. در UI که از ابتدا RTL-native طراحی شده این قابل قبول است، اما برای پشتیبانی LTR در آینده مشکل ایجاد می‌کند. توصیه: `tailwindcss-rtl` یا مهاجرت به logical properties (`ps-`, `pe-`, `ms-`, `me-`, `start-0`, `end-0`).

**L16. Suspense fallback برای ChatAssistant `null` است** (`App.tsx:134`) — بدون loader.

---

## ۴) توصیه‌های مشخص برای بهبود کارایی و UX

### کارایی (Performance)
1. **Virtualization جدول‌ها**: `@tanstack/react-virtual` روی tbody در `SmartTable` برای صفحات با پتانسیل >100 ردیف.
2. **ایمن‌سازی AppContext**: تقسیم به `AuthContext`, `ThemeContext`, `SessionContext` یا حداقل `useMemo` روی مقدار.
3. ** Throttle فعالیت کاربر**: در `resetInactivityTimer`، `lastActivityTime` را در `sessionStorage` با throttle 30s بنویسید.
4. **Preload فونت Vazirmatn**: `<link rel="preload" as="font" type="font/woff2" href="/fonts/Vazirmatn-wght.woff2" crossorigin>` در `<head>`.
5. **Dynamic import پکیج‌های سنگین**: `xlsx`, `html2pdf.js`, `recharts` (در صفحاتی که فقط گاهی استفاده می‌شوند). `DataPage.tsx:6` باید `await import('xlsx')` شود.
6. **Bundle visualizer**: `rollup-plugin-visualizer` در `vite.config.ts`.
7. **صفحه‌بندی واقعی سرور-side** در `useServerTable` با `range(from, to)` + `count: 'exact'`.
8. **بهینه‌سازی deep search**: در `SmartTable`، رشته جستجوی pre-index در `useMemo` بسازید.
9. **پایان polling در تب مخفی**: `useNoteReminders` و `fetchSessionTimeout` باید با `visibilitychange` متوقف شوند.
10. **SWR/React Query** برای کش داده‌های Dashboard و صفحات پرترافیک.

### UX / کاربرپسندی
1. **جایگزینی `alert()` با Toast**: یک سیستم Toast سراسری (مثلاً `react-hot-toast`) + inline error per-field.
2. **auto-logout countdown**: 60s قبل از logout، مودال با countdown و دکمه "ادامه نشست".
3. **Focus trap در همه مودال‌ها**: hook `useFocusTrap` + `restoreFocus`.
4. **Skeleton loader**: جایگزین کردن spinner یکدست با skeleton شبیه‌ساختار جدول.
5. **Keyboard navigation منو**: `aria-expanded`، Arrow keys، Escape.
6. **Empty state‌های مصور**: illustration + CTA.
7. **حذف `user-scalable=no`** و `maximum-scale=1.0` از viewport.
8. **احترام به `prefers-color-scheme`** در اولین visit.
9. **بستن Splash بر اساس آماده‌شدن داده، نه تایمر ثابت.**
10. **PWA آفلاین واقعی**: `OfflineBanner`، Background Sync برای mutation، NetworkFirst برای read-only GETها.

### دسترس‌پذیری (a11y)
1. افزودن `aria-label` فارسی به همه دکمه‌های آیکن‌محور در `Layout`.
2. تصحیح `alt` تصاویر (فارسی یا `alt=""` برای تزئینی).
3. `role="dialog"`, `aria-modal="true"`, `aria-labelledby` در همه مودال‌ها (برخی دارند، برخی نه).
4. `aria-expanded` روی دکمه‌های submenu.
5. Focus-visible state واضح‌تر در حالت کیبورد.
6. کنتراست رنگ‌ها را در تم‌های مختلف (به‌ویژه sunset و teal) با ابزار axe DevTools بررسی کنید.

### RTL
1. مهاجرت تدریجی به logical properties (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`) یا فعال‌سازی `tailwindcss-rtl`.
2. cache کردن `document.documentElement.dir` یک‌بار در module scope.

### PWA
1. افزودن fallback آفلاین (صفحه "شما آفلاین هستید") به Workbox runtimeCaching.
2. `workbox-background-sync` برای mutation‌های صف‌شده.
3. حذف `public/manifest.json` اضافی (VitePWA خودش تولید می‌کند).

### State Management
1. تقسیم `AppContext` (789 خط) به contexts کوچک‌تر.
2. معرفی SWR یا React Query برای data fetching و کش.
3. بررسی `useReducer` برای logic پیچیده login/logout/preferences.

### Error Boundary
1. Boundaryهای granular در سطح Route و Layout.
2. حذف `localStorage.clear()` مخرب؛ فقط کلیدهای session پاک شود.

### ChatAssistant
1. انتقال کلید Gemini به بک‌اند (API endpoint داخلی).
2. اصلاح نام مدل به `gemini-2.5-flash` یا `gemini-1.5-flash`.
3. کش context برای session با TTL 60s.
4. افزودن rate limiting (debounce 1s روی ارسال).

---

## ۵) جمع‌بندی

پروژه رای‌نو در ابعاد مختلف (کارایی پایه، PWA، تم‌بندی، RTL-native، lazy loading) پایه قوی دارد. اما مسائل بحرانی **C1 (نشت کلید Gemini)**، **C2 (ErrorBoundary مخرب)** و **C5 (نبود prefers-color-scheme)** باید پیش از production برطرف شوند. مسائل high-priority مانند **H1 (polling 15s)**، **H2 (AppContext غیر memoize)**، **H7 (alert گسترده)** و **H11 (نبود focus trap)** تأثیر مستقیم بر UX و کارایی دارند و در اولین sprint بعد از go-live باید آدرس شوند.

هیچ کدی تغییر نکرد — این گزارش فقط تحلیل و تحقیق است.

---
Task ID: 4
Agent: code-quality-reviewer
Task: بررسی دقیق تمیزی کد، الگوها، تکرار، تایپ‌اسکریپت، error handling، naming و خوانایی پروژه رای‌نو

Work Log:
- خواندن `tsconfig.json`، `eslint.config.js`، `package.json`، `vite.config.ts` برای درک تنظیمات پروژه
- جستجوی سراسری الگوهای code-smell با Grep (`any`، `as any`، `console.*`، `alert(`، `eslint-disable`، `@ts-ignore`، `@deprecated`، `dangerouslySetInnerHTML`، `new Function(`، `process.env.*`)
- محاسبه متریک‌های کمی: 251 فایل TS/TSX، 63,535 LOC کل، 36 فایل ≥500 خط (god files)
- مطالعه god file ها: `ReportTemplateDesign.tsx` (2268)، `useAdminLogic.ts` (1802)، `ReportsDashboard.tsx` (1831)، `ProductionReportTabs.tsx` (1790)، `DynamicFormRenderer.tsx` (1226)، `SmartTable.tsx` (974)، `WorkflowFlowCanvas.tsx` (968)، `Layout.tsx` (936)، `services/reportTemplates.ts` (886)، `contexts/AppContext.tsx` (789)
- مطالعه utils ها: `formatDbError.ts`، `feedback.ts`، `validateDynamicForm.ts`، `validateDesignJson.ts`، `utils/index.ts`
- مطالعه services ها: `auth.ts`، `masterData.ts`، `dynamicReports.ts`، `accessControl.ts`، `messaging.ts`، `reportTemplates.ts`
- بررسی تکرار: `Logo.tsx` در دو مسیر، `SnowEffect.tsx` در دو مسیر، `safeParse` در 7 فایل، `PAGE_SIZE=1000` در 2 فایل، کلاینت API موازی (`apiClient.ts` + `lib/rayApi/` + `features/inspection/services/supabaseClient.ts`)
- بررسی auth موازی: `services/auth.ts` (bcrypt+JWT) در مقابل `features/inspection/services/supabase/auth.ts` (مقایسه plaintext پسورد)
- بررسی الگوی تکراری در صفحات گزارش: `HSEReport.tsx`، `ScaleReport.tsx` (الگوی LIST/NEW + fetchReports + handleDelete تکراری)
- بررسی تست‌ها: تنها 2 فایل `.test.ts` در کل پروژه

Stage Summary:
- گزارش کامل در پایین همین فایل (به‌صورت بخش فارسی ساختاریافته)

# گزارش کیفیت کد — پروژه رای‌نو (NewRay)

## خلاصه اجرایی
پروژه رای‌نو یک اپ سازمانی بزرگ (CMMS/EAM) با 251 فایل TypeScript/TSX و حدود 63,500 خط کد است. معماری لایه‌بندی (services / components / pages / utils / hooks / contexts) رعایت شده و تلاش برای جداسازی ماژول بازرسی (`features/inspection`) به‌عنوان یک ماژول مستقل دیده می‌شود. اما کیفیت کد در ابعاد مختلفی آسیب‌دیده است: **TS strict mode خاموش**، **ESLint تقریباً تمام قوانین بحرانی را غیرفعال کرده**، **1059 استفاده از `any`**، **238 استفاده از `alert()` به‌عنوان مکانیزم اصلی feedback کاربر**، **god file هایی تا 2268 خط با چندین مسئولیت**، **تکرار شدید منطق (safeParse در 7 فایل، دو پیاده‌سازی موازی Logo و SnowEffect، دو لایه auth متفاوت، دو کلاینت API موازی)**، **استفاده از `new Function()` (eval) در services/reportTemplates.ts** که خطر تزریق کد ایجاد می‌کند، و **مقایسه plaintext پسورد در ماژول بازرسی**. تنها ۲ فایل تست وجود دارد. توصیه می‌شود قبل از افزودن feature جدید، یک موج refactor ساختاری انجام شود.

## متریک‌های کمی
| متریک | مقدار | توضیح |
|---|---|---|
| کل فایل‌های TS/TSX | 251 | بدون احتساب dev-dist/node_modules |
| کل LOC | 63,535 | میانگین 253 خط/فایل |
| فایل‌های ≥500 خط (god files) | 36 | 14% فایل‌ها، 52% کل LOC، میانگین 917 خط |
| بزرگ‌ترین فایل | `pages/reports/ReportTemplateDesign.tsx` | 2268 خط |
| استفاده از `any` | **1059 در 92 فایل** | حدود 1 مورد به ازای هر 60 خط |
| `as any` (type bypass) | 84 در 21 فایل | |
| `console.log/error/warn/info` | 128 در 59 فایل | در production باقی‌مانده |
| `alert(...)` به‌عنوان feedback | **238 در 54 فایل** | UX بسیار ضعیف |
| `eslint-disable-next-line` | 9 (4 تا برای any، 5 تا برای exhaustive-deps) | exhaustive-deps از قبل global off است |
| `@ts-ignore`/`@ts-expect-error` | 0 | (تنها در dev-dist workbox وجود دارد) |
| `dangerouslySetInnerHTML` | 0 | ✓ |
| `@deprecated` marker | 19 | نشانگر legacy shim های متعدد |
| `new Function(...)` (eval) | 1 | `services/reportTemplates.ts:304` |
| فایل‌های تست | 2 (`backendMode.test.ts`، `exportService.test.ts`) | کمتر از 1% پوشش |

## نقاط قوت کیفیت کد
1. **معماری لایه‌بندی منسجم**: `services/` (دسترسی داده) + `utils/` (توابع خالص) + `components/` (UI) + `pages/` (route-level) + `contexts/` (state) + `hooks/` + `config/` + `routes/guards.tsx`. تقسیم‌بندی شفاف است.
2. **پیاده‌سازی `RayApiClient` و `QueryBuilder` در `lib/rayApi/client.ts`** که Supabase-js-like API را روی HTTP ساده شبیه‌سازی می‌کند: تایپ generic `<T>`، fluent builder، throttling via `then()`، هندل 401 با `CustomEvent`. کیفیت کد این فایل بالا است.
3. **`utils/validateDesignJson.ts`** نمونه خوبی از type-guard (`isObject`، `isNonEmptyString`)، کلاس خطای اختصاصی، و پیام‌های فارسی خوانا.
4. **`utils/formatDbError.ts`** تمرکز تولید پیام خطای فارسی برای خطاهای شبکه/دیتابیس را در یک نقطه جمع کرده (هرچند در کل پروژه استفاده یکنواخت نشده).
5. **code-splitting دستی در `vite.config.ts`** با `manualChunks` برای `vendor-charts`, `vendor-xlsx`, `vendor-icons`, `admin`, `report-design` و غیره — نشانه آگاهی از اندازه bundle.
6. **lazy-loading تمام route ها** در `App.tsx` با `React.lazy` + `Suspense`.
7. **JSDoc فارسی** در بسیاری از سرویس‌ها (`services/auth.ts`، `services/accessControl.ts`، `services/reportTemplates.ts`) برای توابع public.
8. **مدیریت session**: کلاینت API توکن را از طریق `x-session-token` header می‌فرستد و در 401 با `window.dispatchEvent('api-unauthorized')` کل اپ را از لاگین خارج می‌کند — الگوی یکپارچه.
9. **`tsconfig.json` از `paths` برای alias `@/*` و `@inspection/*` استفاده می‌کند** که import های تمیز می‌سازد.
10. **`react-hooks/exhaustive-deps` به‌صورت global خاموش شده ولی 5 کامنت `eslint-disable-next-line` در فایل‌های مهم (ReportTemplateDesign، ReportFormDesign، AdminPanel، WorkflowFlowCanvas، WorkflowDesigner) هنوز باقی است** که نشان می‌دهد توسعه‌دهنده آگاه بوده قصد اجرای افکت یک‌باره ("deep link once") داشته، اما توضیح کافی به کامنت داده نشده (فقط در دو مورد یادداشت "deep link once" هست).

## مشکلات دسته‌بندی‌شده

### 🔴 بحرانی (Critical)

1. **`new Function()` (eval) در `services/reportTemplates.ts:304`**:
   ```ts
   const fn = new Function(...keys, `return (${expr});`);
   return fn(...values);
   ```
   در `evaluateTemplateExpression`. این تابع از expression های قالب گزارش (که در `ReportTemplateDesign.tsx` توسط کاربر طراحی و در `report_templates.elements[].props.calculatedFields[].expression` ذخیره می‌شود) کد JavaScript می‌سازد و اجرا می‌کند. هر کاربری که بتواند قالب گزارش را ذخیره کند، می‌تواند در مرورگر همه کاربرانی که گزارش را می‌بینند، JS دلخواه اجرا کند (XSS در سطح expression). نیاز به sandbox یا allowlist توابع.

2. **مقایسه plaintext پسورد در `features/inspection/services/supabase/auth.ts:27`**:
   ```ts
   const isValid = currentDbPassword
     ? currentDbPassword === passwordInput
     : defaultPassword === passwordInput;
   ```
   ماژول بازرسی پسورد را به‌صورت plaintext در جدول `defined_users.password` می‌خواند و با ورودی مقایسه می‌کند. در مقابل `services/auth.ts` از bcrypt + JWT session استفاده می‌کند. این دو لایه auth موازی، ناسازگار و خطرناک‌اند. همچنین `getClientIP()` به `https://api.ipify.org` تماس خارجی می‌گیرد که برای محیط enterprise داخل‌شبکه‌ای نامناسب است.

3. **`process.env.API_KEY` در `features/inspection/services/geminiService.ts:11`**:
   ```ts
   const apiKey = process.env.API_KEY;
   ```
   این یک اپ Vite کلاینت‌ساید است؛ `process.env.*` در browser تعریف نشده (مگر با `define` در `vite.config.ts` که وجود ندارد). نتیجه: `getGeminiClient()` همیشه `null` برمی‌گرداند و کل قابلیت AI در `geminiService.ts` به silent fallback (`getFallbackChecklist`) ختم می‌شود. یعنی **AI features در production عملاً dead code هستند** و حتی اگر درست هم پیاده می‌شد، کلید API در bundle کلاینت افشا می‌شد (هماکنون Google API Key در فایل‌های env لو رفته طبق کشف coordinator).

4. **TS strict mode خاموش + ESLint تقریباً ناکارآ**:
   - `tsconfig.json` هیچکدام از `strict`, `noImplicitAny`, `strictNullChecks`, `noUnusedLocals`, `noImplicitReturns`, `noFallthroughCasesInSwitch` را فعال نکرده.
   - `eslint.config.js` این قوانین را صریحاً `off` کرده: `@typescript-eslint/no-explicit-any`, `no-unused-vars`, `ban-ts-comment`, `no-empty`, `prefer-const`, `no-prototype-builtins`, `no-case-declarations`, `no-constant-binary-expression`, و `react-hooks/exhaustive-deps`. حتی `lint --max-warnings 200` هم در `package.json` تحمل 200 warning دارد. نتیجه: هیچ گیت کیفیتی روی کیفیت تایپ و الگوی کد وجود ندارد.

### 🟠 بالا (High)

5. **238 استفاده از `alert()` به‌عنوان مکانیزم feedback کاربر** در 54 فایل. مهم‌ترین گناهکاران:
   - `utils/validateDynamicForm.ts` (12 alert در یک تابع validation)
   - `pages/reports/ReportFormDesign.tsx` (13)، `pages/reports/DynamicReportRuntime.tsx` (16)، `pages/admin/useAdminLogic.ts` (7)، `pages/system/SystemConfig.tsx` (9)، `pages/workflow/ProcessFormDesign.tsx` (8)
   - `utils/feedback.ts:5`: `showSaveSuccess` هم `alert(message)` است — یعنی هر کسی که از این utility استفاده کند، UX مسدودکننده دارد.
   - `alert()` در مرورگر main thread را block می‌کند، در RTL Persian font بد رندر می‌شود، در PWA روی iOS مشکل دارد، و برای inline validation (مثل تایید حذف) جایز نیست.

6. **God file: `pages/reports/ReportTemplateDesign.tsx` (2268 خط)**:
   - تعریف کامل یک Report Builder با drag/resize/multi-band canvas، تمام آیکون‌های lucide inline (15+ import)، type definitions، state management، event handlers، چارت‌های recharts، و export logic در یک فایل.
   - باید شکسته شود به: `ReportTemplateDesign.types.ts`، `ReportTemplateDesign.constants.ts`، `useTemplateDesigner` (state+logic)، `useDragInteraction`، `ElementRenderer`، `BandPanel`، `Toolbar`، `PropertiesPanel`.

7. **God hook: `pages/admin/useAdminLogic.ts` (1802 خط)**:
   - در یک هوک: fetchData برای 16+ جدول، dropdown state (10 جدول)، import/export xlsx با ExcelJS و XLSX همزمان، batch insert/update با retry، bulk delete، reset password، header-map resolution، VLOOKUP formula injection در export.
   - 124 مورد `any` در این یک فایل!
   - باید شکسته شود به: `useAdminData`, `useAdminDropdowns`, `useAdminImport`, `useAdminExport`, `useAdminProfiles`.

8. **تکرار شدید `safeParse` در 7 فایل**:
   ```
   services/workflowDefinitions.ts:26
   services/reportTemplates.ts:143
   services/reportModules.ts:97
   services/processModules.ts:32
   services/dynamicReports.ts:16
   pages/system/DataEntryToolSettings.tsx:22
   pages/admin/useAdminLogic.ts:80
   ```
   پیاده‌سازی همه یکسان است (`JSON.parse + catch + fallback`). باید به `utils/safeJsonParse.ts` منتقل شود. همچنین `PAGE_SIZE = 1000` در `services/masterData.ts:3` و `pages/admin/useAdminLogic.ts:413` تکرار شده و باید `constants/pagination.ts` شود.

9. **دو پیاده‌سازی موازی Logo و SnowEffect**:
   - `components/Logo.tsx` (34 خط، تصویر `logo.svg` از `BASE_URL` + fallback) در مقابل `features/inspection/components/Logo.tsx` (76 خط، `CompanyLogo` و `AnimatedCompanyLogo` با SVG inline و انیمیشن CSS keyframes).
   - `components/SnowEffect.tsx` (56 خط، 40 دانه state-based با inline style) در مقابل `features/inspection/components/SnowEffect.tsx` (55 خط، 50 دانه Unicode `❄` با `<style>` tag و nth-child). دو نسخه کاملاً متفاوت از یک مفهوم.
   - باید یک نسخه canonical در `components/` نگه داشته شود و `features/inspection` فقط re-export کند.

10. **دو کلاینت API موازی**:
    - `apiClient.ts` → `lib/rayApi/client.ts` (`RayApiClient` + `QueryBuilder` + `RpcBuilder` + `StorageClient`): پیاده‌سازی اصلی، 339 خط.
    - `features/inspection/services/supabase/client.ts` (9 خط): فقط `export const supabase = api;` برای legacy compat.
    - `features/inspection/services/supabaseClient.ts` (632 خط): ماژول بازرسی، توابع زیادی دارد که در `services/` اصلی معادل ندارند (`saveInspection`, `getInspectionsOverview`, `getMasterAssets`, `getChecklistForJobCard`). این توابع باید به `services/inspection/` منتقل شوند و به‌جای `supabase` مستقیم از `api` استفاده کنند.

11. **`utils/feedback.ts` ناقص است**:
    ```ts
    export function showSaveSuccess(message = SAVE_SUCCESS_MESSAGE): void {
      if (typeof window !== 'undefined') {
        alert(message);
      }
    }
    ```
    این فایل فقط یک تابع دارد و آن هم `alert()` است. هیچ `showError`, `showWarning`, `toast`, `confirmDialog` تعریف نشده. در نتیجه 54 فایل به‌جای استفاده از `feedback.ts` مستقیماً `alert()` می‌زنند.

12. **`contexts/AppContext.tsx` (789 خط) با formatting عجیب**:
    - تقریباً هر خط کد با یک خط خالی دنبال می‌شود (lines 100-298 به‌وضوح دیده می‌شود). این فایل عملاً 2× اندازه طبیعی خودش است و خواندن آن را سخت می‌کند. به‌نظر می‌رسد یک auto-formatter با تنظیمات اشتباه یا یک عملیات find-and-replace خراب اجرا شده.
    - همچنین محتوای فایل بیش از حد متمرکز است: session validation, inactivity logout, color theme, snow mode, dark mode, splash, permission load, preferences sync — همه در یک Provider. باید شکسته شود به `SessionProvider`, `PreferencesProvider`, `ThemeProviders`.

13. **Silent error swallowing در services**:
    - `services/masterData.ts:39-43`: `catch { return personnelCache.data }` اگر داده کش شده باشد؛ اگر نه `return []`. کاربر نمی‌فهمد fetch شکست خورده.
    - `services/dynamicReports.ts:34-37`: در `fetchDynamicReportRecords` اگر API خطا دهد، به localStorage fallback می‌کند بدون اینکه کاربر بفهمد داده stale است.
    - `features/inspection/services/geminiService.ts:155-157`: `catch (e) { return "گزارش ثبت شد." }` — خطای AI را پشت پیام موفقیت پنهان می‌کند.
    - `services/messaging.ts:38-45`: خطا را `console.error` می‌کند ولی به کاربر nothing می‌گوید و `[]` برمی‌گرداند.

14. **`index.tsx` (Error Boundary) با `localStorage.clear()`**:
    ```ts
    onClick={() => { localStorage.clear(); window.location.reload(); }}
    ```
    هر خطای رندر، تمام داده‌های کاربر (token، preferences، ترجیحات ستون‌ها، داده‌های آفلاین گزارش) را پاک می‌کند. این رفتار بسیار تخریبی است. باید حداقل فقط cache های شناخته‌شده را invalidate کند.

### 🟡 متوسط (Medium)

15. **الگوی تکراری در 10+ صفحه گزارش** (HSEReport, ScaleReport, LabReport, WarehouseReport, ControlRoomReport, ShiftHandoverReport, ...):
    ```tsx
    const [items, setItems] = useState<any[]>([]);
    const [filteredItems, setFilteredItems] = useState<any[]>([]);
    const [view, setView] = useState<'LIST' | 'NEW'>('LIST');
    const [editingId, setEditingId] = useState<string | null>(null);
    const handleBackToList = useCallback(() => { setEditingId(null); setView('LIST'); }, []);
    useReportModuleLayoutBack(handleBackToList, view === 'LIST');
    useEffect(() => { ensureDefaultReportTemplate(...); fetchReports(); }, []);
    const handleDelete = async (ids) => { const { error } = await api.from(table).delete().in('id', ids); if (error) alert(...) }
    ```
    باید یک هوک `useReportListPage({ table, templateKey, columns, filterKeys })` استخراج شود.

16. **`HSEReport.tsx:53-72`**: یک `useEffect` inline داده را fetch می‌کند و سپس `fetchReports` (که فقط در `useEffect` دوم صدا زده نمی‌شود ولی بیرون از effect هم تعریف شده) همان query را تکرار می‌کند. این کشف می‌کند که بسیاری از صفحات fetch اولیه inline دارند که منطق آن با fetch موازی در `fetchReports` تکرار می‌شود.

17. **`WorkOrders.tsx:35-39` import در وسط فایل**:
    ```ts
    export function normalizeWorkOrderInitialData(data: any) { ... }
    import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
    import { ClockTimePicker } from '../../components/ClockTimePicker';
    import { useNavigate } from 'react-router-dom';
    import { startWorkflow, ... } from '../../workflowStore';
    import { api } from '../../apiClient';
    ```
    TypeScript اجازه می‌دهد اما خوانایی و static analysis را به هم می‌زند. همه import باید به بالای فایل منتقل شوند.

18. **`SearchableSelect` در `WorkOrders.tsx:87` به‌صورت local component تعریف شده** — یک کامپوننت کاربردی通用 (generic) که در چندین فایل می‌تواند استفاده شود ولی در فایل 1043-خطی WorkOrders buried است. باید به `components/SearchableSelect.tsx` منتقل شود.

19. **استفاده‌های فراوان `any` در `WorkOrders.tsx`**:
    - `interface WorkOrdersProps { initialData?: any; onProcessComplete?: (data: any) => void; ... }` — کل prop types `any` هستند.
    - `normalizeWorkOrderInitialData(data: any)` — ورودی untyped.
    - `recognitionRef = useRef<any>(null)` — `webkitSpeechRecognition` به‌صورت any استفاده می‌شود.

20. **`features/inspection/components/ReportsDashboard.tsx` (1831 خط)**:
    - `interface ReportsDashboardProps { onViewReport: (report: any) => void; userRole?: string }` — گزارش به‌صورت `any`.
    - `const SCHEMA: any = {...}` — شمای گزارش به‌صورت `any` تعریف شده، تمام type safety از دست می‌رود.
    - `const [selectedIds, setSelectedIds] = useState<Set<any>>(new Set())` — Set از any!
    - html2canvas و jsPDF در package.json نیستند (فقط `html2pdf.js` هست) ولی `import html2canvas from 'html2canvas'` و `import { jsPDF } from 'jspdf'` شده — احتمالاً transitive deps، شکننده.

21. **`Layout.tsx` (936 خط) با menu state + announcement modal + snooze picker + dynamic report submenu + dark mode toggle + sidebar collapse** — بیش از حد در یک کامپوننت. باید شکسته شود به `Sidebar`, `TopBar`, `AnnouncementModal`, `NoteReminderOverlay`, `DynamicReportSubmenu`.

22. **`components/DynamicFormRenderer.tsx` (1226 خط)**:
    - خطوط 2-140: 138 import آیکون از lucide-react.
    - خطوط 142-146: `OmegaIcon` به‌صورت SVG دستی تعریف شده.
    - خطوط 258-…: یک registry از 100+ آیکون به نام (`iconByName: Record<string, React.ComponentType<{ className?: string }>>`). این بخش بزرگ (~150 خط) باید به `components/iconRegistry.ts` منتقل شود.

23. **`constants.ts`, `utils.ts`, `workflowStore.ts`, `apiClient.ts`** هر کدام فقط یا به‌طور عمده `@deprecated` re-export هستند:
    - `constants.ts` (3 خط): `export { APP_VERSION, ... } from './config/appMeta'` با `@deprecated`
    - `utils.ts` (2 خط): `export * from './utils/index'` با `@deprecated`
    - `workflowStore.ts` (176 خط): 7 بلوک `@deprecated` re-export از services مختلف + خودش `localStorage` workflows/cartable مدیریت می‌کند (legacy).
    - `apiClient.ts:38-40`: `export const supabase = api` با `@deprecated`.
    اینها لایه compat هستند که از migration تدریجی حاصل شده‌اند. هرچه زودتر پاکسازی شوند، وابستگی‌های دوردست به‌روز می‌شوند.

24. **`services/auth.ts` دوگانه‌سازی error handling**:
    ```ts
    try {
      const res = await fetch(`${authBaseUrl()}/login`, ...);
      if (res.ok) { ...; return data; }
      if (res.status !== 404) throw new Error(await parseAuthError(res));
    } catch (e) {
      if (e instanceof Error && !e.message.includes('fetch')) throw e;
    }
    // fallback: RPC فقط وقتی API محلی پیکربندی نشده
    const { data, error } = await api.rpc('login_app_user', ...);
    ```
    این الگوی "try HTTP / fallback to RPC" در `loginWithPassword` و `changePassword` تکرار شده. منطق fallback باید در یک helper (`withHttpFallback`) قرار گیرد.

25. **`features/inspection/services/supabaseClient.ts:139`**: `console.error("Save Inspection Error", JSON.stringify(saveError))` — اطلاعات خطا به JSON.stringify شده ولی در تولید به کنسول می‌رود. باید به یک error reporting service یا حداقل `utils/formatDbError.ts` ارجاع شود.

26. **`features/inspection/services/supabaseClient.ts:171-185`** سه "Strategy" متوالی برای ذخیره inspection items:
    ```ts
    // Strategy 1
    const { error: itemsError } = await supabase.from('checklist_results').insert(...);
    if (itemsError) {
      console.error("Save Items Strategy 1 Failed:", JSON.stringify(itemsError));
      // Strategy 2 (No Media)
      ...
      if (itemsError2) {
        console.warn("Table checklist_results not found, trying inspection_items...");
        // Strategy 3 (Legacy Table)
        ...
      }
    }
    ```
    این نشان‌دهنده schema migration ناتمام است. این استراتژی‌ها باید به‌صورت runtime feature-flag یا با تشخیص schema یک‌بار در startup انتخاب شوند، نه در هر save.

### 🟢 پایین (Low)

27. **`vite-env.d.ts:11-13`**: `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY` با `@deprecated` برای compat نگه داشته شده‌اند. در کنار `apiClient.ts:18-19` که `readEnv('VITE_API_URL', 'VITE_SUPABASE_URL')` می‌خواند — کل چرخه compat به‌نظر می‌رسد برای نسخه production باید پاکسازی شود.

28. **magic numbers**:
    - `WorkOrders.tsx`: `Math.max(exportData.length + 1, 300)` — عدد 300 بی‌اشاره.
    - `services/masterData.ts:18`: `PERSONNEL_CACHE_TTL_MS = 2 * 60 * 1000` (این OK است) ولی در `supabaseClient.ts:31`: `INSPECTIONS_CACHE_TTL_MS = 20_000` و در `reportTemplates.ts:191`: `logs.slice(-500)` همه بدون توضیح.
    - `components/Layout.tsx:63`: `'--app-sidebar-width', isCollapsed ? '5rem' : '16rem'` — اعداد layout hardcode.

29. **نام‌گذاری فایل‌ها مخلوط**:
    - PascalCase: `ReportTemplateDesign.tsx`, `SmartTable.tsx`, `Layout.tsx`
    - camelCase: `useAdminLogic.ts`, `adminConfig.ts`, `formatDbError.ts`
    - kebab-case در docs: `read-replica.md`, `go-live-security.md`
    - یک قانون یکسان در `eslint.config.js` برای naming convention تعریف نشده. (پروژه به‌صورت ضمنی Pascal برای کامپوننت و camel برای hook/utils دنبال می‌شود — اکثراً رعایت شده.)

30. **`useEffect` با dependency ناقص در صفحات report**: چون `react-hooks/exhaustive-deps` global off است، این موارد به‌صورت silent باقی می‌مانند:
    - `HSEReport.tsx:53-62`: `useEffect(() => { ... api.from(...).then(...) ... fetchMasterData(...).then(...) }, [])` — تمام state setters و توابع بیرونی در deps نیستند.
    - `ProductionReportTabs.tsx:59-78`: effect با `fetchPlanData` (که بیرون تعریف شده) ولی deps فقط `[reportDate]`.
    - این الگو احتمالاً در صورت تغییر signature توابع به stale closure منجر می‌شود.

31. **`pages/workflow/Notes.tsx:27`**: `useState<'ALL' | 'TODO' | 'DONE'>('ALL')` — رشته `'TODO'` به‌عنوان tab name استفاده شده، که با تلاش Grep ما برای عبارت `TODO` در کل کد منطبق شد. این نام‌گذاری برای ابزارهای static analysis گیج‌کننده است.

32. **کامنت‌های مفید but noisy**: کامنت‌های فارسی JSDoc در services خوب هستند، اما چندین کامنت یک‌خطی بدوی (`// Added Manager` در `types.ts:7`، `// Added specific Print handler` در `DataPage.tsx:21`) که noise ایجاد می‌کنند بدون ارزش مستنداتی. باید پاکسازی شوند.

33. **`apiClient.ts:34`**: `const httpFetch: typeof fetch = (input, init) => fetch(input, init);` — برای bind کردن `fetch` به global scope. این هک برای جلوگیری از Illegal invocation است ولی نشان‌دهنده این است که چرا `RayApiClient` به `fetchFn` تزریق می‌شود. شفاف نیست و نیازمند توضیح در JSDoc است.

## توصیه‌های refactor مشخص

1. **`pages/reports/ReportTemplateDesign.tsx` (2268 خط) → شکستن به**:
   - `reportTemplateDesign.types.ts` (تمام type defs، ~150 خط)
   - `reportTemplateDesign.constants.ts` (DATA_SOURCE، BandType، registry ها، ~80 خط)
   - `hooks/useTemplateDesigner.ts` (state + history + clipboard، ~400 خط)
   - `hooks/useDragInteraction.ts` (mouse/resize، ~300 خط)
   - `components/TemplateCanvas.tsx` (~300 خط)
   - `components/ElementToolbar.tsx`, `BandPanel.tsx`, `PropertiesPanel.tsx`, `DataSourcePicker.tsx`
   - `ReportTemplateDesign.tsx` (parent ~300 خط)

2. **`pages/admin/useAdminLogic.ts` (1802 خط) → شکستن به**:
   - `hooks/useAdminData.ts` (fetchData, save, delete, bulkDelete، ~250 خط)
   - `hooks/useAdminDropdowns.ts` (lazy-load dropdowns، ~120 خط)
   - `hooks/useAdminImport.ts` (xlsx parse, validate, stage, execute، ~400 خط)
   - `hooks/useAdminExport.ts` (xlsx + VLOOKUP، ~350 خط)
   - `hooks/useAdminImportProfiles.ts` (profile management، ~150 خط)
   - `pages/admin/useAdminLogic.ts` (aggregator hook، ~200 خط)

3. **`features/inspection/components/ReportsDashboard.tsx` (1831 خط) → شکستن به**:
   - `reportsDashboard.types.ts` (SCHEMA typed)
   - `ReportsDashboard.tsx` (parent)
   - `tabs/ReportsTab.tsx`, `tabs/EquipmentHealthTab.tsx`, `tabs/ActivityTab.tsx`
   - `components/ReportsTable.tsx`, `components/ReportsFilters.tsx`, `components/HealthChart.tsx`

4. **تکرار `safeParse` → ایجاد `utils/safeJsonParse.ts`** و replace همه 7 مورد.

5. **`utils/feedback.ts` → گسترش به**:
   ```ts
   export const showSuccess(msg: string): void;   // toast سبک
   export const showError(msg: string): void;
   export const showWarning(msg: string): void;
   export const confirmDialog(opts: ConfirmOptions): Promise<boolean>;
   ```
   سپس جایگزینی همه 238 `alert(...)` در 54 فایل با این API. (مستلزم اضافه‌کردن یک Toast component و Context.)

6. **یک‌سازی Logo و SnowEffect**: نگه‌داشتن `components/Logo.tsx` (با fallback به SVG inline در `features/inspection/components/Logo.tsx`) و re-export از `features/inspection/`.SnowEffect نیز همان.

7. **یک‌سازی auth**: حذف `features/inspection/services/supabase/auth.ts` (plaintext مقایسه) و مهاجرت ماژول بازرسی به `services/auth.ts` (bcrypt+JWT). نگه‌داشتن `defined_users` فقط اگر به bcrypt hash مهاجرت کند.

8. **`geminiService.ts`**: حذف `process.env.API_KEY` و یا مهاجرت به backend proxy (`/api/ai/...`) که کلید را در server نگه می‌دارد، یا حذف کامل AI feature از frontend (چون فعلاً dead code است).

9. **فعال‌سازی تدریجی TS strict**: 
   - ابتدا `"strict": true` در `tsconfig.json` (بسیاری خطای null-safety ظاهر می‌شود)
   - سپس `"noImplicitAny": true` (چون 1059 `any` داریم، لازم است همراه با موج تایپ‌گذاری صورت گیرد)
   - فعال‌سازی `@typescript-eslint/no-explicit-any: warn` به‌جای `off`
   - فعال‌سازی `react-hooks/exhaustive-deps: warn` و پاکسازی 5 کامنت disable باقی‌مانده

10. **`new Function()` در `reportTemplates.ts`**: جایگزینی با یک expression evaluator محدود (مثلاً `expr-eval` library یا یک evaluator دستی که فقط arithmetic + string concat + یک allowlist توابع را پشتیبانی می‌کند).

11. **یک‌سازی `useReportListPage`**: استخراج الگوی تکراری در 10+ صفحه گزارش به یک hook مشترک.

12. **فعال‌سازی CI gate**: تغییر `lint --max-warnings 200` به `--max-warnings 0` بعد از پاکسازی اولیه، و افزودن `typecheck` به pre-commit.

13. **افزودن تست**: حداقل test برای `utils/validateDesignJson.ts`، `utils/validateDynamicForm.ts`، `lib/rayApi/client.ts` (QueryBuilder) و `services/auth.ts` (login/changePassword flow).

14. **پاکسازی deprecated shims**: حذف `constants.ts`، `utils.ts`، `workflowStore.ts` پس از به‌روزرسانی همه import ها به مسیرهای واقعی. حذف `supabase = api` از `apiClient.ts` پس از مهاجرت ماژول بازرسی.

## نتیجه‌گیری
پروژه رای‌نو از نظر معماری کلی و حوزه‌بندی کسب‌وکار به‌نظم قابل‌قبولی رسیده، اما کیفیت کد در لایه‌های اجرایی به‌شدت تخریب شده است. سه مشکل بحرانی — **eval در template engine، plaintext پسورد در ماژول بازرسی، و TS/ESLint غیرفعال** — قبل از هر refactor دیگری باید برطرف شوند. تکرار شدید الگوها (safeParse در 7 فایل، 238 alert، 10+ صفحه گزارش با الگوی یکسان) و god file های 1700+ خطی نشان می‌دهد که پروژه به یک موج refactor ساختاری نیاز دارد. توصیه می‌شود ابتدا گیت‌های کیفیتی (TS strict، ESLint، CI typecheck) فعال شوند، سپس موج به‌واجرتکرار (alert → toast، safeParse → util، Logo/SnowEffect → یک‌سازی) انجام شود، و سپس شکستن god file ها به‌صورت تدریجی.

---

**Task ID: 2**
**Agent: architecture-reviewer**
**Task: بررسی دقیق معماری، فولدربندی، مسیریابی، اتصال صفحات، وابستگی ماژول‌ها، dead code و جداسازی دغدغه‌ها در پروژه رای‌نو**

## Work Log

### فایل‌های بررسی‌شده
- ورودی/مسیریابی: `App.tsx` (230 خط), `index.tsx` (111), `index.html` (39), `routes/guards.tsx` (23)
- منو و تنظیمات: `constants.ts`, `config/menuItemsCore.ts`, `config/adminMenu.ts`, `config/permissionCatalog.ts`
- Context‌ها: `contexts/AppContext.tsx` (789), `contexts/UserContext.tsx` (10)
- Layout: `components/Layout.tsx` (936)
- API و سرویس‌ها: `apiClient.ts`, `lib/rayApi/{index,client,types}.ts`, `workflowStore.ts`, `services/{auth,accessControl,reportDefinitions,reportModules,processModules}.ts`, `services/auth.ts`
- Route resolvers: `components/ReportRouteResolver.tsx`, `components/DynamicReportModuleRoutes.tsx`, `components/ProcessFormRoute.tsx`, `components/ReportModulePage.tsx`
- Build/Config: `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `package.json`, `.gitignore`, `index.css`
- ماژول inspection: `features/inspection/InspectionModule.tsx`, `AppRouter.tsx`, `types.ts`, `integration/mapNewRayUser.ts`, `services/supabaseClient.ts`, `services/supabase/{client,auth,storage}.ts`, `hooks/{useAuth,useSession,useAppSettings,useInspectionFlow,useHistory,useBackNavigation}.ts`, `components/{Logo,SnowEffect,Navbar,ReportsDashboard,AdminDashboard,AnalyticsDashboard}.tsx`, `components/views/*.tsx`, `components/modals/*.tsx`, `data/*.ts`
- صفحات بزرگ: `pages/reports/{ReportTemplateDesign,Reports,ProductionReportTabs,DynamicReportRuntime,Reports}.tsx`, `pages/admin/{AdminPanel,useAdminLogic,adminConfig}.ts(x)`
- ماژول features/reports: `features/reports/{index.ts,README.md,engine/resolveFormRenderer.ts,presets/shift/*}`
- docs: `docs/architecture_overview.md`, `docs/ARCHITECTURE_AND_DB_AUDIT.md`, `docs/database_architecture_analysis.md`
- کل `pages/` (34 فایل) و `components/` (32 فایل) شناسایی و الگو بررسی شد

### روش بررسی
- تطبیق تمام path‌های `MENU_ITEMS_CORE` و `BASE_INFO_MENU_ITEM` با `Routes` در `App.tsx`
- جستجوی import‌های dead با grep برای هر فایل مشکوک (dbSchema, constants, supabaseClient, AdminDashboard, modals/*, useAuth/useSession/useAppSettings, seedService, data/*)
- بررسی الگوی window event bus با grep `window.dispatchEvent\(new CustomEvent`
- بررسی وابستگی‌های features/inspection به shell با grep `@inspection/`
- شمارش خطوط همه فایل‌های TS/TSX با wc -l برای شناسایی فایل‌های بزرگ

---

## Stage Summary

### خلاصه اجرایی
پروژه یک اپ سازمانی بزرگ React 18 + Vite 5 با ~63K LOC است. معماری کلی **منطقی و قابل‌دفاع** است: مسیریابی متمرکز در `App.tsx`، جدولbdb پشتیبانی‌شده توسط API client سفارشی (`RayApiClient`) که با PostgREST-like محلی کار می‌کند، الگوی Resolver برای مهاجرت تدریجی از صفحات legacy به فرم‌های داینامیک، و کاتالوگ دسترسی خودکار از منو. با این حال، چند مشکل ساختاری وجود دارد که نگهداری را سخت می‌کند:

1. **~3,087 خط dead code** شناسایی شد (حدود 5٪ کدبیس) — بیشتر از ادغام نیمه‌کاره‌ی ماژول inspection در shell.
2. **AppContext یک "god context" 789 خطی** است که 7+ دغدغه را در یک Context ادغام کرده.
3. **صفحات 1500+ خطی** که مستقیماً `api`, `XLSX`, `recharts` را import می‌کنند بدون لایه service.
4. **event bus جهانی** با 13+ custom event که coupling ضمنی بین Layout و ماژول‌ها ایجاد می‌کند.
5. **چند فایل shim/deprecated** در ریشه که هنوز از کد زنده import می‌شوند.

---

### نقاط قوت معماری
1. **مسیریابی متمرکز و یکپارچه** در `App.tsx` (230 خط) با HashRouter برای استقرار static LAN، همه صفحات `React.lazy` بارگذاری می‌شوند.
2. **تطابق ۱۰۰٪ MENU_ITEMS با Route‌ها** — هیچ مسیر یتیم/مرده‌ای در App.tsx نیست (40+ path همگی تعریف شده).
3. **`lib/rayApi/client.ts`** یک QueryBuilder سازگار با Supabase PostgREST است که به پروژه اجازه می‌دهد بدون Supabase Cloud و روی `local-api-server.mjs` کار کند — برای LAN استقرار عالی.
4. **الگوی Resolver سه‌گانه** (`ReportRouteResolver`, `ProcessFormRoute`, `useCustomReportModules` در `DynamicReportModuleRoutes`) امکان مهاجرت تدریجی legacy→dynamic را بدون خرابی URL می‌دهد.
5. **`features/reports/presets/shift/`** یک الگوی تمیز ماژول مشترک است (shared types + tabs، استفاده‌شده در 6+ صفحه) — مستندسازی خوب در `features/reports/README.md`.
6. **`config/permissionCatalog.ts`** به‌صورت خودکار از `MENU_ITEMS_CORE` + `BASE_INFO_MENU_ITEM` کاتالوگ دسترسی می‌سازد (single source of truth).
7. **Code splitting هوشمند** در `vite.config.ts` (`manualChunks`): admin, shift-report, report-design, vendor-charts, vendor-xlsx, vendor-api, vendor-icons, vendor-ai — برای LAN با پهنای باند محدود مناسب.
8. **منوی permission-aware** در Layout (`filterMenuTree` با `checkPathAccess`).
9. **session validation + 401 handler**: `api-unauthorized` event → context logout، `validateSession` در mount، درactivity timer با polling `app_settings.session_timeout_minutes`.
10. **TypeScript + ESLint + Vitest** پیکربندی‌شده، `tsc --noEmit` بخشی از build.

---

### مشکلات بحرانی (با فایل/خط/شاهد)

#### C1. ~3,087 خط dead code در features/inspection + ریشه (5٪ کدبیس)
فایل‌های زیر export شده‌اند ولی توسط هیچ فایل خارجی زنده‌ای import نمی‌شوند (با grep تأیید شد):

| فایل | خطوط | وضعیت |
|------|------|------|
| `features/inspection/components/AdminDashboard.tsx` | 857 | export شده، هیچ import خارجی ندارد — شاهد: grep `AdminDashboard` فقط 2 خط داخل خود فایل برمی‌گرداند |
| `features/inspection/hooks/useAuth.ts` | 418 | export شده، فقط import داخلی از `supabaseClient` دارد، هیچ استفاده خارجی |
| `features/inspection/components/modals/UserProfileModal.tsx` | 229 | export شده، بدون import خارجی |
| `features/inspection/components/views/LoginView.tsx` | 176 | dead — shell از `pages/auth/Login.tsx` استفاده می‌کند |
| `features/inspection/services/seedService.ts` | 130 | فقط از `AdminDashboard` مرده import می‌شود |
| `features/inspection/hooks/useSession.ts` | 116 | export شده، بدون استفاده خارجی |
| `features/inspection/components/modals/SystemSettingsModal.tsx` | 113 | export شده، بدون استفاده خارجی |
| `features/inspection/hooks/useAppSettings.ts` | 94 | export شده، بدون استفاده خارجی |
| `features/inspection/components/Navbar.tsx` | 73 | export شده، بدون استفاده خارجی (شاهد: grep `from '@inspection/components/Navbar'` هیچ نتیجه) |
| `features/inspection/components/views/ForcePasswordChangeView.tsx` | 54 | dead — همان منطق داخل `pages/auth/Login.tsx` خط 113-118 پیاده‌سازی شده |
| `features/inspection/components/SnowEffect.tsx` | 54 | dead — `App.tsx` خط 10 از `./components/SnowEffect` استفاده می‌کند نه این |
| `features/inspection/components/modals/LogoutConfirmModal.tsx` | 51 | export شده، بدون استفاده خارجی |
| `features/inspection/components/modals/AutoLogoutModal.tsx` | 35 | export شده، بدون استفاده خارجی |
| `features/inspection/data/User.ts` | 12 | فقط از `seedService` مرده import |
| `features/inspection/data/Asset.ts` | 15 | فقط از `seedService` مرده import |
| `features/inspection/data/AssetScheduling.ts` | 11 | فقط از `seedService` مرده import |
| `features/inspection/data/JobCard.ts` | 13 | هیچ import ندارد (کاملاً مرده) |
| `dbSchema.ts` (ریشه) | 621 | grep `from '.*dbSchema'` هیچ نتیجه — کاملاً مرده |
| `constants.ts` (ریشه) | 3 | deprecated shim، هیچ import ندارد |
| `supabaseClient.ts` (ریشه) | 12 | فقط از `seedService` مرده import |

**مجموع: ~3,087 خط.** tree-shaking آن‌ها را از bundle حذف می‌کند ولی در نگهداری، grep، و درک مرز ماژول‌ها گیج‌کننده‌اند.

#### C2. AppContext یک "god context" 789 خطی است (7+ دغدغه در یک Context)
`contexts/AppContext.tsx` در یک Context واحد این مسئولیت‌ها را دارد:
- Auth: `user`, `handleLogin`, `handleLogout`, `handleUpdateUser` (خط 36, 58-62, 510-694, 720-730)
- UI preferences: `darkMode`, `snowMode`, `colorThemeId` + setters (خط 40-50, 301-333)
- Session validation: `apiSessionReady`, `validateSession` (خط 68, 154-197)
- Inactivity: `inactivityLimit`, `logoutTimerRef`, `resetInactivityTimer`, event listeners (خط 131, 149, 600-634)
- System logs: `safeInsertSystemLog` (خط 406-434)
- App settings polling: `fetchSessionTimeout` با `setInterval(120000)` (خط 438-490)
- Permissions: `effectivePermissions`, `reloadPermissions`, `canAccessPath` (خط 65-72, 231-265, 698-716)

هر تغییری در هر کدام باعث re-render تمام consumers می‌شود (شامل Layout, App, همه guards, همه صفحاتی که `useApp` صدا می‌زنند). توصیه: شکستن به `AuthContext` (user + login/logout/session) و `PreferencesContext` (UI) و `PermissionsContext` (effectivePermissions).

#### C3. عدم جداسازی دغدغه‌ها در صفحات بزرگ
نمونه واضح: `pages/reports/Reports.tsx` (837 خط) مستقیماً:
- `import { api } from '../../apiClient'` (خط 10)
- `import * as XLSX from 'xlsx'` (خط 11)
- `import { BarChart, Bar, ... } from 'recharts'` (خط 9)
- تعریف inline ستون‌های هر DataSource (خطوط 59-200)
- pagination/filter/sort state در صفحه

الگوی مشابه در `pages/reports/ProductionReportTabs.tsx` (1790 خط — چندین کامپوننت Tab در یک فایل)، `pages/reports/ReportTemplateDesign.tsx` (2268 خط — 9+ Element type + 8+ chart type در یک فایل)، `pages/admin/useAdminLogic.ts` (1802 خط — یک hook با 25+ state و 15+ handler).

#### C4. event bus جهانی با 13+ custom event — coupling ضمنی
حداقل 13 custom event از طریق `window.dispatchEvent` پخش/گرفته می‌شود (grep شد):
- `api-unauthorized` (در `lib/rayApi/client.ts` خط 197, 247 dispatch، در `AppContext.tsx` خط 215 listen)
- `session-token-changed`, `report-modules-changed`, `report-definitions-changed`, `master-data-changed`, `permissions-changed`, `workflow-definitions-changed`, `process-modules-changed`, `MESSAGES_UNREAD_CHANGED`, `CARTABLE_UNREAD_CHANGED`
- 5 event مخصوص navigation-back: `report-design-back-to-list`, `report-form-design-back-to-list`, `report-template-design-back-to-list`, `inspection-module-back`, `REPORT_MODULE_BACK_EVENT` — همه در `Layout.tsx` خط 449-467 dispatch می‌شوند و در صفحات مختلف listen می‌شوند.

این الگو باعث می‌شود Layout.tsx بداند که `inspection-module-back` برای مسیر `/inspections` باید dispatch شود — یعنی Layout به‌طور ضمنی از وجود ماژول inspection آگاه است. پنهان کردن وابستگی‌هاست.

#### C5. duplication عملکردی Logo و SnowEffect بین دو پوشه
- `components/Logo.tsx` (35 خط، IMG-based با fallback) — استفاده‌شده در `App.tsx` Layout, `pages/auth/Login.tsx`, `components/ThemeAppPreview.tsx`
- `features/inspection/components/Logo.tsx` (74 خط، SVG-based با animation) — استفاده‌شده در inspection views (`SubmittingView`, `LoginView` [dead], `SystemSettingsModal` [dead], `Navbar` [dead])

نام یکسان `Logo` برای دو abstraction متفاوت. با حذف dead code در C1، بخش بزرگی از این مشکل حل می‌شود ولی `SubmittingView` هنوز به `inspection/Logo` وابسته است.

همین برای SnowEffect: `components/SnowEffect.tsx` فعال، `features/inspection/components/SnowEffect.tsx` (54 خط) مرده.

---

### مشکلات متوسط

#### M1. فایل‌های بزرگ نیازمند شکستن
| فایل | خطوط | مشکل |
|------|------|------|
| `pages/reports/ReportTemplateDesign.tsx` | 2268 | 9+ ElementType + 8+ chart type در یک فایل، 30+ interface |
| `features/inspection/components/ReportsDashboard.tsx` | 1831 | در ماژولی که ادعای جدایی دارد ولی 1831 خط UI + data fetch دارد |
| `pages/admin/useAdminLogic.ts` | 1802 | یک hook با 25+ state و 15+ handler (CRUD + import + password reset + dropdowns) |
| `pages/reports/ProductionReportTabs.tsx` | 1790 | چندین کامپوننت Tab در یک فایل |
| `pages/reports/ReportFormDesign.tsx` | 1737 | طراحی فرم + live preview در یک فایل |
| `components/DynamicFormRenderer.tsx` | 1226 | رندر 16+ نوع فیلد در یک فایل |
| `pages/reports/ShiftHandover.tsx` | 1011 | کل گزارش شیفت legacy |
| `components/SmartTable.tsx` | 974 | pagination + filter + sort + col visibility + col reorder در یک فایل |
| `components/Layout.tsx` | 936 | منو + announcement + note reminder + exit modal + snooze picker |
| `contexts/AppContext.tsx` | 789 | (در C2 تشریح شد) |

#### M2. guards.tsx بسیار ساده و مسئولیت تقسیم‌شده
`routes/guards.tsx` (23 خط):
- `RequireAuth`: فقط چک `user` وجود دارد.
- `RequireAdmin`: فقط `isAdminRole(user.role)`.
- **هیچ چک `effectivePermissions` در guard وجود ندارد** — مسئولیت به `Layout.tsx` خط 90-97 واگذار شده با `navigate('/', { replace: true })`. یعنی Route اول رندر می‌شود سپس redirect می‌شود (flash اولیه محتوا محتمل). توصیه: اضافه کردن `RequirePermission` که از `effectivePermissions` استفاده کند.

#### M3. Layout.tsx بیش از حد بارگذارده
Layout در 936 خط این دغدغه‌ها را دارد:
- منو/sidebar (اطراف 740-880)
- announcement banner و ack (خط 258-315)
- note reminder alert + snooze picker (خط 317-390)
- exit/logout confirmation modal (خط 630-660)
- mobile back-button trap با `pushState` (خط 211-228)
- navigation-back event dispatcher برای 5 ماژول (خط 447-472)
- dynamic report submenu loader (خط 114-147)
- base-info menu loader (خط 106-112)

Layout باید فقط sidebar + header باشد. بقیه باید در `<NotificationHost>`, `<AnnouncementBanner>`, `<ExitConfirmationModal>` مجزا شوند.

#### M4. mixed state management ناهماهنگ
سه الگوی parallel:
- **Context** (AppContext برای user/prefs/session, UserContext برای prop drilling user)
- **window events** (13+ event در C4)
- **module-level mutable state** در services:
  - `modulesCache` در `services/reportModules.ts` خط 30
  - `workflowsCache` در `workflowStore.ts` خط 86
  - `inspectionsCache` در `features/inspection/services/supabaseClient.ts` خط 32
  - `builtinSeedPromise` در چند service
- **localStorage** با 10+ کلید: `currentUser`, `lastActivityTime`, `theme`, `snowMode`, `workflows`, `cartable`, `report_modules_fallback_v2`, `process_modules_fallback_v1`, `import_tool_profiles_v1`, `color_theme`

این پراکندگی باعث invalidation دستی می‌شود (`invalidateCache`, `refreshWorkflowsCache`) و باگ‌های stale data محتمل است. توصیه: zustand یا React Query برای cache.

#### M5. تکرار type UserRole بین shell و ماژول inspection
- `types.ts` (shell): `enum UserRole { ADMIN, USER, STOREKEEPER, INSPECTOR, MANAGER, EXPERT }`
- `features/inspection/types.ts`: `type UserRole = 'super_admin' | 'admin' | 'operator' | 'net' | 'technical' | 'cm' | 'wearhouse' | 'manager' | 'other'`

این دو نقش متفاوت‌اند و `features/inspection/integration/mapNewRayUser.ts` نقش‌ها را map می‌کند (خط 4-18). لایه اضافی indirection که نشان می‌دهد ماژول inspection مستقل طراحی شده ولی برای یکپارچه‌سازی به mapper نیاز دارد. توصیه: تعریف UserRole در یک source واحد با استراتژی mapping متمرکز.

#### M6. نبود i18n scaffold
- RTL سراسری درست است (`index.html` dir="rtl" + `index.css` direction: rtl + فونت Vazirmatn).
- اما همه رشته‌های فارسی hardcode در JSX هستند (مثلاً `App.tsx` خط 119: "پایان نشست کاربری"، خط 127: "متوجه شدم"، خط 75: "در حال بارگذاری..."). برای پروژه تک‌زبانه داخلی قابل قبول ولی در نگهداری و احتمال آینده چندزبانه مشکل ایجاد می‌کند.

#### M7. پکیج‌های هم‌هدف متعدد
`exceljs` + `xlsx` + `xlsx-js-style` + `html2pdf.js` — 3 کتابخانه Excel. افزایش bundle size. در `vite.config.ts` هم در manualChunks جدا شده‌اند (`vendor-xlsx`) ولی در کل بهتر است یکپارچه شوند.

#### M8. دیپندنسی spec غیرپاینبندی‌شده
`package.json` خط 52: `"@google/genai": "*"` — wildcard خطرناک. باید `"^x.y.z"` شود.

#### M9. `useCustomReportModulePath` در `DynamicReportModuleRoutes.tsx` مرده است
`components/DynamicReportModuleRoutes.tsx` خط 34-49 تابع `useCustomReportModulePath` export شده ولی در هیچ فایلی import نمی‌شود (grep تأیید کرد). توابع `useCustomReportModules` زنده است (در `App.tsx` خط 5 استفاده).

---

### انطباق با استک Vite+React (نه Next.js)
- **مناسب برای LAN/Static**: HashRouter + PWA (offline shell + runtime NetworkOnly برای /rest/, /auth/, /storage/) کاملاً با نیازهای LAN همخوان است.
- **بک‌اند سفارشی** `scripts/local-api-server.mjs` به‌جای Supabase Cloud، بدون وابستگی اینترنت برای اپ کارخانه.
- **محدودیت‌های نبود Next.js**: SSR/ISR وجود ندارد ولی برای اپ organization-internal بدون SEO بی‌معنی است — محدودیت عملی ایجاد نمی‌کند.
- **Code splitting در سطح route** با `React.lazy` + `manualChunks` کافی است؛ نیازی به Next.js automatic route splitting نیست.
- نتیجه: انتخاب استک صحیح است.

---

### پیشنهادهای بهبود (اولویت‌بندی شده)

#### P0 — فوری (1-2 روز کاری)
1. **حذف ~3,087 خط dead code** شناسایی‌شده در C1: AdminDashboard, useAuth, useSession, useAppSettings, seedService, modals/*, LoginView, ForcePasswordChangeView, Navbar (inspection), SnowEffect (inspection), data/{User,Asset,AssetScheduling,JobCard}, dbSchema.ts, constants.ts, supabaseClient.ts. ابتدا با `tsc --noEmit` تأیید شود.
2. **حذف `.env` و `.env.local` از repo** (طبق یافته coordinator) — کلید Google API + POSTGRES_PASSWORD.

#### P1 — مهم (1-2 اسپرینت)
3. **شکستن `AppContext`** به `AuthContext` (user + login/logout/session validation) + `PreferencesContext` (darkMode/snowMode/colorTheme) + `PermissionsContext` (effectivePermissions/canAccessPath/reloadPermissions). این re-render را به‌شدت کاهش می‌دهد.
4. **بروزرسانی docs** `architecture_overview.md` که هنوز می‌گوید `MENU_ITEMS` در `constants.ts` و `routes.tsx` وجود دارد — هر دو اشتباه.
5. **اضافه کردن `RequirePermission`** به `routes/guards.tsx` که `effectivePermissions` را چک کند (تا flash اولیه جلوگیری شود).
6. **استخراج note reminder + announcement + exit modal** از `Layout.tsx` به کامپوننت‌های مجزا (`<NotificationHost>`, `<AnnouncementBanner>`, `<ExitConfirmationModal>`). Layout باید فقط منو/sidebar/header باشد.
7. **شکستن فایل‌های 1500+ خطی**: ReportTemplateDesign → ElementPalette + Canvas + PropertyInspector + types; useAdminLogic → useAdminCrud + useAdminImport + useAdminPassword; ProductionReportTabs → یک فایل برای هر Tab; DynamicFormRenderer → groups: text-fields, select-fields, time-fields, matrix, lookup.

#### P2 — مطلوب (2-3 اسپرینت)
8. **جایگزینی event bus با React Query** برای cache-related events (`report-modules-changed`, `report-definitions-changed`, `master-data-changed`, `workflow-definitions-changed`, `process-modules-changed`) با `invalidateQueries`. events navigation-back (`inspection-module-back` و ...) با callback prop یا context.
9. **یکپارچه‌سازی UserRole** بین shell و ماژول inspection با mapper متمرکز در `utils/roleMapping.ts`.
10. **آپدیت import‌های زنده** از shim‌ها: 8 فایلی که از `'../utils'` import می‌کنند به `'../utils/index'` (یا alias `@/utils`) منتقل شوند، سپس `utils.ts` ریشه حذف شود.
11. **rename `Logo` در features/inspection** به `InspectionLogo` یا حذف duplication با components/Logo.
12. **ساخت service layer برای Reports.tsx** — منطق fetch/chart/XLSX به `services/reportsAnalytics.ts` منتقل شود.
13. **افزودن i18n scaffold** (react-i18next یا حتی یک `locales/fa.json` ساده) — رشته‌ها extract شوند.
14. **پین کردن `@google/genai`** به نسخه مشخص به‌جای `"*"`.
15. **افزودن تست معماری** (vitest) که چک می‌کند هر فایل در `pages/` حداقل یک export داشته باشد که در App.tsx استفاده شود (detect orphan pages در آینده).

---

### جمع‌بندی
معماری رای‌نو **بنیادی سالم** است و انتخاب‌های فنی (Vite, HashRouter, API client سفارشی، الگوی Resolver، permission catalog از منو) برای یک اپ سازمانی داخلی مناسب است. مشکلات اصلی در **نگهداری** نه **کارکرد**: حجم dead code، god context، صفحات بزرگ، و event bus پنهان. اجرای P0 و P1 به‌تنهایی نگهداری را به‌طرز چشمگیری ساده می‌کند بدون نیاز به rewrite.

---
Task ID: 5
Agent: database-migration-reviewer
Task: بررسی بسیار دقیق اسکیما، migration‌ها، RLS، ایندکس‌ها، یکپارچگی داده و استراتژی migration پروژه رای‌نو

Work Log:
- مطالعه worklog.md و آشنایی با یافته‌های coordinator و security-reviewer (Task 3) برای جلوگیری از تکرار
- شمارش و لیست کامل 74 فایل migration در `supabase/migrations/` (با `wc -l` و `ls`)
- مطالعه کامل `supabase/schema_full.sql` (6856 خط) — شمارش جداول (70)، FKها (63)، ایندکس‌ها (168)، triggerها (50)، CHECK constraintها (50)
- مطالعه `dbSchema.ts` (621 خط) — تعیین به‌عنوان legacy/manual SQL برای Supabase Cloud SQL Editor
- مطالعه دقیق migrationهای کلیدی RLS: `rls_hardening`، `rls_per_user`، `rls_restrict_write_policies`، `newray_app_rls`، `personal_notes_anon`، `scale_reports_rls`، `sync_tracking_codes_and_rls`، `db_integrity_comprehensive`
- مطالعه migrationهای امنیتی: `password_security`، `auth_rpc`، `access_control`، `least_privilege_role`
- مطالعه migrationهای hardening: `db_hardening`، `db_integrity_comprehensive`، `fix_linter_security`
- مطالعه migrationهای ایندکس: `fk_and_filter_indexes`، `admin_indexes`، `scale_indexes`، `parts_index`
- مطالعه migrationهای ستون: `reserved_columns_all_tables`، `extensible_columns`، `column_order`
- مطالعه `dashboard_mv` و `dashboard_stats` (کشف override متقابل)
- مطالعه `sql_data_change_audit` و `inspection_module`/`inspection_schema_finalize`
- مطالعه `apply-all-migrations.mjs` (کشف SKIP list برای `rls_hardening` و `rls_restrict_write_policies`)
- مطالعه `scripts/lib/db-session.mjs` (نحوه set_config برای RLS per-user)
- مطالعه کامل `local-api-server.mjs` (1094 خط) — query‌های پویا، table allowlist، redact app_users
- مطالعه `scripts/lib/allowed-tables.mjs`، `sql-ident.mjs`، `password-auth.mjs`، `session-token.mjs`، `bootstrap-admin.mjs`
- مطالعه `scripts/_audit-schema.mjs`، `scripts/db-fk-audit.mjs`، `scripts/setup-fresh-db.mjs`، `scripts/setup-production-db.mjs`، `scripts/setup-newray-app-role.mjs`، `scripts/seed-admin.mjs`، `scripts/migrate-passwords.mjs`، `scripts/reset-app-user-passwords.mjs`، `scripts/cron-refresh-dashboard.mjs`، `scripts/preflight.mjs`
- مطالعه `scripts/backup-db.ps1`، `scripts/restore-supabase-backup.ps1`، `scripts/check-db-schema.ps1`
- مطالعه docs: `ARCHITECTURE_AND_DB_AUDIT.md`، `database_architecture_analysis.md`، `database_architecture_comparison.md`، `read-replica.md`، `pgbouncer.example.ini`، `query_full_architecture.sql`
- cross-check ترتیب اجرای migrationها (alphabetic) برای تعیین سیاست نهایی هر جدول
- grep برای `FORCE ROW LEVEL SECURITY` (هیچ موردی یافت نشد)، `DISABLE ROW LEVEL SECURITY` (۲ مورد روی personal_notes)، `ON DELETE` (۲۰ FK)، `auth.uid()` (در rls_hardening که skip می‌شود)
- بررسی drift بین schema_full.sql و migrations (ستون‌های ext_text/custom_files، policyهای باز)

Stage Summary:

# گزارش تخصصی بررسی دیتابیس و Migration‌ها — پروژه رای‌نو (Task ID: 5)

## ۱) خلاصه اجرایی

لایه دیتابیس رای‌نو حاصل تلاش مهندسی قابل توجه است: **۷۰ جدول**، **۶۳ FK**، **۱۶۸ ایندکس**، **۵۰ trigger** (بیشتر audit)، **۵ view**، یک materialized view، audit trail سراسری، نقش least-privilege (`newray_app`)، توابع context per-user (`app_current_user_id`/`app_is_admin`)، و ستون‌های رزرو/توسعه‌پذیر برای future-proofing. این سطح از بلوغ در پروژه‌های سازمانی داخلی نادر است.

اما چند **مشکل ساختاری بحرانی** وجود دارد که پیش از بهره‌برداری production باید رفع شوند:
1. **درگیری ترتیب migration** باعث می‌شود RLS روی `personal_notes` کاملاً غیرفعال شود (علیرغم وجود policy مالک در `rls_per_user.sql`).
2. **`schema_full.sql` drift** — ستون‌های `ext_text_*`/`custom_fields` و policyهای درست در آن نیستند.
3. **Migrationهای hardening به‌صورت صریح skip می‌شوند** (`apply-all-migrations.mjs` SKIP list).
4. **عدم `FORCE ROW LEVEL SECURITY`** — table owner ها RLS را bypass می‌کنند.
5. **`dashboard_mv.sql` توسط `dashboard_stats.sql` override می‌شود** (هر دو `CREATE OR REPLACE FUNCTION get_dashboard_stats`).
6. **۴۲ از ۶۳ FK بدون `ON DELETE`** (default `NO ACTION`) — حذف کاربر ممکن نیست.
7. **ستون‌های تاریخ به‌صورت `text`** نه `date`/`timestamptz`.
8. **هیچ migration tracking table** — `apply-all-migrations.mjs` همه فایل‌ها را هر بار اجرا می‌کند.
9. **هیچ rollback/down migration** — بازیابی فقط از backup.
10. **audit trigger actor شکسته** — `changed_by` همیشه `'app-local-user'`.

**رتبه ریسک کلی دیتابیس: بحرانی (Critical)** — به‌ویژه به دلیل غیرفعال بودن RLS per-user در سطح دیتابیس و اتکای کامل به لایه API برای کنترل دسترسی.

---

## ۲) نقاط قوت معماری داده

| # | مورد | شاهد |
|---|------|------|
| 1 | **۷۰ جدول با PK یکدست `uuid DEFAULT gen_random_uuid()`** | `schema_full.sql:632-2073` (هر جدول) |
| 2 | **۶۳ FK صریح** برای یکپارچگی ارجاعی | `schema_full.sql:4563-5051` |
| 3 | **۱۶۸ ایندکس** شامل FK، filter، sort، GIN trgm برای جستجوی فارسی | `schema_full.sql:3008-3589`، `supabase_migration_scale_indexes.sql:6-36` |
| 4 | **۵۰ trigger audit** روی همه جداول عملیاتی | `schema_full.sql:4226-4555` |
| 5 | **۵ view با `security_invoker=true`** | `schema_full.sql:1929`، `fix_linter_security.sql:9,17,24` |
| 6 | **Materialized view + refresh function** | `supabase_migration_dashboard_mv.sql:5-31` |
| 7 | **نقش least-privilege `newray_app`** با `NOSUPERUSER NOBYPASSRLS` | `supabase_migration_least_privilege_role.sql:24-27` |
| 8 | **توابع context per-user** (`app_current_user_id`, `app_is_admin`) | `supabase_migration_rls_per_user.sql:4-31` |
| 9 | **set_config در API** برای انتقال hویت کاربر به DB | `scripts/lib/db-session.mjs:11-12` |
| 10 | **ستون‌های رزرو توسعه** (ext_text_01..30, ext_num, ext_date, ext_bool, custom_fields) | `supabase_migration_reserved_columns_all_tables.sql`، `supabase_migration_extensible_columns.sql` |
| 11 | **audit trail سراسری** با old_data/new_data JSON | `sql_data_change_audit.sql:6-15` |
| 12 | **RLS روی همه جداول فعال** (۷۰ جدول) | `schema_full.sql:5135-6834` |
| 13 | **Indexes روی FKهای پرکاربرد** (work_orders, part_requests, cartable_items, messages, etc.) | `supabase_migration_fk_and_filter_indexes.sql`، `db_hardening.sql:5-41` |
| 14 | **GIN trgm** برای جستجوی ilike روی equipment/parts/personnel | `supabase_migration_scale_indexes.sql:6-23` |
| 15 | **Trigger `set_generic_updated_at`** برای به‌روزرسانی خودکار `updated_at` | `schema_full.sql:507-514`، triggerهای `trg_*_updated_at` |
| 16 | **UNIQUE constraint روی tracking_code** در ۱۹ جدول | `schema_full.sql:5058+` (grep tracking_code_key) |
| 17 | **lookup tables** برای work_order_status/priorities/types، shifts، shift_types | `schema_full.sql:1950-2034`، `supabase_migration_work_order_status.sql` |
| 18 | **Schema documented** در `database_architecture_analysis.md` و `database_architecture_comparison.md` | docs/ |
| 19 | **استراتژی read-replica + PgBouncer** مستند شده | `docs/read-replica.md`، `docs/pgbouncer.example.ini` |
| 20 | **اسکریپت backup روزانه** با retention ۱۴ روز | `scripts/backup-db.ps1` |

---

## ۳) مشکلات

### 🔴 بحرانی (Critical)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| D1 | **RLS روی `personal_notes` کاملاً غیرفعال می‌شود** | `supabase/migrations/supabase_migration_personal_notes_anon.sql:6`، `supabase/migrations/supabase_migration_sync_tracking_codes_and_rls.sql:67` | ترتیب اجرای migrationها alphabetic است: `personal_notes_anon` (p) و `sync_tracking_codes` (s) هر دو **بعد از** `rls_per_user` (r) اجرا می‌شوند. `rls_per_user` policy مالک (`personal_notes_owner`) می‌سازد، اما migrationهای بعدی `ALTER TABLE public.personal_notes DISABLE ROW LEVEL SECURITY` را اجرا می‌کنند. **نتیجه نهایی**: RLS روی personal_notes خاموش است و هر کاربر authenticated می‌تواند یادداشت همه کاربران را بخواند/ویرایش/حذف کند. فیلتر `user_id` فقط در فرانت (`Notes.tsx:64`) اعمال می‌شود که با دور زدن فرانت قابل bypass است. | (1) حذف `supabase_migration_personal_notes_anon.sql` از migrations یا rename به `supabase_migration_personal_notes_DISABLED.sql`. (2) حذف خط ۶۷ از `sync_tracking_codes_and_rls.sql`. (3) اضافه کردن `FORCE ROW LEVEL SECURITY` روی personal_notes. (4) تست نهایی با `SELECT * FROM personal_notes` به‌عنوان newray_app. |
| D2 | **`schema_full.sql` با migrations drift دارد** | `supabase/schema_full.sql` (6856 خط) | (1) ستون‌های `ext_text_01..30` و `custom_fields` که توسط `reserved_columns_all_tables.sql` و `extensible_columns.sql` اضافه می‌شوند، در `schema_full.sql` نیستند (grep: 0 مورد). (2) Policyهای `personal_notes_owner`، `messages_participant`، `user_column_prefs_owner`، `cartable_reads_owner`، `system_logs_scoped` که توسط `rls_per_user.sql` و `db_integrity_comprehensive.sql` ساخته می‌شوند، در `schema_full.sql` نیستند — در عوض policyهای باز `USING (true) WITH CHECK (true)` برای همه جداول وجود دارد (line 5058-6736). (3) توابع `app_current_user_id`، `app_current_role`، `app_is_admin` در `schema_full.sql` نیستند. **نتیجه**: `schema_full.sql` به‌تنهایی snapshot کاملی از production نیست؛ `setup-fresh-db.mjs` آن را اعمال می‌کند سپس migrations اصلاح می‌کنند. اما اگر عملگری فقط `schema_full.sql` را روی DB جدید اعمال کند، DB ناامن و ناقص خواهد بود. | (1) regenerate `schema_full.sql` از DB production واقعی پس از اعمال همه migrations با `pg_dump --schema-only`. (2) یا حذف `schema_full.sql` و ساخت DB صفراً از migrations با ترتیب کنترل‌شده. (3) اضافه کردن تست CI که `pg_dump --schema-only` پس از اعمال migrations را با `schema_full.sql` diff می‌کند. |
| D3 | **Migrationهای hardening به‌صورت صریح skip می‌شوند** | `scripts/apply-all-migrations.mjs:13-18` | `SKIP` set شامل `supabase_migration_rls_hardening.sql`، `supabase_migration_rls_restrict_write_policies.sql`، `supabase_migration_database_architecture_report.sql`. دلیل (طبق comment در `rls_restrict_write_policies.sql:1-7`): اپ از `app_users` سفارشی استفاده می‌کند نه Supabase Auth، پس `auth.role()` همیشه `anon` است و policyهای `auth.role() in ('authenticated','service_role')` همه INSERT/UPDATE/DELETE را مسدود می‌کنند. این تصمیم قابل درک است اما به این معناست که **تنها لایه محافظ API است** و DB خود هیچ defense-in-depth ندارد. اگر کلید API یا session JWT leak شود، مهاجم مستقیم به DB وصل می‌شود و همه داده‌ها قابل خواندن/نوشتن. | (1) policy‌های `rls_per_user.sql` را به همه جداول حساس تعمیم دهید (نه فقط ۴ جدول). (2) `FORCE ROW LEVEL SECURITY` روی جداول حساس. (3) در API، برای جداول owner-scoped، فیلتر `WHERE user_id = $session.userId` را به `buildWhereClause` اضافه کنید (defense-in-depth). |
| D4 | **`FORCE ROW LEVEL SECURITY` استفاده نمی‌شود** | grep در `supabase/` = 0 مورد | Table ownerها RLS را bypass می‌کنند. `newray_app` owner جداول نیست (آنها توسط postgres ساخته شده‌اند)، پس در حالت پیش‌فرض مشکل نیست. اما اگر عملگری `ALTER TABLE ... OWNER TO newray_app` را اجرا کند (مثلاً برای انتقال ownership)، RLS کاملاً از بین می‌رود. همچنین اگر API به‌عنوان `postgres` (superuser) وصل شود (که default است طبق `local-api-server.mjs:69`)، تمام RLS bypass می‌شود. | (1) اضافه کردن `ALTER TABLE ... FORCE ROW LEVEL SECURITY` به جداول حساس (app_users, personal_notes, messages, system_logs, data_change_audit, user_column_preferences, cartable_item_reads). (2) در `setup-newray-app-role.mjs`، اطمینان از `NOBYPASSRLS` (که هست). (3) در production، API باید حتماً با `newray_app` وصل شود نه `postgres`. |
| D5 | **`dashboard_mv.sql` توسط `dashboard_stats.sql` override می‌شود** | `supabase/migrations/supabase_migration_dashboard_mv.sql:33-53`، `supabase/migrations/supabase_migration_dashboard_stats.sql:4-23` | هر دو فایل `CREATE OR REPLACE FUNCTION public.get_dashboard_stats(text)` را تعریف می‌کنند. ترتیب alphabetic: `dashboard_mv` (m) قبل از `dashboard_stats` (s). پس `dashboard_stats.sql` آخر اجرا می‌شود و نسخه MV-backed را با نسخه direct-count جایگزین می‌کند. **نتیجه**: `mv_dashboard_stats` ساخته می‌شود و `refresh_dashboard_stats_mv()` وجود دارد اما `get_dashboard_stats()` از آن استفاده نمی‌کند — مستقیماً `COUNT(*)` می‌زند. MV بیهوده است و کوئری dashboard روی جداول بزرگ کند می‌شود. | (1) حذف `supabase_migration_dashboard_stats.sql` از migrations. (2) یا rename به `supabase_migration_dashboard_stats_legacy.sql` و اضافه به SKIP list. (3) تست نهایی: `SELECT prosrc FROM pg_proc WHERE proname='get_dashboard_stats'` باید به mv_dashboard_stats ارجاع دهد. |
| D6 | **audit trigger actor شکسته — `changed_by` همیشه `'app-local-user'`** | `supabase/migrations/sql_data_change_audit.sql:49-53`، `supabase/schema_full.sql:75-79` | trigger از `current_setting('request.jwt.claim.sub', true)` استفاده می‌کند، اما `local-api-server.mjs` از طریق `db-session.mjs` فقط `app.user_id` و `app.role` را set می‌کند (نه `request.jwt.claim.sub`). **نتیجه**: تمام رکوردهای `data_change_audit` با `changed_by='app-local-user'` ثبت می‌شوند — هیچ شناسه کاربر واقعی. audit trail برای accountability بی‌فایده است. (همچنین توسط security-reviewer به‌عنوان M6 یادداشت شد.) | (1) در `audit_data_change()`: `actor := coalesce(nullif(current_setting('app.user_id', true), ''), nullif(current_setting('request.jwt.claim.sub', true), ''), 'app-local-user');` (2) برای legacy رکوردها، migration برای UPDATE با IP/username از system_logs. |

### 🟠 بالا (High)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| D7 | **۴۲ از ۶۳ FK بدون `ON DELETE` (default `NO ACTION`)** | `supabase/schema_full.sql` (grep ON DELETE = 20، total FK = 63) | ۱۴ FK به `app_users(id)` بدون ON DELETE: `work_orders_requester_id`، `cartable_items_assignee_id`، `cartable_items_initiator_id`، `equipment_runtime_hours_created_by`، `lab_reports_operator_id`، `meeting_minutes_creator_id`، `part_requests_requester_id`، `performance_evaluations_evaluator_id`، `purchase_requests_requester_id`، `scale_reports_operator_id`، `technical_suggestions_user_id`، `warehouse_reports_operator_id`، `work_orders_requester_id`، `work_permits_approver_id`، `work_permits_requester_id`. **نتیجه**: حذف یک کاربر `app_users` با خطای FK fail می‌شود مگر اینکه همه رکوردهای child اول پاک شوند. soft-delete یا `ON DELETE SET NULL` مناسب‌تر است. `db_integrity_comprehensive.sql` فقط ۴ FK (`messages_sender_id`، `messages_receiver_id`، `shift_reports_supervisor_id`، `factory_goods_exits_requester_id`، `service_repair_requests_requester_id`، `personnel_missions_requester_id`، `system_logs_user_id`، `import_tool_profiles_created_by/updated_by`، `workflow_history_actor_id`) را به `SET NULL` تغییر می‌دهد — بقیه باز هم مشکل دارند. | (1) migration جدید: `ALTER TABLE ... ALTER CONSTRAINT ... ON DELETE SET NULL` برای ۱۴ FK به app_users. (2) برای جداول transactional (work_orders, part_requests)، در عوض soft-delete با `deleted_at timestamptz` پیاده کنید. |
| D8 | **ستون‌های تاریخ به‌صورت `text` نه `date`/`timestamptz`** | `schema_full.sql:797,958,1021,1083,1176,1386,1470,1490,1626,1663,1684,1709,1899,1953` و کلی دیگر | `report_date`، `request_date`، `meeting_date`، `shift_date`، `exit_date`، `next_run_date`، `last_run_date`، `request_time`، `report_time` همگی `text`. **مشکلات**: (1) range query با string comparison که با فرمت‌های مختلف (مثل `1403/05/12` vs `2024-08-02`) خراب می‌شود. (2) timezone handling ندارد. (3) `DATE_TRUNC`، `EXTRACT`، arithmetic date کار نمی‌کنند. (4) ایندکس روی text به همان اندازه B-tree است اما عملگرهای date (`>`, `<`, `BETWEEN`) روی string lexicographic کار می‌کنند که فقط با فرمت یکدست درست است. (5) `LIKE '%' || today_input || '%'` در `get_dashboard_stats` (schema_full.sql:161) نیز روی text کار می‌کند اما در فرمت‌های مختلف ناپایدار است. | (1) migration: `ALTER TABLE ... ALTER COLUMN report_date TYPE date USING NULLIF(trim(report_date), '')::date` با backfill از تبدیل شمسی به میلادی. (2) اگر شمسی نگه می‌دارید، حداقل فرمت را ISO (`YYYY-MM-DD`) استاندارد کنید. (3) برای `*_time`، `time` یا `interval` به‌جای `text`. |
| D9 | **`newray_app_all` policy wide-open روی همه جداول** | `supabase/migrations/supabase_migration_newray_app_rls.sql:26-29` | policy `FOR ALL TO newray_app USING (true) WITH CHECK (true)` روی هر جدول RLS-enabled ساخته می‌شود. این یعنی نقش API می‌تواند همه رکوردها را بخواند/بنویسد. `rls_per_user.sql` فقط روی ۴ جدول (`personal_notes`, `messages`, `user_column_preferences`, `cartable_item_reads`) این policy را DROP می‌کند و policy مالک می‌سازد. **بقیه ۶۶ جدول wide-open برای newray_app باقی می‌مانند**. (توسط security-reviewer C3 نیز یادداشت شد.) | (1) برای جداول owner-scoped (مثل `system_logs`, `data_change_audit`) policy مشابه `messages_participant` بسازید. (2) برای جداول shared که فقط ادمین باید write کند، policy `USING (true) WITH CHECK (app_is_admin())` (read=all, write=admin). (3) برای جداول lookup (work_order_status و ...) policy read=all, write=admin. |
| D10 | **عدم وجود migration tracking table** | `scripts/apply-all-migrations.mjs:60-79` | اسکریپت همه فایل‌های `.sql` در `supabase/migrations/` را به ترتیب alphabetic اجرا می‌کند، بدون اینکه بداند کدام قبلاً اعمال شده. idempotency به `IF NOT EXISTS` و `CREATE OR REPLACE` اتکا دارد. اگر migration غیر idempotent باشد (مثلاً `ALTER TABLE ... ADD COLUMN` بدون `IF NOT EXISTS` در `supabase_migration_column_order.sql:2-3` که درست است، اما `supabase_migration_inspection_master_unify.sql:3-4` که درست است، یا `supabase_fix_report_definitions.sql:32` که `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` بدون guard)، اجرای مجدد `db:migrate` می‌تواند fail یا رفتار غیرمنتظره دهد. همچنین اگر migration‌ای حذف یا rename شود، نمی‌دانیم کدام اعمال شده. | (1) ایجاد `schema_migrations(filename text PRIMARY KEY, applied_at timestamptz DEFAULT now(), checksum text)`. (2) در `apply-all-migrations.mjs`: قبل از اجرای هر فایل، چک `SELECT 1 FROM schema_migrations WHERE filename=$1`؛ پس از موفقیت، INSERT. (3) محاسبه checksum (md5 فایل) برای تشخیص تغییر. (4) مشابه Supabase CLI `supabase_migrations.schema_migrations`. |
| D11 | **عدم وجود rollback/down migration** | grep `rollback|down.sql|revert` در `supabase/` = 0 | هیچ فایل rollback وجود ندارد. اگر migration‌ای در production خرابی ایجاد کند، تنها راه game-over → restore از backup. در 74 فایل migration، فقط `DROP POLICY IF EXISTS` و `CREATE OR REPLACE` برای idempotency forward وجود دارد. در سطح enterprise، ابزارهایی مثل Flyway/Liquibase/atlas migrate standard هستند. | (1) معرفی atlas یا sqitch برای versioned migrations با up/down. (2) یا حداقل برای migrationهای مخرب (مثل `db_integrity_comprehensive.sql` که `ALTER TABLE messages ALTER COLUMN sender_id TYPE uuid` می‌کند)، یک rollback script بنویسید که schema را به قبل برمی‌گرداند. (3) تست rollback در staging قبل از production. |
| D12 | **`get_next_tracking_code` race condition** | `supabase/schema_full.sql:201-276`، `supabase_migration_db_hardening.sql:51-127` | تابع `SELECT tracking_code ... ORDER BY tracking_code DESC LIMIT 1` سپس `+1` می‌کند. در concurrent insert، دو تراکنش همزمان ممکن است همان `last_code` را بخوانند و همان کد بعدی را تولید کنند. UNIQUE constraint روی `tracking_code` در ۱۹ جدول (`schema_full.sql` grep `tracking_code_key UNIQUE`) باعث fail شدن insert دوم می‌شود، اما caller باید retry کند. هیچ retry logic در API یا frontend دیده نشد. | (1) استفاده از `pg_advisory_xact_lock(hashtext(prefix_input))` در ابتدای تابع. (2) یا استفاده از sequence per prefix. (3) یا `INSERT ... ON CONFLICT (tracking_code) DO NOTHING` با retry در API. (4) یا transition به `tracking_codes` table با `nextval`. |
| D13 | **`exec_read_only_query` و `get_report_matrix_cell_value` SQL injection risk** | `supabase/schema_full.sql:124-142`، `supabase/migrations/supabase_migration_report_matrix_cell_query.sql:307-329` | (1) `exec_read_only_query`: فقط چک می‌کند query با `SELECT` شروع شود، سپس در subquery wrap و `EXECUTE` می‌کند. مطمئناً `SELECT * FROM app_users` (شامل password_hash) را اجرا می‌کند. API gate (`ADMIN_ONLY_RPC`) آن را به admin محدود می‌کند، اما اگر admin account compromise شود، exfiltration کامل. (2) `get_report_matrix_cell_value`: چک می‌کند `!~* '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|GRANT|REVOKE|EXECUTE)\s'`، اما این قابل bypass است (مثلاً `SELECT * FROM app_users; DROP TABLE x` اگر PG multi-statement را در EXECUTE قبول کند — که معمولاً قبول نمی‌کند، اما `WITH` clause یا `CASE WHEN` mischief ممکن است). (توسط security-reviewer H7 نیز یادداشت شد.) | (1) `REVOKE EXECUTE ON exec_read_only_query, get_report_matrix_cell_value FROM anon, authenticated`. (2) allowlist صریح جدول/ستون برای این توابع. (3) استفاده از `pg_read_only_user` با محدودیت schema. (4) برای `get_report_matrix_cell_value`، query را parse و فقط SELECT با allowlist جدول اجازه دهید. |
| D14 | **`app_users.password` column همچنان وجود دارد (legacy plain text)** | `supabase/schema_full.sql:717`، `supabase/migrations/supabase_migration_password_security.sql` | ستون `password text` همچنان در schema باقی مانده. `password_security.sql` فقط comment می‌گذارد و یک index روی `password_hash` می‌سازد، اما `password` را drop نمی‌کند. `migrate-passwords.mjs` پسوردهای plain را به hash تبدیل و `password = NULL` می‌کند، اما ستون باقی می‌ماند. اگر عملگری مستقیماً `INSERT INTO app_users (..., password) VALUES (..., 'plain')` بزند، password plain ذخیره می‌شود. `verifyPassword` در `password-auth.mjs:30-32` fallback به plain-text مقایسه دارد. | (1) پس از اطمینان از migration همه کاربران (با query `SELECT count(*) FROM app_users WHERE password IS NOT NULL` = 0)، `ALTER TABLE app_users DROP COLUMN password`. (2) در حین transition، CHECK constraint: `ALTER TABLE app_users ADD CONSTRAINT password_must_be_null CHECK (password IS NULL)`. (3) trigger BEFORE INSERT/UPDATE که `password` را reject کند. |
| D15 | **`verify_password_hash` در DB fallback به plain-text دارد** | `supabase/schema_full.sql:602-614`، `supabase/migrations/supabase_migration_auth_rpc.sql:29-32` | تابع `verify_password_hash`: `IF stored_hash NOT LIKE '$%$%$%' THEN RETURN input_password = stored_hash; END IF;`. این یعنی اگر `password_hash` شامل hash نباشد، مقایسه متنی ساده انجام می‌شود. `login_app_user` RPC (در `auth_rpc.sql:29-32`) از `COALESCE(NULLIF(u.password_hash, ''), NULLIF(u.password, ''))` استفاده می‌کند — یعنی اگر `password_hash` خالی باشد، از `password` (plain) استفاده می‌کند. این backward-compatibility در صورت leak DB خطرناک است. (توسط security-reviewer H3 نیز یادداشت شد.) | (1) پس از migration کامل، DROP این fallback. (2) `verify_password_hash` فقط bcrypt قبول کند، در غیر این صورت RAISE EXCEPTION. (3) `login_app_user` فقط `password_hash` را چک کند، نه `password`. |

### 🟡 متوسط (Medium)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| D16 | **۳۰ ستون `ext_text_*` روی هر جدول — over-engineering** | `supabase/migrations/supabase_migration_reserved_columns_all_tables.sql:13-19` | این migration ۳۰ ستون `ext_text_01..30` به هر جدول public اضافه می‌کند (یعنی 70 table × 30 column = 2100 nullable text column). `custom_fields jsonb` نیز اضافه می‌شود. این به storage overhead قابل توجهی منجر می‌شود (حتی با TOAST، هر tuple بزرگ‌تر). `extensible_columns.sql` هدفمندتر است (فقط 9 جدول پرکاربرد). | (1) حذف `reserved_columns_all_tables.sql` از migrations. (2) نگه داشتن `extensible_columns.sql` برای جداول پرکاربرد. (3) برای بقیه، از `custom_fields jsonb` استفاده کنید که فقط اگر استفاده شود، فضای واقعی می‌گیرد. |
| D17 | **Strategy backup ضعیف** | `scripts/backup-db.ps1:34` | `pg_dump --no-owner --no-privileges \| gzip` روزانه. (1) هیچ base backup + WAL archiving برای PITR (Point-in-Time Recovery). (2) هیچ encryption روی backup file. (3) retention فقط ۱۴ روز. (4) هیچ off-site replication. (5) هیچ backup integrity verification. (6) هیچ testing از restore. اگر ransomware یا DB corruption اتفاق بیفتد، حداقل ۱۴ روز داده از دست می‌رود. | (1) استفاده از `pg_basebackup` + `archive_mode = on` + `archive_command` برای WAL. (2) encrypt با `age` یا `gpg --symmetric`. (3) upload به S3/MinIO با lifecycle policy. (4) retention 30 روز + monthly snapshot برای 12 ماه. (5) اسکریپت تست restore هفتگی. (6) `pg_verifybackup` برای integrity. |
| D18 | **mv_dashboard_stats refresh دستی است** | `scripts/cron-refresh-dashboard.mjs`، `docs/read-replica.md:21` | refresh به cron external یا PM2 وابسته است. اگر cron stop شود، dashboard stale می‌شود. هیچ `pg_cron` extension در DB نیست. | (1) `CREATE EXTENSION pg_cron;` و `cron.schedule('refresh_dashboard', '*\/5 * * * *', 'SELECT public.refresh_dashboard_stats_mv()');`. (2) یا pgAgent. (3) monitor با `SELECT * FROM mv_dashboard_stats` برای staleness (`refreshed_at < now() - interval '10 minutes'`). |
| D19 | **هیچ partitioning برای audit/log tables** | `data_change_audit`, `system_logs`, `workflow_history` | این جداول بدون حد رشد می‌کنند. در 200 کاربر با فعالیت متوسط، در یک سال می‌توانند به میلیون‌ها رکورد برسند. هیچ partitioning ماهانه، هیچ retention policy، هیچ archive. | (1) `CREATE TABLE data_change_audit (...) PARTITION BY RANGE (changed_at)` با partition ماهانه. (2) retention policy: delete partition‌های > 90 روز. (3) برای audit قانونی، archive به cold storage (S3 Glacier). (4) `pg_partman` برای automate. |
| D20 | **denormalized name fields بدون sync trigger** | `work_orders.requester_name`، `work_orders.equipment_name`، `shift_reports.supervisor_name`، `projects.manager_name` و صدها مورد دیگر | این ستون‌ها در کنار FK وجود دارند (مثلاً `requester_id` + `requester_name`). اگر `app_users.username` یا `personnel.full_name` تغییر کند، این ستون‌ها stale می‌شوند. هیچ trigger برای sync. | (1) trigger AFTER UPDATE ON app_users: UPDATE work_orders SET requester_name = NEW.username WHERE requester_id = NEW.id. (2) یا حذف این ستون‌ها و JOIN در query. (3) اگر برای گزارش‌گیری performance نگه می‌دارید، materialized view با refresh. |
| D21 | **Schema naming یکدست نیست** | grep `created_by text` vs `created_by uuid` | `report_definitions.created_by text` (schema_full.sql:1605)، اما `import_tool_profiles.created_by uuid` (migrated). `workflow_history.actor_id text` در schema_full.sql اما به uuid تغییر می‌کند در `db_integrity_comprehensive.sql`. این نشان می‌دهد schema در طول زمان تکامل یافته اما یکدست‌سازی انجام نشده. | (1) audit کامل: `SELECT table_name, column_name, data_type FROM information_schema.columns WHERE column_name IN ('created_by','updated_by','actor_id','user_id')`. (2) migration برای یکدست‌سازی به `uuid`. |
| D22 | **`set_config(..., true)` در transaction اما connection reuse** | `scripts/lib/db-session.mjs:11-12` | `set_config('app.user_id', $1, true)` با `is_local=true` فقط در transaction فعلی اعمال می‌شود. اگر `queryWithSession` بعد از `COMMIT` بدون `ROLLBACK` پایان یابد، config از session پاک می‌شود. این درست است. اما اگر query با خطا fail شود و `ROLLBACK` اجرا شود، config هم پاک می‌شود (که درست است). مشکل: اگر connection به pool برگردد و سپس query دیگری بدون session (مثلاً login) از همان connection استفاده کند، config قبلی پاک شده. **اما** `set_config(..., true)` فقط local به transaction است نه session، پس درست است. این فقط یک reminder است که `set_config(..., false)` (session-level) اشتباه است و نباید استفاده شود. | مستندسازی در comment. اطمینان از اینکه همه query‌ها از `queryWithSession` یا `withSessionClient` عبور کنند. در `handleAuthLogin` (line 630+) از `pool.query` مستقیم استفاده می‌شود که session context ندارد — درست است چون هنوز session نیست. |
| D23 | **pg_dump نسخه 18.4 — در صورت production روی PG 16 درcompatibility** | `supabase/schema_full.sql:7-8`، `scripts/backup-db.ps1:28` | schema_full.sql با pg_dump 18.4 dump شده. اگر production PG 16 باشد، `SET transaction_timeout = 0;` (line 13) که PG 17+ است، خطا می‌دهد. setup-fresh-db.mjs این SET را strip نمی‌کند (فقط `\` directives را strip می‌کند). | (1) در `setup-fresh-db.mjs`، filter کن `SET transaction_timeout` را هم. (2) یا upgrade production به PG 17+. (3) یا dump با pg_dump نسخه production. |
| D24 | **CORS `*` + DB name leak در health** | `scripts/local-api-server.mjs:86,1056` | (توسط security-reviewer H1/H6 یادداشت شد.) از منظر DB، این به این معناست که هر سایتی می‌تواند با API key (که در bundle فرانت embed شده) به DB queries بزند. | محدود CORS به origin واقعی. حذف `db: DB.database` از health response. |

### 🟢 پایین (Low)

| # | عنوان | فایل/خط | توضیح | توصیه |
|---|-------|---------|-------|-------|
| D25 | **هیچ schema separation برای ماژول‌ها** | `public.*` برای همه 70 جدول | برای schema 70-table، namespacing با schema (مثلاً `hr.personnel`، `maintenance.work_orders`، `reports.report_definitions`) خوانایی و مدیریت را بهبود می‌بخشد. RLS و grants نیز per-schema قابل اعمال است. | migration تدریجی: CREATE SCHEMA hr, maintenance, reports؛ ALTER TABLE SET SCHEMA. |
| D26 | **`pg_stat_statements` enabled اما monitoring ندارد** | `supabase/schema_full.sql:26` | extension ساخته شده اما هیچ dashboard یا اسکریپت برای surface slow queries. | (1) Grafana/Prometheus + postgres_exporter. (2) یا حداقل `scripts/db-slow-queries.mjs` که `pg_stat_statements` را query می‌کند. |
| D27 | **view `v_work_orders_list` بدون index روی JOIN** | `supabase/migrations/supabase_migration_fix_linter_security.sql:8-14` | view روی `work_orders JOIN equipment` است. ایندکس روی `equipment.id` (PK) هست، اما `work_orders.equipment_id` هم ایندکس دارد (`ix_work_orders_equipment_id`). view درست است. | بدون اقدام. |
| D28 | **`sql_data_change_audit.sql` policy باز برای INSERT/SELECT** | `supabase/migrations/sql_data_change_audit.sql:26-36` | policy `using (true)` برای SELECT و `with check (true)` برای INSERT به `anon, authenticated`. هر کاربر authenticated می‌تواند رکورد audit جعلی INSERT کند. (توسط security-reviewer M8 یادداشت شد.) | (1) `REVOKE INSERT ON data_change_audit FROM anon, authenticated`. (2) INSERT فقط از طریق trigger SECURITY DEFINER. (3) SELECT به admin محدود. |
| D29 | **dbSchema.ts حاوی loop با `Enable all access` policy** | `dbSchema.ts:605-618` | این فایل legacy برای Supabase Cloud SQL Editor است و در انتهای آن loop روی همه جداول `CREATE POLICY "Enable all access" ON %I FOR ALL USING (true) WITH CHECK (true)` می‌سازد. اگر عملگی آن را در Supabase Cloud اجرا کند، همه policyهای محدودکننده را override می‌کند. | (1) حذف این loop از `dbSchema.ts`. (2) یا مستندسازی صریح که این فایل فقط برای dev/test است. (3) انتقال به migration با comment warning. |
| D30 | **`supabase_verify_app_settings.sql` migration نیست — فقط SELECT** | `supabase/migrations/supabase_verify_app_settings.sql` | این فایل فقط `SELECT` است، در پوشه migrations قرار دارد و توسط `apply-all-migrations.mjs` اجرا می‌شود (نه در SKIP list). بی‌ضرر اما بیهوده. | (1) انتقال به `scripts/verify-app-settings.sql` یا حذف. |
| D31 | **`supabase_schema.sql` خالی است** | `supabase/migrations/supabase_schema.sql` (0 خط) | فایل خالی در پوشه migrations. `apply-all-migrations.mjs` آن را اجرا می‌کند (no-op). | حذف فایل. |
| D32 | **seed-admin.mjs الگوی خطرناک — `--reset-admin` همیشه admin/admin** | `scripts/seed-admin.mjs:29,57-101`، `scripts/lib/bootstrap-admin.mjs:2-3` | `npm run db:reset-admin` همیشه پسورد admin را به `admin/admin` بازنشانی می‌کند. اگر در production server موجود باشد، اپراتور می‌تواند به‌طور ناخواسته پسورد admin را به مقدار قابل حدس برگرداند. (توسط security-reviewer C6/L7 یادداشت شد.) | (1) require `ALLOW_DANGEROUS_RESET=1` env. (2) تولید پسورد تصادفی و چاپ در stdout یک‌بار. (3) انتقال این اسکریپت به dev-only repository. |
| D33 | **`reset-app-user-passwords.mjs` تمام پسوردها را به 123456 یا کد پرسنلی** | `scripts/reset-app-user-passwords.mjs:50-61` | این اسکریپت همه کاربران را به پسورد پیش‌فرض (123456 یا کد پرسنلی) بازنشانی می‌کند. اگر در production اجرا شود، همه accountها قابل compromise هستند. | همانند D32. |

---

## ۴) تحلیل RLS — وضعیت نهایی پس از اعمال همه migrationها

بر اساس ترتیب alphabetic اجرای migrationها توسط `apply-all-migrations.mjs`:

### personal_notes (🚨 بحرانی)
- `db_integrity_comprehensive.sql`: `ENABLE ROW LEVEL SECURITY` (line 236)
- `rls_per_user.sql`: `DROP POLICY IF EXISTS newray_app_all` + `CREATE POLICY personal_notes_owner FOR ALL TO newray_app USING (app_is_admin() OR user_id = app_current_user_id())` (line 53-57) ✅
- `personal_notes_anon.sql`: `DISABLE ROW LEVEL SECURITY` (line 6) ❌ (override)
- `sync_tracking_codes_and_rls.sql`: `DISABLE ROW LEVEL SECURITY` (line 67) ❌ (override دوباره)
- **وضعیت نهایی**: RLS خاموش. هر کاربر newray_app می‌تواند همه یادداشت‌ها را بخواند.

### messages (🟡 متوسط — policy متضاد اما نه بحرانی)
- `db_integrity_comprehensive.sql`: `DROP POLICY IF EXISTS newray_app_all`, `DROP POLICY IF EXISTS messages_anon_all`, سپس `CREATE POLICY messages_participant FOR ALL TO newray_app USING (app_is_admin() OR sender_id = app_current_user_id() OR (receiver_type='USER' AND receiver_id = app_current_user_id()))` (line 254-265) ✅
- `sync_tracking_codes_and_rls.sql`: `CREATE POLICY messages_anon_all FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)` (line 75) ❌ (override برای anon/authenticated اما newray_app را تحت تاثیر قرار نمی‌دهد)
- **وضعیت نهایی**: برای newray_app (API role)، policy مالک اعمال می‌شود ✅. برای anon/authenticated (Supabase Cloud)، policy باز اعمال می‌شود.

### system_logs (🟡 متوسط)
- `db_integrity_comprehensive.sql`: `DROP POLICY IF EXISTS newray_app_all`, `CREATE POLICY system_logs_scoped FOR ALL TO newray_app USING (app_is_admin() OR user_id = app_current_user_id())` (line 299-302) ✅
- **وضعیت نهایی**: برای newray_app policy مالک اعمال می‌شود ✅.

### 66 جدول دیگر (🟠 بالا)
- `newray_app_rls.sql`: policy `newray_app_all FOR ALL TO newray_app USING (true) WITH CHECK (true)` روی هر جدول RLS-enabled ❌
- `rls_per_user.sql` فقط روی 4 جدول این را DROP می‌کند.
- **وضعیت نهایی**: 66 جدول wide-open برای newray_app.

### `is_current_user_admin()` (توضیح)
- تعریف در `rls_hardening.sql` (که SKIP می‌شود) — پس در production وجود ندارد.
- `app_is_admin()` در `rls_per_user.sql` تعریف می‌شود و `current_setting('app.role', true)` را چک می‌کند.
- API در `db-session.mjs` این setting را set می‌کند.
- **نتیجه**: `is_current_user_admin()` در production کار نمی‌کند، اما `app_is_admin()` کار می‌کند (اگر API session ارسال کند).

---

## ۵) تحلیل Index Coverage

### ایندکس‌های موجود (۱۶۸ ایندکس در schema_full.sql + migrationهای اضافه)
- ✅ همه PKها (auto-index)
- ✅ همه UNIQUE constraintها (auto-index)
- ✅ FKهای پرکاربرد: `work_orders.requester_id/equipment_id/location_id/status`، `cartable_items.assignee_id/initiator_id/status/module/tracking_code`، `part_requests.requester_id/status/work_order_id/tracking_code`، `messages.sender_id/receiver_id/created_at`
- ✅ filter/sort: `created_at DESC` روی اکثر جداول، `tracking_code` با partial index (WHERE NOT NULL)
- ✅ GIN trgm: `equipment.code/name`، `parts.code/name`، `personnel.personnel_code/full_name`
- ✅ partial: `ix_pm_plans_is_active WHERE is_active = true`، `ix_org_chart_parent WHERE parent_id IS NOT NULL`
- ✅ composite: `ix_part_categories_name_parent (name, COALESCE(parent_id, '00000000...'))`، `ix_equipment_runtime_hours_code_date (equipment_code, work_date)`

### ایندکس‌های پیشنهادی که نیستند
| جدول | ستون | دلیل |
|------|------|------|
| `data_change_audit` | `(table_name, changed_at DESC)` composite | query audit by table + time |
| `cartable_items` | `(assignee_id, status, created_at DESC)` composite | کارتابل کاربر |
| `work_orders` | `(status, request_date DESC)` composite | داشبورد + لیست |
| `report_records` | `(definition_id, report_date DESC)` composite | گزارشات داینامیک |
| `messages` | `(receiver_id, created_at DESC)` composite | inbox کاربر |

### Over-indexing risk
- ۱۶۸ ایندکس روی 70 جدول = میانگین 2.4 ایندکس به ازای هر جدول (غیر از PK). برای جداول transactional بزرگ (work_orders, part_requests, cartable_items) تعداد بالاتر است. هر ایندکس overhead write دارد. برای حجم 50k تجهیز و 200 کاربر، قابل قبول. اما برای جدول `data_change_audit` که در هر INSERT/UPDATE/DELETE trigger می‌خورد، تعداد ایندکس‌ها (3 ایندکس: table_name, changed_at, record_id) باید بررسی شود.

---

## ۶) تحلیل یکپارچگی داده

### CHECK constraintها (50 مورد در schema_full.sql)
- اکثراً روی `operation` در `data_change_audit` و NOT NULL.
- ❌ هیچ CHECK روی `app_users.role` (مثلاً `role IN ('ADMIN', 'USER', 'OPERATOR')`).
- ❌ هیچ CHECK روی `work_orders.status`، `work_orders.priority`، `work_orders.work_type` (free text).
- ❌ هیچ CHECK روی `app_users.username` (مثلاً length یا format).
- ❌ هیچ CHECK روی `email`-like columns (نه در این schema).
- ❌ هیچ CHECK روی `tracking_code` format.
- ❌ هیچ CHECK روی numeric ranges (مثلاً `quantity > 0`، `progress BETWEEN 0 AND 100`).

### UNIQUE constraintها (47 مورد)
- ✅ `app_users.username`
- ✅ `tracking_code` در 19 جدول
- ✅ `coding_formats.prefix_value`
- ✅ `evaluation_periods.title`
- ✅ composite: `announcement_acknowledgments (user_id, app_settings_id)`، `cartable_item_reads (cartable_item_id, user_id)`، `group_permissions (group_id, permission_key)`، `user_permission_overrides (user_id, permission_key)`، `field_column_mappings (entity_table, field_key)`
- ❌ `equipment.code` UNIQUE نیست (در schema_full.sql فقط NOT NULL). در `db_integrity_comprehensive.sql` هم UNIQUE اضافه نشده. ممکن است duplicate code وجود داشته باشد.
- ❌ `personnel.personnel_code` UNIQUE نیست.

### Soft delete
- ❌ هیچ ستون `deleted_at` یا `is_deleted` روی هیچ جدول.
- همه حذف‌ها hard delete. در صورت اشتباه، فقط از backup قابل بازیابی.

---

## ۷) تحلیل Performance

### Materialized Views
- ✅ `mv_dashboard_stats` (singleton_id, open_work_orders, part_requests, emergency, active_pm_plans, pending_purchases, pending_permits, refreshed_at)
- ✅ `refresh_dashboard_stats_mv()` با `CONCURRENTLY` و fallback
- ❌ refresh دستی (D18)
- ❌ override توسط `dashboard_stats.sql` (D5)

### Query Cache در API
- `scripts/lib/query-cache.mjs`: cache 30s برای `equipment` table GET (default). قابل extend با env `LOCAL_API_CACHE_TABLES`.
- LRU با max 500 entries.
- invalidation در POST/PATCH/DELETE.
- ❌ برای جداول پویا (cartable_items, messages) cache غیرفعال است (درست).

### N+1 Risk
- ✅ Embed‌ها در `handleTableGet` به‌صورت subquery در SELECT هستند (line 528-540)، نه loop. N+1 وجود ندارد.
- ✅ `fetchAppUserById` single query.
- ❌ `fetchAppUserByUsername` در login یک query است، اما اگر frontend برای لیست کاربران embed personnel بزند، subquery per row است (نه N+1 در API، اما در DB).

### Pagination
- ✅ `LIMIT`/`OFFSET` با `MAX_API_LIMIT = 5000` (cap).
- ✅ `Content-Range` header برای supabase-js compatibility.
- ❌ keyset pagination (cursor) پیاده نشده. برای جداول بزرگ با offset بالا (مثلاً `OFFSET 100000`) کند می‌شود.

---

## ۸) توصیه‌های مشخص (اولویت‌بندی شده)

### P0 (بحرانی — پیش از go-live)
1. **حذف یا rename `supabase_migration_personal_notes_anon.sql`** و حذف line 67 از `supabase_migration_sync_tracking_codes_and_rls.sql` تا RLS روی personal_notes فعال بماند. (D1)
2. **حذف یا rename `supabase_migration_dashboard_stats.sql`** تا `dashboard_mv.sql` override نشود. (D5)
3. **اصلاح `audit_data_change()` trigger** برای استفاده از `current_setting('app.user_id', true)` به‌جای `request.jwt.claim.sub`. (D6)
4. **اضافه کردن `FORCE ROW LEVEL SECURITY`** به جداول حساس: `app_users`, `personal_notes`, `messages`, `system_logs`, `data_change_audit`, `user_column_preferences`, `cartable_item_reads`. (D4)
5. **regenerate `schema_full.sql`** از DB production واقعی پس از اعمال همه migrations با `pg_dump --schema-only`. (D2)
6. **اصلاح `verify_password_hash` و `login_app_user`** برای حذف fallback plain-text پس از اطمینان از migration کامل. (D14, D15)

### P1 (بالا — هفته اول production)
7. **ایجاد `schema_migrations` tracking table** و اصلاح `apply-all-migrations.mjs` برای skip فایل‌های قبلاً اعمال شده. (D10)
8. **اضافه کردن prefix عددی** (مثل `001_`, `002_`) به migration‌ها برای explicit ordering. (D10)
9. **migration جدید: `ON DELETE SET NULL`** برای 14 FK به `app_users` بدون ON DELETE. (D7)
10. **migration برای `app_users.role` CHECK constraint** (مثلاً `role IN ('ADMIN', 'USER', 'OPERATOR', 'MANAGER')`). (D16)
11. **migration برای `equipment.code` و `personnel.personnel_code` UNIQUE**. (D16)
12. **`REVOKE EXECUTE ON exec_read_only_query, get_report_matrix_cell_value FROM anon, authenticated`** و grant فقط به newray_app. (D13)
13. **`REVOKE INSERT ON data_change_audit FROM anon, authenticated`**. (D28)
14. **backup با `pg_basebackup` + WAL archiving + encryption**. (D17)
15. **`pg_cron` برای refresh خودکار MV dashboard**. (D18)
16. **concurrency-safe کردن `get_next_tracking_code`** با `pg_advisory_xact_lock`. (D12)

### P2 (متوسط — ماه اول)
17. **migrate ستون‌های `*_date text` به `date`/`timestamptz`** با backfill از تبدیل شمسی به میلادی. (D8)
18. **`DROP COLUMN password` از app_users** پس از اطمینان از migration کامل. (D14)
19. **partitioning `data_change_audit` و `system_logs` ماهانه** با retention 90 روز. (D19)
20. **trigger برای sync denormalized name fields** (`requester_name`, `equipment_name` و ...). (D20)
21. **حذف `reserved_columns_all_tables.sql`** و نگه داشتن `extensible_columns.sql` target‌شده. (D16)
22. **keyset pagination** برای جداول بزرگ. (Pagination)
23. **audit کامل ستون‌های `created_by`/`updated_by`/`actor_id`** برای یکدست‌سازی نوع. (D21)
24. **`pg_stat_statements` monitoring** با Grafana یا اسکریپت. (D26)

### P3 (پایین — فاز بعدی)
25. **schema-based namespacing** (hr, maintenance, reports, system). (D25)
26. **soft-delete با `deleted_at`** برای جداول حساس. (Soft delete)
27. **atlas یا sqitch** برای versioned migrations با up/down. (D11)
28. **حذف `dbSchema.ts` legacy loop** یا مستندسازی صریح dev-only. (D29)
29. **حذف فایل‌های خالی/بیهوده** (`supabase_schema.sql`، `supabase_verify_app_settings.sql`). (D30, D31)
30. **gate کردن `db:reset-admin` و `db:reset-passwords` با `ALLOW_DANGEROUS_RESET=1`**. (D32, D33)

---

## ۹) جمع‌بندی نهایی

معماری دیتابیس رای‌نو **پایه قوی** دارد: schema یکدست (UUID PK)، FKهای صریح، audit trail سراسری، least-privilege role، توابع context per-user، materialized view، GIN trgm برای جستجوی فارسی، و مستندسازی معماری. این سطح بلوغ در پروژه‌های داخلی نادر است.

اما **چند ضعف بحرانی** وجود دارد که پیش از go-live باید رفع شوند:
1. **RLS روی `personal_notes` کاملاً غیرفعال** به دلیل درگیری ترتیب migration (D1) — رفع آسان.
2. **audit trigger actor شکسته** — `changed_by` همیشه `'app-local-user'` (D6) — رفع آسان.
3. **`dashboard_mv` توسط `dashboard_stats` override می‌شود** (D5) — رفع آسان.
4. **`schema_full.sql` با migrations drift دارد** (D2) — رفع متوسط.
5. **عدم `FORCE ROW LEVEL SECURITY`** و اتکای کامل به API برای enforcement (D4, D9) — رفع متوسط.

پس از رفع P0 (6 مورد) و P1 (10 مورد)، دیتابیس برای production با 200 کاربر قابل قبول است. P2 (8 مورد) برای scale به 500+ کاربر و داده چند ساله ضروری است.

**توصیه نهایی**: پیش از go-live، (الف) رفع 6 مورد P0، (ب) اجرای `npm run db:setup:production` روی staging، (ج) اجرای `scripts/db-fk-audit.mjs` و `scripts/_audit-schema.mjs` و رفع خطاها، (د) تست penetration از طریق API با کاربر غیر-admin برای verify RLS per-user، (هـ) تست restore از backup.

---
Task ID: FIX
Agent: coordinator (implementation)
Task: اعمال اصلاحات بحرانی و مهم پروژه رای‌نو به ترتیب اولویت (طبق درخواست کاربر، چرخش کلیدها به تعویق افتاد)

Work Log:
- CRIT-8: اصلاح ErrorBoundary در index.tsx — حذف localStorage.clear() خودکار، افزودن دکمه‌های «تلاش مجدد» و «پاکسازی کش»، جزئیات خطا در <details>
- index.html: حذف user-scalable=no (دسترس‌پذیری)، افزودن meta CSP، preload فونت Vazirmatn
- CRIT-6: حذف new Function() در services/reportTemplates.ts — جایگزینی با evaluator امن (tokenizer + recursive-descent parser) که فقط + - * / % مقایسه منطقی پرانتز و شناسه را پشتیبانی می‌کند
- session-token.mjs: افزودن mustChangePassword به payload JWT
- session-revoke.mjs (جدید): حافظهٔ لغو نشست in-process با sweep دوره‌ای
- CRIT-5: handleAuthLogin اکنون نشست mustChangePassword صادر می‌کند؛ گیت سمت سرور در handler اصلی فقط /change-password و /me و /logout را مجاز می‌داند
- CRIT-4: افزودن /auth/v1/logout + بررسی isRevoked در هر درخواست + لغو توکن قدیمی پس از تغییر رمز + صدور توکن تمیز جدید
- CORS/CSP/error masking: هدر CSP + X-Content-Type-Options + X-Frame-Options روی پاسخ‌های JSON، پنهان‌سازی پیام خطای 500 با requestId، حذف نام دیتابیس از /health
- CRIT-3 (app layer): PER_USER_TABLES + perUserScopeSql/enforcePerUserWrite/stripPerUserColumnFromPatch در local-api-server.mjs — فیلتر اجباری user_id برای personal_notes/user_column_preferences/announcement_acknowledgments/cartable_item_reads و sender_id|receiver_id برای messages (non-admin)
- CRIT-3 (DB layer): migration جدید supabase_migration_zz_security_hardening_final.sql — FORCE RLS + policy per-user با current_setting('app.user_id', true) و app.role برای ۴ جدول شخصی
- CRIT-7: اصلاح audit_data_change() برای خواندن changed_by از current_setting('app.user_id', true)
- فرانت‌اند: changePassword اکنون توکن جدید را ذخیره می‌کند؛ افزودن logoutSession؛ handleLogout آن را صدا می‌زند
- xlsx: مستندسازی به‌عنوان ریسک پذیرفته‌شده (فقط export + import ادمین روی LAN مطمئن)
- node --check روی هر سه فایل mjs پاس شد

Stage Summary:
- ۸ مورد بحرانی از ۹ مورد رفع شد (CRIT-1 کلیدها به درخواست کاربر به تعویق افتاد)
- فایل‌های تغییر یافته: index.html, index.tsx, services/reportTemplates.ts, services/auth.ts, contexts/AppContext.tsx, scripts/lib/session-token.mjs, scripts/local-api-server.mjs, + ۲ فایل جدید (scripts/lib/session-revoke.mjs, supabase/migrations/supabase_migration_zz_security_hardening_final.sql)
- پروژه اکنون از نظر امنیتی برای استقرار روی LAN آماده‌تر است؛ کاربر باید migration جدید را با `npm run db:migrate` اعمال کند

---
Task ID: D4
Agent: performance-specialist
Task: شناسایی گلوگاه‌های کارایی و پیشنهاد بهبودهای مشخص (Performance Optimization Review)

Work Log:
- مطالعه `worklog.md` (یافته‌های coordinator) و ساختار پروژه.
- بررسی `vite.config.ts`، `index.html`، `dist/index.html`، `index.tsx`، `App.tsx`.
- تحلیل عمیق `contexts/AppContext.tsx` (792 خط) برای re-render سراسری.
- تحلیل `components/SmartTable.tsx` (974 خط) — virtualization، فیلتر، مرتب‌سازی.
- تحلیل `components/Layout.tsx` (936 خط) و `components/DynamicFormRenderer.tsx` (1226 خط).
- بررسی hooks: `useServerTable.ts`، `useUnreadPolling.ts`، `useNoteReminders.ts`، `useMasterTableOptions.ts`.
- بررسی بک‌اند: `scripts/local-api-server.mjs` (1230 خط)، `scripts/lib/query-cache.mjs`، `scripts/lib/db-session.mjs`.
- بررسی migrations دیتابیس: `dashboard_mv.sql`، `fk_and_filter_indexes.sql`، `admin_indexes.sql`، `cron-refresh-dashboard.mjs`.
- بررسی docs: `read-replica.md`، `pgbouncer.example.ini`، `nginx-internal.example.conf`.
- بررسی Service Worker (`dev-dist/sw.js`) و `SplashScreen.tsx`.
- اندازه‌گیری bundleهای واقعی در `dist/assets/` با `ls` و محاسبه حجم.
- جستجوی سراسری برای الگوهای `React.memo`، `useDeferredValue`، `useTransition`، `AbortController`.
- تحلیل گراف وابستگی chunkها با `rg` روی فایل‌های dist.

## خلاصه اجرایی

پروژه **رای‌نو** یک SPA سازمانی بزرگ است که با دقت معماری‌شده (lazy routing، manualChunks، PWA، rate limit، RLS per-user، materialized view داشبورد) اما در چند نقطه بحرانی **گلوگاه کارایی** دارد که تجربه کاربری روی LAN داخلی و دستگاه ضعیف را به‌شدت تحت تأثیر قرار می‌دهد:

1. **Bundle اولیه ۴ مگابایت** (بدون فشرده‌سازی) به‌خاطر وابستگی چرخه‌ای بین `vendor` و `vendor-xlsx` روی critical path است. `xlsx-js-style` در chunk اشتباه افتاده و کل `vendor-xlsx` (۱.۳۷ MB) را به initial load کشانده.
2. **Splash با delay مصنوعی ۱.۸ تا ۲.۸ ثانیه** که در `AppContext` تعبیه شده، تجربه کاربری را کند می‌کند در حالی که اپ واقعاً آماده است.
3. **`AppContext` God Context** بدون `useMemo` روی `value` → هر تغییر state داخلی (مثل fetch تنظیمات هر ۱۲۰ ثانیه یا تغییر `inactivityLimit`) تمام consumerها (کلاً اپ) را re-render می‌کند.
4. **هندلر `mousemove` در inactivity timer** که در هر رویداد موس `localStorage.setItem` + `clearTimeout` + `setTimeout` انجام می‌دهد → بار CPU/IO غیرضروری روی دستگاه‌های ضعیف.
5. **هیچ `React.memo`، هیچ `AbortController`، یک `useDeferredValue` و صفر `useTransition`** در کل پروژه → رندر اضافی و نشتی حافظه احتمالی.
6. **`useNoteReminders` polling ۱۵ ثانیه بدون توقف در tab مخفی** → در پس‌زمینه CPU/باتری مصرف می‌کند.
7. **`useServerTable` در عمل server-side pagination نیست** — تا ۱۵٬۰۰۰ ردیف را یک‌باره fetch می‌کند و سپس pagination/filter/sort را در کلاینت انجام می‌دهد. نام hook گمراه‌کننده است.
8. **بدون TanStack Query/SWR** → بدون dedup، retry، stale-while-revalidate. هر component به‌طور مستقل fetch می‌کند.
9. **nginx فشرده‌سازی (gzip/brotli) فعال ندارد** و HTTP/1.1 است. API responseها هم فشرده نمی‌شوند.
10. **Query cache بک‌اند فقط برای جدول `equipment` فعال است** (TTL 30s) — سایر جدول‌های lookup پرتکرار کش نمی‌شوند.
11. **هیچ ایندکس trigram (pg_trgm) برای جستجوی ILIKE** وجود ندارد → Seq Scan روی جدول‌های بزرگ.
12. **DynamicFormRenderer بدون memoization** → هر keystroke کل فرم (۱۰۰+ فیلد) را re-render می‌دهد.

---

## متریک‌های فعلی

### Bundle (اندازه‌گیری واقعی `dist/assets/`)
| Chunk | حجم (raw) | توضیح |
|---|---|---|
| `vendor--Bl9TpJp.js` | **2.10 MB** | catch-all: React + react-router-dom + html2pdf + jsqr + react-date-object + **xlsx-js-style** |
| `vendor-xlsx-DLD24I3O.js` | **1.37 MB** | xlsx + exceljs (eagerly preloaded به‌خاطر وابستگی vendor به آن) |
| `vendor-charts-ChZhmV-4.js` | 372 KB | recharts + d3 (lazy) ✓ |
| `vendor-ai-C2Rwq2IE.js` | 259 KB | @google/genai (شرطی روی GEMINI_API_KEY) |
| `vendor-icons-BLjO5Zvb.js` | 102 KB | lucide-react (eager) |
| `report-design-BFZv758F.js` | 125 KB | preload شده ولی lazy |
| `admin-DtuI5-D1.js` | 117 KB | preload شده ولی lazy |
| `index-DG-EClpW.js` | 90 KB | entry |
| `index-OszKFNLv.css` | 153 KB | CSS purge شده ✓ |
| **جمع initial modulepreload** | **≈ 4.03 MB** | 9 لینک modulepreload در `dist/index.html` |

با brotli ~75% → حدود ۱ MB compressed روی LAN. برای دستگاه ضعیف روی Wi-Fi داخلی، TTI قابل توجه است.

### God Files (تعداد فایل‌های >500 خط روی critical path)
- `contexts/AppContext.tsx` — 792 خط
- `components/SmartTable.tsx` — 974 خط
- `components/Layout.tsx` — 936 خط
- `components/DynamicFormRenderer.tsx` — 1226 خط
- `scripts/local-api-server.mjs` — 1230 خط
- `services/reportTemplates.ts` — 1091 خط
- `services/reportDefinitions.ts` — 624 خط

### الگوهای React
| الگو | تعداد | توضیح |
|---|---|---|
| `React.memo` | **0** | هیچ کامپوننتی memo نشده |
| `useDeferredValue` | 1 | فقط در `SmartTable` برای globalSearch |
| `useTransition` | 0 | — |
| `AbortController` | 0 | هیچ fetchی قابل لغو نیست |
| `useCallback` | زیاد | در AppContext ✓ |
| `useMemo` روی Context value | **0** | AppContext value هر بار جدید می‌شود |

### Polling & Timers
| Hook/Source | فاصله | توقف در tab مخفی |
|---|---|---|
| `useUnreadPolling` | 60s | ✓ بله |
| `useNoteReminders` | **15s** | **✗ خیر** |
| `fetchSessionTimeout` (AppContext) | 120s | n/a (به‌محض visible هم اجرا) |
| Inactivity `mousemove` handler | هر رویداد | n/a |

### دیتابیس
- ایندکس‌های FK و filter: کامل ✓ (`fk_and_filter_indexes.sql`, `admin_indexes.sql`)
- Materialized View داشبورد: ✓ با `REFRESH CONCURRENTLY`
- تابع `get_dashboard_stats`: `STABLE` ✓
- Cron refresh: باید دستی با `npm run db:cron:dashboard` اجرا شود — **بدون scheduler خودکار**
- ایندکس trigram (pg_trgm) برای ILIKE: **✗**
- ایندکس composite برای sort+filter پراستفاده: **✗** (مثلاً `(status, created_at DESC)` برای work_orders)

---

## بهبودهای Quick Win (کم‌ریسک، تأثیر بالا، کمتر از ۱ روز کاری)

### Q1. حذف delay مصنوعی Splash
**فایل**: `contexts/AppContext.tsx:589-599`
**مشکل**: `setTimeout(() => setShowSplash(false), returningUser ? 1800 : 2800)` به‌محض آماده‌شدن اپ، ۱.۸ تا ۲.۸ ثانیه کاربر را منتظر می‌کند تا انیمیشن لوگو تمام شود.
**راه‌حل**: splash را به‌محض آماده‌شدن `user` و `apiSessionReady` مخفی کنید (`useEffect` با deps این دو). اگر انیمیشن لوگو مهم است، حداقل به 600ms کاهش دهید. تأثیر: TTI اولیه ۱-۲.۵ ثانیه کمتر.

### Q2. اصلاح `manualChunks` برای `xlsx-js-style`
**فایل**: `vite.config.ts:108-110`
**مشکل**: rule `id.includes('/xlsx/')` فقط `node_modules/xlsx/` را می‌گیرد، نه `node_modules/xlsx-js-style/`. در نتیجه `xlsx-js-style` (~1MB) داخل `vendor` catch-all افتاده، و چون به `xlsx` وابسته است، **کل `vendor-xlsx` (1.37MB) به modulepreload اولیه کشیده می‌شود**.
**راه‌حل**: rule را به `id.includes('xlsx') || id.includes('exceljs')` تغییر دهید (بدون اسلش)، یا `xlsx-js-style` را به chunk مجزا/`vendor-xlsx` منتقل کنید. همچنین در نظر بگیرید `xlsx` و `exceljs` را داینامیک-import کنید (فقط هنگام export). تأثیر: کاهش ۲-۳ مگابایت از initial bundle.

### Q3. غیرفعال‌کردن modulepreload برای chunkهای غیر بحرانی
**فایل**: `vite.config.ts` (در `build`)
**مشکل**: `dist/index.html` 9 لینک `modulepreload` دارد که شامل `shift-report`، `admin`، `report-design`، `report-definitions` است — همه برای صفحه اول غیرضروری‌اند.
**راه‌حل**: `build.modulePreload: { polyfill: true, resolveDependencies: (deps) => deps.filter(d => /vendor-(charts|icons|ai|xlsx)/.test(d) || /index-/.test(d)) }` یا ساده‌تر: ساختار import را طوری اصلاح کنید که `Layout` و `ReportRouteResolver` به‌طور استاتیک به این chunkها وابسته نباشند (dynamic import در `useEffect`). تأثیر: کاهش 400KB+ از initial fetch.

### Q4. throttling هندلر `mousemove` در Inactivity Timer
**فایل**: `contexts/AppContext.tsx:617-637`
**مشکل**: `events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart']` همگی به `resetInactivityTimer` وصل‌اند. هر `mousemove` باعث `localStorage.setItem('lastActivityTime', ...)` + `clearTimeout` + `setTimeout` می‌شود. روی دستگاه ضعیف با ۱۰ کاربر همزمان، بار CPU/IO قابل توجه است.
**راه‌حل**: throttling حداقل ۵ ثانیه (مثلاً `lodash.throttle` یا یک ref با timestamp). فقط `mousedown` و `keydown` را فوری听取 کنید. `localStorage.setItem` را فقط هنگام نزدیک‌شدن به timeout بنویسید. تأثیر: کاهش چشمگیر CPU روی دستگاه ضعیف.

### Q5. توقف `useNoteReminders` در tab مخفی
**فایل**: `hooks/useNoteReminders.ts:99`
**مشکل**: `setInterval(checkReminders, 15000)` بدون توجه به `document.visibilityState` اجرا می‌شود. در پس‌زمینه هر ۱۵ ثانیه یک query به DB می‌زند.
**راه‌حل**: همان الگوی `useUnreadPolling` (تفاوت start/stop روی `visibilitychange`) را اعمال کنید. فاصله را از ۱۵s به ۶۰s افزایش دهید (یادآوری دقیقه‌ای کافی است). تأثیر: کاهش بار سرور و باتری کلاینت (مخصوصاً روی موبایل/تبلت).

### Q6. فعال‌سازی gzip/brotli در nginx
**فایل**: `scripts/nginx-internal.example.conf`
**مشکل**: هیچ `gzip on` یا `brotli on` وجود ندارد. API و static assetها raw ارسال می‌شوند.
**راه‌حل**: اضافه‌کردن بلوک `gzip on; gzip_types text/css application/javascript application/json ...;` و در صورت امکان `brotli` (ماژول nginx). همچنین برای API: `gzip on` در `local-api-server.mjs` یا proxy از nginx. تأثیر: کاهش ۷۰-۸۰٪ حجم شبکه.

### Q7. فعال‌سازی HTTP/2 در nginx
**فایل**: `scripts/nginx-internal.example.conf:5`
**مشکل**: `listen 80` و `proxy_http_version 1.1` — HTTP/1.1 فقط.
**راه‌حل**: با TLS (HTTPS snippet موجود است)، `listen 443 ssl http2;` فعال کنید. تأثیر: چندگانه‌سازی درخواست‌ها روی یک اتصال، کاهش latency برای ۹ chunk اولیه.

### Q8. تزریق `Cache-Control` روی پاسخ‌های GET خواندنی
**فایل**: `scripts/local-api-server.mjs:907` (آخرین `return json(res, 200, safeRows)`)
**مشکل**: هیچ `Cache-Control` روی GET پاسخ‌ها نیست. مرورگر نمی‌تواند کش کند.
**راه‌حل**: برای جدول‌های lookup (مثل `shifts`، `shift_types`، `equipment_classes`، `part_categories`) هدر `Cache-Control: private, max-age=30, stale-while-revalidate=60` اضافه کنید (فقط وقتی session داریم و query شامل فیلتر per-user نیست). تأثیر: کاهش درخواست‌های تکراری برای همان جدول lookup.

### Q9. `useMemo` روی Context value در AppContext
**فایل**: `contexts/AppContext.tsx:737-773`
**مشکل**: آبجکت `value` در هر رندر دوباره ساخته می‌شود. هر تغییر state داخلی (مثل `inactivityLimit` که هر ۱۲۰s آپدیت می‌شود) باعث re-render تمام consumerهای `useApp` می‌شود.
**راه‌حل**: `const value = useMemo(() => ({...}), [user, darkMode, snowMode, colorThemeId, showSplash, autoLogoutModal, effectivePermissions, apiSessionReady, canAccessPathFn, handleLogin, handleLogout, handleUpdateUser, reloadPermissions, setDarkMode, setSnowMode, setColorThemeId, setAutoLogoutModal])`. تأثیر: کاهش قابل توجه re-render سراسری.

### Q10. افزایش query cache بک‌اند برای جدول‌های lookup پرتکرار
**فایل**: `.env.local` یا محیط اجرا (مرجع: `scripts/lib/query-cache.mjs:7-9`)
**مشکل**: `LOCAL_API_CACHE_TABLES` فقط `equipment` است.
**راه‌حل**: `LOCAL_API_CACHE_TABLES=equipment,shifts,shift_types,equipment_classes,equipment_groups,locations,part_categories,personnel,parts,org_chart,permission_definitions` با TTL 60s. تأثیر: کاهش بار DB روی جدول‌های پایه.

---

## بهبودهای متوسط (نیازمند refactor، ۱-۳ روز کاری)

### M1. Split `AppContext` به چند Context کوچک
**فایل**: `contexts/AppContext.tsx` (792 خط)
**مشکل**: یک Context ۱۵+ مقدار متفاوت را نگه می‌دارد: identity (user, effectivePermissions, apiSessionReady)، UI prefs (darkMode, snowMode, colorThemeId)، session lifecycle (handleLogin, handleLogout, autoLogoutModal)، splash. هر تغییر در هر کدام، همه consumerها را re-render می‌کند.
**راه‌حل**: تقسیم به ۳ Context:
- `AuthContext` (user, effectivePermissions, apiSessionReady, handleLogin, handleLogout, reloadPermissions, canAccessPath)
- `UIPrefsContext` (darkMode, snowMode, colorThemeId + setterها)
- `SessionLifecycleContext` (autoLogoutModal, showSplash, inactivity)

هر consumer فقط به Context مورد نیازش متصل می‌شود. `Layout` فقط به `AuthContext` و `UIPrefsContext` وصل می‌شود، نه `showSplash`. تأثیر: کاهش چشمگیر re-render سراسری.

### M2. معرفی TanStack Query (یا حداقل یک cache layer)
**فایل**: جدید `hooks/useQuery.ts` یا نصب `@tanstack/react-query`
**مشکل**: هیچ کش در کلاینت نیست (به جز `useMasterTableOptions` با TTL 30s). هر component به‌طور مستقل fetch می‌کند. اگر دو component در یک صفحه هر دو `shifts` را بخواهند، ۲ درخواست می‌رود. همچنین retry، dedup، stale-while-revalidate نیست.
**راه‌حل**: معرفی `@tanstack/react-query` (20KB gzipped) با `staleTime: 30_000` برای lookupها و `staleTime: 0` برای داده‌های transactional. queryKey شامل table + filters. invalidate با eventهای موجود (`master-data-changed`, `report-modules-changed`). تأثیر: کاهش درخواست‌های تکراری، تجربه offline-friendly، UI سریع‌تر.

### M3. اصلاح `useServerTable` برای pagination واقعی سمت سرور
**فایل**: `hooks/useServerTable.ts:67-181`
**مشکل**: نام hook `useServerTable` است اما `setPage`/`setPageSize`/`setSearch`/`setColSearch` همگی `noop` برمی‌گردانند (خط 151، 161-180). واقعاً تا `maxRows: 15000` (خط 77) را یک‌باره fetch می‌کند و سپس SmartTable pagination/sort/filter را در کلاینت انجام می‌دهد. برای جدول‌های بزرگ (work_orders با ده‌ها هزار ردیف) این **فاجعه کارایی** است.
**راه‌حل**: پیاده‌سازی واقعی server-side pagination با `limit`/`offset`، `order`، و `or` filter در query. استفاده از `count=exact` (هدر `Prefer`) که API پشتیبانی می‌کند (خط 893-906 در local-api-server). اگر сохран کردن حالت در URL لازم است، `useSearchParams` را اضافه کنید. تأثیر: کاهش حجم پاسخ از ۱۵۰۰۰ ردیف به ۵۰-۱۰۰ ردیف در هر صفحه.

### M4. Memoization روی DynamicFormRenderer
**فایل**: `components/DynamicFormRenderer.tsx`
**مشکل**: هیچ `useMemo`/`useCallback`/`React.memo` در این فایل 1226 خطی نیست. هر keystroke باعث `onChange((prev) => ({...prev, [key]: ...}))` می‌شود که reference آبجکت `value` را عوض می‌کند و کل فرم (۱۰۰+ فیلد) re-render می‌شود.
**راه‌حل**:
- کامپوننت `<FieldInput>` جداگانه بسازید و با `React.memo` بپوشانید. props: `field`، `value`، `onChange` (با `useCallback`). فقط همان فیلد re-render شود.
- `scopedFields`، `sectionOrder`، `effectiveTabs` را با `useMemo` محاصه کنید.
- `setField` را با `useCallback` بپیچید.
- برای `textarea` از `useDeferredValue` استفاده کنید تا تایپ سنگین مسدود نشود.
تأثیر: در فرم‌های ۱۰۰+ فیلدی، کاهش ۹۰٪+ re-render در هر keystroke.

### M5. Virtualization روی SmartTable برای صفحه‌های ۱۰۰+ ردیف
**فایل**: `components/SmartTable.tsx:837-898`
**مشکل**: هیچ virtualization ندارد. `pageSize` می‌تواند ۲۰۰ باشد (خط ۹۱۴). ۲۰۰ ردیف × N ستون = هزاران DOM node. روی دستگاه ضعیف slow scroll و jank ایجاد می‌کند.
**راه‌حل**: معرفی `react-window` یا `@tanstack/react-virtual` برای tbody. فقط ردیف‌های visible + overscan رندر شوند. با `tableLayout: 'fixed'` (خط 666) سازگار است. تأثیر: روان شدن scroll روی ۲۰۰ ردیف، کاهش DOM node از ~۲۰۰۰ به ~۳۰.

### M6. AbortController برای fetch‌ها
**فایل**: همه hooks و services که fetch می‌زنند (مثلاً `useServerTable.ts:102-145`، `services/auth.ts`، `services/masterData.ts`)
**مشکل**: هیچ fetchی قابل لغو نیست. اگر کاربر سریع navigate کند، fetch در پرواز ادامه می‌یابد و هنگام settle شدن `setState` روی component unmounted شده را صدا می‌زند → warning React و نشتی حافظه احتمالی.
**راه‌حل**: `const ctrl = new AbortController(); fetch(..., { signal: ctrl.signal })` و در `useEffect` cleanup: `ctrl.abort()`. در `useServerTable` که `reqIdRef` دارد (خط ۹۹) می‌توان از همان مکانیزم برای abort استفاده کرد. تأثیر: جلوگیری از نشتی حافظه و warning‌های کنسول.

### M7. ایندکس trigram برای جستجوی ILIKE
**فایل**: migration جدید `supabase_migration_trigram_indexes.sql`
**مشکل**: جستجو با `ilike` روی `tracking_code`، `title`، `full_name` و غیره Seq Scan می‌شود (مخصوصاً در SmartTable سرور-ساید در آینده). ایندکس B-tree روی `ILIKE '%term%'` کار نمی‌کند.
**راه‌حل**:
```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX ix_work_orders_tracking_trgm ON work_orders USING gin (tracking_code gin_trgm_ops);
CREATE INDEX ix_personnel_full_name_trgm ON personnel USING gin (full_name gin_trgm_ops);
-- ...
```
تأثیر: جستجوی substr از Seq Scan به Bitmap Scan تبدیل می‌شود.

### M8. ایندکس composite برای sort+filter پراستفاده
**فایل**: migration جدید
**مشکل**: SmartTable همزمان filter + sort دارد. ایندکس تک‌ستونه روی `status` و `created_at` جدا هستند، اما PostgreSQL نمی‌تواند از هر دو همزمان برای `WHERE status = ? ORDER BY created_at DESC` استفاده کند.
**راه‌حل**:
```sql
CREATE INDEX ix_work_orders_status_created ON work_orders (status, created_at DESC);
CREATE INDEX ix_part_requests_status_created ON part_requests (status, created_at DESC);
CREATE INDEX ix_purchase_requests_status_created ON purchase_requests (status, created_at DESC);
```
تأثیر: query‌های list صفحه اصلی سریع‌تر.

### M9. فعال‌سازی scheduler خودکار برای refresh داشبورد MV
**فایل**: `package.json`، `scripts/pm2-ecosystem.example.cjs`
**مشکل**: `mv_dashboard_stats` فقط با `npm run db:cron:dashboard` دستی refresh می‌شود. اگر فراموش شود، داشبورد داده stale نشان می‌دهد.
**راه‌حل**: اضافه‌کردن یک cron job در `pm2-ecosystem.example.cjs` (هر ۵ دقیقه) یا `pg_cron` در PostgreSQL:
```sql
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('refresh_dashboard', '*/5 * * * *', 'SELECT public.refresh_dashboard_stats_mv()');
```
تأثیر: داشبورد همیشه تازه.

---

## بهبودهای بزرگ (نیازمند architectural change، ۱+ هفته)

### L1. Lazy-load کتابخانه‌های export (xlsx، exceljs، xlsx-js-style، html2pdf)
**فایل**: `components/DataPage.tsx:6`، `pages/admin/useAdminLogic.ts:15-16`، 9 فایل دیگر که `xlsx` import می‌کنند.
**مشکل**: این کتابخانه‌ها مجموعاً ۲.۵+ مگابایت هستند و فقط هنگام export کاربر استفاده می‌شوند. در عوض روی critical path‌اند.
**راه‌حل**: یک service `services/excelExport.ts` بسازید که `xlsx`/`exceljs` را `await import(...)` کند. تابع `exportToExcel(rows, columns)` از بیرون callable باشد اما ماژول فقط هنگام نیاز load شود. در `vite.config.ts` rule `manualChunks` برای این پکیج‌ها را به یک chunk مجزا بفرستید. تأثیر: کاهش ۲.۵+ مگابایت از initial load.

### L2. معرفی WebSocket برای real-time (به‌جای polling)
**فایل**: `hooks/useUnreadPolling.ts`، `hooks/useNoteReminders.ts`، Layout announcement check
**مشکل**: ۳ polling جدا (۶۰s، ۱۵s، ۱۲۰s) + visibility-based refresh. برای ۵۰۰ کاربر همزمان روی LAN، ۱۵۰۰ درخواست/min فقط برای polling.
**راه‌حل**: یک WebSocket endpoint در `local-api-server.mjs` اضافه کنید (یا `socket.io`). server پیام‌های `unread-changed`، `note-reminder-due`، `announcement-updated` را push کند. کلاینت فقط subscribe می‌کند. تأثیر: کاهش ۹۰٪+ درخواست‌های polling، real-time واقعی، باتری بهتر. توجه: برای LAN صنعتی، سادگی polling هم قابل دفاع است — این بهبود در صورتی ارزش دارد که تعداد کاربر همزمان بالا باشد.

### L3. Split کردن SmartTable
**فایل**: `components/SmartTable.tsx` (974 خط)
**مشکل**: یک کامپوننت 974 خطی که header، toolbar، column visibility menu، filter checkbox، column resize، column reorder، pagination، selection همه را در یک تابع holds. هر تغییر state در هر بخش، کل tree را re-render می‌دهد.
**راه‌حل**: تقسیم به:
- `<TableToolbar>` (search، filter، column menu)
- `<TableHeader>` (sort، resize، reorder)
- `<TableBody>` (virtualized rows)
- `<TableFooter>` (pagination)
- `<ColumnVisibilityMenu>` (popup)
هر کدام `React.memo`. parent فقط state را نگه می‌دارد و props می‌دهد. تأثیر: کاهش re-render، قابلیت نگهداری بهتر.

### L4. Code-splitting بر اساس role
**فایل**: `App.tsx`، `vite.config.ts`
**مشکل**: حتی کاربر غیر-admin هم chunkهای `admin`، `report-design`، `report-form-design` را preload/download می‌کند (به‌خاطر modulepreload پیش‌فرض Vite).
**راه‌حل**: routeهای admin-only را در یک parent route جدا با `createLazyRoute` بپیچید، یا از `React.lazy` داخل `RequireAdmin` guard استفاده کنید. همچنین `build.modulePreload` را پیکربندی کنید تا فقط chunks مورد نیاز بر اساس entry فعلی preload شوند. تأثیر: کاربر غیر-admin فایل‌های admin را download نمی‌کند.

### L5. معرفی read-replica برای گزارشات سنگین
**فایل**: `docs/read-replica.md` (موجود)
**مشکل**: همه query‌ها به primary می‌روند. گزارشات سنگین (مثلاً production aggregation، scale report تاریخچه) با تراکنش‌های operational رقابت می‌کنند.
**راه‌حل**: طبق `read-replica.md`، یک PostgreSQL standby راه بیندازید، `POSTGRES_READ_HOST` را در `.env.local` تنظیم کنید، و در `local-api-server.mjs` یک pool دوم برای `exec_read_only_query` RPC و endpointهای `/reports` ایجاد کنید. PgBouncer (طبق `pgbouncer.example.ini`) روی primary. تأثیر: ایزوله‌سازی بار reporting از transactional.

### L6. خدماتی skeleton به‌جای PageLoader چرخ‌دار
**فایل**: `App.tsx:72-77`
**مشکل**: `PageLoader` یک spinner ساده است. تجربه perceived performance ضعیف است.
**راه‌حل**: skeleton کامپوننت با شکل ظاهری هر صفحه (مثلاً skeleton جدول، skeleton فرم). perceived latency 30-40% کاهش می‌یابد.

---

## یافته‌های مثبت (حفظ شوند)

1. **Lazy loading همه routeها** در `App.tsx` (۴۰+ `React.lazy`) ✓
2. **`useDeferredValue` در SmartTable** برای globalSearch ✓
3. **`useMemo` در SmartTable** برای `filteredData` و `activeColumnUniqueValues` ✓
4. **`manualChunks` مشخص** برای recharts، exceljs/xlsx، lucide-react، genai ✓ (نیازمند اصلاح Q2)
5. **sourcemap در production خاموش** (`vite.config.ts:93`) ✓
6. **CSS purge** با Tailwind (153KB نهایی، قابل قبول) ✓
7. **Service Worker**: NetworkOnly برای API ✓، precache برای static ✓، autoUpdate ✓
8. **font preload** Vazirmatn-Regular در `index.html` ✓
9. **PG Pool** با max 40 + idle 30s + PgBouncer برای ۵۰۰ کاربر ✓
10. **`set_config('app.user_id', $1, true)`** (is_local=true) → با PgBouncer transaction pooling سازگار ✓
11. **Materialized View با `REFRESH CONCURRENTLY`** + unique index ✓
12. **Query cache بک‌اند** با invalidation روی write ✓ (فقط دامنه محدود است — Q10)
13. **Cleanup صحیح interval/listener** در `useUnreadPolling` و `AppContext` ✓
14. **Rate limit** 2000/min data + 60/min auth ✓
15. **CSP** در `index.html` (با `unsafe-inline` برای script — قابل بهبود اما موجود) ✓
16. **ایندکس‌های FK و filter** جامع در ۳ migration ✓

---

## اولویت‌بندی پیشنهادی

| فاز | آیتم‌ها | تأثیر تجمعی روی TTI اولیه | زمان |
|---|---|---|---|
| فاز ۱ (Quick Win) | Q1, Q2, Q4, Q5, Q6, Q7, Q9 | 50-60% کاهش | 2-3 روز |
| فاز ۲ (Medium) | M1, M2, M3, M4, M6, M7, M9 | 70-80% کاهش re-render + DB | 1-2 هفته |
| فاز ۳ (Medium) | M5, M8, Q3, Q8, Q10 | بهبود UX روی device ضعیف | 1 هفته |
| فاز ۴ (Big) | L1, L3, L4 | initial bundle <1MB | 2 هفته |
| فاز ۵ (Big) | L2, L5, L6 | scale پذیری ۵۰۰+ کاربر | 2-3 هفته |

## شواهد کلیدی (فایل/خط)

| یافته | فایل/خط | شواهد |
|---|---|---|
| Splash delay مصنوعی | `contexts/AppContext.tsx:593-595` | `const delay = returningUser ? 1800 : 2800` |
| `value` بدون `useMemo` | `contexts/AppContext.tsx:737-773` | `const value: AppContextValue = {...}` |
| `mousemove` → localStorage | `contexts/AppContext.tsx:621-625` | `events = ['mousedown', 'mousemove', ...]` |
| `useServerTable` noop pagination | `hooks/useServerTable.ts:151, 161-180` | `setPage: noop`, `pageSize: rows.length \|\| 10` |
| `maxRows: 15000` پیش‌فرض | `hooks/useServerTable.ts:77` | `maxRows = 15000` |
| `useNoteReminders` بدون visibility pause | `hooks/useNoteReminders.ts:99` | `setInterval(checkReminders, 15000)` |
| `manualChunks` باگ xlsx | `vite.config.ts:109` | `id.includes('/xlsx/')` (با اسلش) |
| `vendor` depends on `vendor-xlsx` | `dist/assets/vendor--Bl9TpJp.js:1` | `import{c as e5}from"./vendor-xlsx-DLD24I3O.js"` |
| 9 modulepreload در index | `dist/index.html:35-43` | 9 لینک modulepreload |
| صفر React.memo | (جستجوی سراسری) | `rg "React\.memo\("` → 0 نتیجه |
| صفر AbortController | (جستجوی سراسری) | `rg "AbortController"` → 0 نتیجه |
| nginx بدون gzip | `scripts/nginx-internal.example.conf` | هیچ `gzip` directive |
| Query cache محدود | `scripts/lib/query-cache.mjs:8` | `LOCAL_API_CACHE_TABLES \|\| 'equipment'` |
| DynamicFormRenderer بدون memo | `components/DynamicFormRenderer.tsx` | `rg "useMemo\|useCallback\|React\.memo"` → 0 |
| DB MV بدون scheduler خودکار | `scripts/cron-refresh-dashboard.mjs` | اسکریپت دستی، بدون pg_cron |

## Stage Summary

پروژه از نظر معماری کلی پخته است (lazy routing، PWA، RLS، rate limit، MV داشبورد، ایندکس‌های جامع) اما در **چند نقطه بحرانی** گلوگاه دارد که تأثیر تجمعی روی تجربه کاربری LAN/دستگاه ضعیف بزرگ است:

**سه گلوگاه برتر** (بیشترین تأثیر در کوتاه‌ترین زمان):
1. **Q2 + Q3** (اصلاح `manualChunks` و modulepreload): کاهش ۲.۵+ مگابایت از initial bundle.
2. **Q1 + Q4 + Q5** (حذف splash delay، throttle mousemove، pause note polling): کاهش چشمگیر CPU و perceived latency.
3. **M3 + M4** (server-side pagination واقعی، memoize DynamicFormRenderer): اصلاح دو گلوگاه اصلی تعاملی.

**هیچ کدی نوشته/تغییر داده نشد** — این یک تحلیل و تحقیق است. خروجی به coordinator تحویل داده شد تا در فاز بعدی پیاده‌سازی شود.


---
Task ID: D3
Agent: security-reviewer (AppSec, Phase 2 — Remaining Hardening)
Task: شناسایی و اولویت‌بندی بهبودهای امنیتی باقی‌مانده (High/Medium) قبل از شروع توسعه فعال — CMMS صنعتی LAN

Work Log:
- مطالعه reports دیروز (coordinator، DB-reviewer، security-reviewer Phase 1، FIX)
- تمرکز بر ۱۲ بعد امنیتی درخواست‌شده: password policy، lockout، session، RBAC، input validation، migration‌های SKIP، SQL Query Builder، audit، CSRF، dependency vuln، production hygiene، data protection
- بازبینی فایل‌های کلیدی: scripts/local-api-server.mjs (۱۲۳۱ خط)، scripts/lib/{password-auth,session-token,session-revoke,rate-limit-store,db-session,admin-role,sql-ident,allowed-tables}.mjs، services/{auth,accessControl}.ts، utils/sessionToken.ts، contexts/AppContext.tsx، pages/auth/Login.tsx، pages/core/Settings.tsx، components/SqlQueryBuilderModal.tsx، routes/guards.tsx، apiClient.ts، lib/rayApi/client.ts
- بازبینی migrations: password_security، access_control، rls_hardening (SKIP)، rls_restrict_write_policies (SKIP)، least_privilege_role، list_report_metadata، auth_rpc، zz_security_hardening_final، bootstrap-admin.mjs، seed-admin.mjs
- بازبینی package.json و vite.config.ts
- بازبینی .env / .env.local (تأیید presence کلیدهای افشا‌شده از دیروز)
- هیچ فایلی تغییر نکرد (فقط تحلیل)

Stage Summary:
- ۳۰ یافته شناسایی شد: ۸ P0 (باید قبل از شروع توسعه فعال رفع شوند)، ۱۰ P1 (هفته اول)، ۱۲ P2 (طولانی‌مدت)
- مهم‌ترین P0ها: (۱) SQL Query Builder خطرناک با GRANT به anon/authenticated و نبود blocklist برای ستون‌های حساس، (۲) پالیسی رمز عبور بسیار ضعیف بدون complexity/history/blacklist، (۳) نبود account lockout با rate limit 60/min که برای brute-force کافی نیست، (۴) session در localStorage (XSS risk)، (۵) fallback plain-text در verifyPassword هم سمت API و هم سمت DB، (۶) bootstrap admin/admin بدون gate، (۷) CORS `*` پیش‌فرض، (۸) کلیدهای محرمانه هنوز در repo
- گزارش تفصیلی زیر

---

## ۱) خلاصه اجرایی

پس از رفع ۸ مسئله بحرانی دیروز (CRIT-1..8)، زیرساخت امنیتی پایه (JWT session، session revocation، CSP، inactivity logout، per-user API scoping، FORCE RLS روی ۴ جدول شخصی، audit trigger اصلاح‌شده) فراهم است. اما **چندین مسئله High/Medium باقی مانده** که برخی از آن‌ها قبل از شروع توسعه فعال (active development) باید رفع شوند تا سطح پذیرش امنیتی برای محیط صنعتی LAN قابل دفاع باشد. مهم‌ترین: SQL Query Builder به admin اجازه می‌دهد password_hashها را extract کند؛ پالیسی رمز عبور فقط طول ۸ را چک می‌کند بدون complexity/history/blacklist؛ rate limit 60/min برای brute-force کافی نیست و هیچ account lockout وجود ندارد؛ نشست در localStorage ذخیره می‌شود (XSS سرقت توکن)؛ fallback plain-text در رمزنگاری هنوز فعال است.

محیط LAN با ۲۰۰ کاربر ریسک متوسطی دارد؛ اما در صورت دسترسی فیزیکی/شبکه‌ای غیرمجاز یا XSS در فرانت، مسائل P0 زیر به سرعت قابل سوءاستفاده هستند. توصیه: رفع P0ها قبل از پایان هفته، سپس شروع توسعه.

## ۲) جدول یافته‌ها

### 🔴 بحرانی (Critical — P0: باید قبل از شروع توسعه فعال رفع شوند)

| # | عنوان | فایل/خط | توضیح | راهکار |
|---|-------|---------|-------|--------|
| D3-1 | **SQL Query Builder اجازه extract داده حساس می‌دهد** | `supabase/migrations/supabase_migration_list_report_metadata.sql:94-119`, `components/SqlQueryBuilderModal.tsx:301` | تابع `exec_read_only_query` از نوع `SECURITY DEFINER` و `GRANT EXECUTE TO anon, authenticated` است. اگرچه در API gate (`ADMIN_ONLY_RPC` در `allowed-tables.mjs:231`) محدود شده، اما در سطح DB هر کسی با نقش `anon`/`authenticated` می‌تواند آن را فراخوانی کند. مهم‌تر: تابع فقط `upper(left(q,6)) <> 'SELECT'` چک می‌کند و سپس `EXECUTE` می‌کند. admin می‌تواند بنویسد: `SELECT password_hash FROM app_users` (تمام هش‌ها)، `SELECT * FROM pg_shadow` (هش پسورد postgres), `SELECT * FROM pg_stat_activity` (تمام queryها و sessionها). هیچ blocklist جدول/ستون نیست، هیچ `statement_timeout` نیست (`SELECT pg_sleep(100000)` hang می‌کند)، `LIMIT 500` append می‌شود اما با subquery قابل دور زدن نیست (خوب) ولی DoS با cross join امکان‌پذیر است. | (۱) `REVOKE EXECUTE ON exec_read_only_query FROM anon, authenticated; GRANT EXECUTE TO newray_app;`. (۲) داخل تابع، قبل از `EXECUTE`، blocklist چک شود: reject اگر query شامل `password`, `password_hash`, `pg_shadow`, `pg_auth`, `pg_database`, `pg_stat`, `pg_views`, `information_schema`, `pg_catalog` باشد (به‌جز allowlist explicit). (۳) `SET LOCAL statement_timeout = '10s'` در ابتدای تابع. (۴) ایده‌آل: حذف این تابع و جایگزینی با RPCهای مشخص (`get_report_data(table, filters)`). |
| D3-2 | **پالیسی رمز عبور بسیار ضعیف** | `scripts/lib/password-auth.mjs:8`, `supabase/migrations/supabase_migration_auth_rpc.sql:73-75`, `utils/sessionToken.ts:40` | `MIN_PASSWORD_LENGTH = 8` (پیش‌فرض). هیچ complexity (uppercase/lowercase/digit/special) چک نمی‌شود. هیچ password history (جلوگیری از reuse) وجود ندارد. هیچ common-password blacklist (`admin`, `123456`, `password`, `qwerty`) نیست. در `handleAuthChangePassword` فقط `length >= 8` و `new !== current` چک می‌شود. در `Login.tsx` فرانت نیز همین. NIST SP 800-63B حداقل ۸ را قبول می‌کند اما برای محیط صنعتی با کاربران غیرفنی و admin/admin پیش‌فرض، ۱۰ + complexity ضروری است. | (۱) افزایش `MIN_PASSWORD_LENGTH` به ۱۰ در `.env.local` و `utils/sessionToken.ts:40`. (۲) اضافه کردن complexity check در `password-auth.mjs`: `function validatePasswordComplexity(p) { return /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p); }`. (۳) ساختن جدول `password_history(user_id, password_hash, changed_at)` و trigger BEFORE UPDATE که ۵ هش قبلی را چک کند. (۴) blacklist از ۱۰۰۰ پسورد رایج (HaveIBeenPwned top list) به‌صورت hash مقایسه شود. (۵) اعمال در هر دو لایه API و DB (`change_app_user_password` RPC). |
| D3-3 | **نبود account lockout + rate limit 60/min ناکافی** | `scripts/local-api-server.mjs:97-99,1093-1097` | `AUTH_RATE_MAX = 60` در `RATE_WINDOW_MS = 60000` (یعنی ۶۰ تلاش لاگین در دقیقه به ازای هر IP+user). این یعنی یک مهاجم از یک IP می‌تواند ۸۶۴۰۰ تلاش در روز انجام دهد. با ۱۰ IP (botnet یا proxy rotation) = ۸۶۴۰۰۰ تلاش/روز. برای پسورد ۸ کاراکتری ASCII، این کافی برای brute-force است. مهم‌تر: **هیچ account lockout** بر اساس تعداد failed login برای username خاص نیست. rate limit key شامل username نمی‌شود (`${ip}:${session?.userId||'anon'}:auth`)، پس اگر IP عوض شود، محدودیت restart می‌شود. هیچ CAPTCHA بعد از تلاش‌های مکرر نیست. | (۱) کاهش `AUTH_RATE_MAX` به ۵-۱۰/min. (۲) اضافه کردن account lockout: بعد از ۵ تلاش ناموفق پیاپی برای یک username، account قفل شود به‌مدت ۱۵ دقیقه (جدول `failed_login_attempts(username, count, last_attempt_at, locked_until)` یا Redis). (۳) rate limit key باید شامل username باشد: `${ip}:${username}:auth`. (۴) CAPTCHA بعد از ۳ تلاش ناموفق (مثلاً hCaptcha یا CAPTCHA تصویری ساده). (۵) alert به admin بعد از ۱۰ تلاش ناموفق در ۱ ساعت. |
| D3-4 | **Session JWT در localStorage (XSS سرقت توکن)** | `utils/sessionToken.ts:11-16`, `lib/rayApi/client.ts:320-322` | `setSessionToken` توکن را در `localStorage.setItem('sessionToken', ...)` ذخیره می‌کند و در هر درخواست به‌عنوان هدر `x-session-token` ارسال می‌شود. localStorage در دسترس JavaScript است، پس هر XSS (حتی Partial مثل `eval` در template، `dangerouslySetInnerHTML`، یا markdown renderer) می‌تواند توکن را سرقت کند. CSP `script-src 'self' 'unsafe-inline'` (`index.html:6`) اجازه inline script می‌دهد که attack surface را گسترش می‌دهد. با ۸ ساعت TTL (`LOCAL_API_SESSION_TTL_MS = 8h`)، توکن سرقت‌شده تا ۸ ساعت معتبر است. | (۱) مهاجرت به HttpOnly + Secure + SameSite=Strict cookie. (۲) API باید cookie را بخواند و توکن را extract کند. (۳) CSRF token جداگانه برای state-changing requests (چون cookie به‌صورت خودکار ارسال می‌شود). (۴) تا مهاجرت کامل، کاهش TTL به ۱ ساعت + refresh token mechanism. (۵) تشدید CSP: حذف `'unsafe-inline'` با nonce-based script-src. |
| D3-5 | **fallback plain-text در verifyPassword سمت API** | `scripts/lib/password-auth.mjs:29-32` | اگر `password_hash` خالی/نامعتبر باشد و `password` (ستون legacy) ست شده باشد، `verifyPassword` از `text === String(row.password)` (مقایسه متن ساده) استفاده می‌کند. این یعنی: (الف) اگر اپراتور مستقیماً `INSERT INTO app_users (..., password) VALUES (..., 'plain')` بزند، پسورد plain ذخیره می‌شود و قابل verify است. (ب) timing attack: `===` در JavaScript short-circuit می‌کند، پس طول کاراکترها leak می‌شود. (`bcrypt.compare` constant-time است.) `migratePlainPasswords` در startup اجرا می‌شود اما فقط هش‌های نامعتبر را迁移 می‌کند؛ اگر `password` غیرNULL باشد ولی `password_hash` هم هش معتبر باشد، `verifyPassword` از هش استفاده می‌کند (خوب) ولی `password` در DB باقی می‌ماند. | (۱) پس از اطمینان از migration کامل (`SELECT count(*) FROM app_users WHERE password IS NOT NULL` = 0)، حذف fallback: `if (row.password != null && row.password !== '') { /* log warning, do not authenticate */ return false; }`. (۲) `ALTER TABLE app_users ADD CONSTRAINT password_must_be_null CHECK (password IS NULL)`. (۳) trigger BEFORE INSERT/UPDATE که `password` را reject کند. (۴) `DROP COLUMN password` در نهایت. |
| D3-6 | **fallback plain-text در verify_password_hash سمت DB** | `supabase/schema_full.sql:602-614`, `supabase/migrations/supabase_migration_auth_rpc.sql:29,82` | تابع DB `verify_password_hash`: `IF stored_hash NOT LIKE '$%$%$%' THEN RETURN input_password = stored_hash; END IF;`. یعنی اگر `password_hash` هش نباشد، مقایسه متن ساده انجام می‌شود. `login_app_user` RPC از `COALESCE(NULLIF(u.password_hash, ''), NULLIF(u.password, ''))` استفاده می‌کند — یعنی اگر `password_hash` خالی باشد، از `password` (plain) استفاده می‌کند. این backward-compat در صورت leak DB یا دسترسی مستقیم به DB خطرناک است. (توسط DB-reviewer D15 نیز یادداشت شد.) | (۱) پس از migration کامل، `DROP` این fallback. (۲) `verify_password_hash` فقط bcrypt قبول کند، در غیر این صورت `RAISE EXCEPTION`. (۳) `login_app_user` فقط `password_hash` را چک کند، نه `password`. (۴) `change_app_user_password` نیز فقط `password_hash`. |
| D3-7 | **bootstrap admin/admin بدون gate + reset scripts بدون محافظت** | `scripts/lib/bootstrap-admin.mjs:2-3`, `scripts/seed-admin.mjs:29`, `scripts/reset-app-user-passwords.mjs:50-61` | `BOOTSTRAP_ADMIN_USERNAME='admin'` و `BOOTSTRAP_ADMIN_PASSWORD='admin'` hardcoded است. `npm run db:reset-admin` همیشه پسورد admin را به `admin/admin` بازنشانی می‌کند. `npm run db:reset-passwords` همه کاربران را به `123456` یا کد پرسنلی بازنشانی می‌کند. اگر این اسکریپت‌ها روی production server موجود باشند، اپراتور می‌تواند به‌طور ناخواسته (یا مخرب) پسورد همه را به مقدار قابل حدس برگرداند. smoke test از admin/admin استفاده می‌کند (`smoke-test-api.mjs:127`) که نشان می‌دهد این پسورد در CI نیز استفاده می‌شود. `mustChangePassword` محافظت دارد اما اگر اپراتور نسخه قدیمی (قبل از CRIT-5 دیروز) deploy کند، bypass ممکن است. | (۱) `db:reset-admin` و `db:reset-passwords` باید با env `ALLOW_DANGEROUS_RESET=1` gate شوند. (۲) تولید پسورد تصادفی ۲۴ کاراکتری و چاپ یک‌بار در stdout. (۳) انتقال این اسکریپت‌ها به پوشه `scripts/dev-only/`. (۴) bootstrap admin فقط در fresh DB (count = 0) اجرا شود (درست است در `seed-admin.mjs:151-161` اما `--reset-admin` bypass می‌کند). (۵) برای smoke test، ساخت admin با پسورد تصادفی در setup و استفاده از env var. |
| D3-8 | **CORS `*` + کلیدهای محرمانه هنوز در repo** | `scripts/local-api-server.mjs:87`, `.env:1-3`, `.env.local:14,19` | `CORS_ORIGIN = (process.env.LOCAL_API_CORS_ORIGIN || process.env.VITE_APP_ORIGIN || '*')`. پیش‌فرض `*` یعنی هر سایتی می‌تواند با API key (که در bundle فرانت embed شده) درخواست بزند. اگر مهاجم صفحه phishing مخرب بسازد و کاربر به‌اشتباه باز کند، می‌تواند با API key کاربر را به API بزند (البته بدون session token نمی‌تواند احراز هویت کند، اما می‌تواند `app_settings` یا `/health` را بخواند، یا با credentials سرقت‌شده کاربر واقعی را لاگین کند). مهم‌تر: `.env` شامل `VITE_SUPABASE_ANON_KEY` واقعی Supabase Cloud و **Google API Key** (`AIzaSyBbrl8w...`) است. `.env.local` شامل `POSTGRES_PASSWORD=Rahil1367@` و `LOCAL_API_JWT_SECRET=newray-dev-jwt-secret-min16chars` است. این فایل‌ها در آرشیو آپلود شده موجودند (احتمالاً committed شده‌اند). (توسط coordinator دیروز یادداشت شد، CRIT-1 به تعویق افتاد.) | (۱) `LOCAL_API_CORS_ORIGIN=http://<server-ip>` در `.env.local` (به‌جای `*`). (۲) چرخش کامل: Google API Key (Google Cloud Console)، Supabase anon key (Supabase dashboard)، POSTGRES_PASSWORD، LOCAL_API_JWT_SECRET. (۳) `git filter-repo` برای حذف تاریخچه `.env`/`.env.local`. (۴) اضافه کردن `.env` و `.env.local` به `.gitignore` (اگر نیست). (۵) استفاده از secret manager (Vault، Doppler، یا GitHub Actions secrets) به‌جای فایل env. |

### 🟠 بالا (High — P1: هفته اول production)

| # | عنوان | فایل/خط | توضیح | راهکار |
|---|-------|---------|-------|--------|
| D3-9 | **Session timeout فقط فرانت، نه سرور** | `contexts/AppContext.tsx:131,603-613`, `scripts/lib/session-token.mjs:6` | `inactivityLimit = 300000` (۵ دقیقه) فقط در فرانت با `setTimeout` و `localStorage.setItem('lastActivityTime', ...)` اعمال می‌شود. اگر کاربر تب را باز بگذارد و system sleep کند، timer متوقف می‌شود. اگر XSS توکن را سرقت کند، مهاجم تا ۸ ساعت (`LOCAL_API_SESSION_TTL_MS = 8 * 60 * 60 * 1000`) می‌تواند از توکن استفاده کند بدون اینکه سرور بفهمد غیرفعال است. هیچ idle timeout سمت سرور نیست. هیچ absolute timeout کوتاه‌تر از JWT exp نیست. | (۱) سرور باید `last_seen_at` را در session store (یا Redis) نگه دارد و اگر > idle_limit بود، توکن را revoke کند. (۲) یا کوتاه‌تر کردن TTL به ۳۰ دقیقه + refresh token mechanism. (۳) sliding expiration: هر درخواست، exp توکن را extend نکند (چون JWT immutable است)؛ اما می‌توان refresh token جداگانه داشت. |
| D3-10 | **RBAC فقط table-level، نه operation/row-level** | `scripts/lib/allowed-tables.mjs:185-217`, `scripts/local-api-server.mjs:130-147`, `routes/guards.tsx:6-23` | `assertTableAccess` فقط چک می‌کند: آیا جدول در allowlist است؟ آیا متد write است و جدول در `ADMIN_WRITE_TABLES`؟ اگر نه admin، reject. اما این **table-level coarse-grained** است. یعنی کاربر غیر-admin با permission `path:/work-orders` (فرانت) می‌تواند به `/rest/v1/work_orders` بنویسد (POST/PATCH/DELETE) چون `work_orders` در `ADMIN_WRITE_TABLES` نیست. permission catalog (`config/permissionCatalog.ts`) فقط `path:` keys تولید می‌کند (برای منو)، نه operation keys. `RequireAuth`/`RequireAdmin` در `guards.tsx` فقط فرانت است؛ با URL manipulation یا مستقیم API call قابل bypass. **مهم**: هیچ enforcement سمت سرور برای operation-level RBAC (مثلاً «کاربر می‌تواند work_order بسازد但不能 delete») وجود ندارد. | (۱) تعریف permission keys به‌صورت `entity:operation` (مثلاً `work_orders:create`, `work_orders:delete`). (۲) API باید در `handleTablePost/Patch/Delete` این permission را با `get_effective_permissions(user_id)` چک کند. (۳) اضافه کردن `RequirePermission` component در فرانت (به‌علاوه `RequireAuth`/`RequireAdmin`). (۴) جدول `permission_definitions` باید شامل operation-level keys باشد (نه فقط `path:`). (۵) تست با smoke test: کاربر non-admin نباید بتواند DELETE بزند حتی اگر `path:/work-orders` داشته باشد. |
| D3-11 | **audit log فقط successful login، نه failed** | `contexts/AppContext.tsx:669-683`, `scripts/local-api-server.mjs:706-740` | در `handleLogin` فرانت، `safeInsertSystemLog({action: 'ورود به سیستم', ...})` فقط پس از login موفق اجرا می‌شود. در `handleAuthLogin` سمت سرور، هیچ log برای failed login نوشته نمی‌شود. مهاجم می‌تواند هزاران تلاش ناموفق انجام دهد بدون اینکه اثری در audit log بماند. `getPublicIp()` در فرانت یک API خارجی (`https://api.ipify.org` یا مشابه) را صدا می‌زند که در LAN بدون اینترنت کار نمی‌کند و unreliable است. IP باید از سرور گرفته شود (`req.socket.remoteAddress`). | (۱) در `handleAuthLogin`، برای هر failed login، `INSERT INTO system_logs(user_name, action, ip_address, details)` با action = «تلاش ورود ناموفق». (۲) در فرانت، IP را از `/auth/v1/me` یا header پاسخ بگیرید، نه از API خارجی. (۳) alert بر اساس threshold (مثلاً ۱۰ failed در ۱ ساعت → notification به admin). (۴) retention policy: system_logs > ۹۰ روز archive شود. |
| D3-12 | **timing oracle برای username enumeration** | `scripts/local-api-server.mjs:713-721` | در `handleAuthLogin`: اگر `fetchAppUserByUsername` چیزی برنگرداند، فوراً ۴۰۱ برمی‌گردد (fast). اگر کاربر وجود داشته باشد، `verifyPassword` (bcrypt.compare، کند) اجرا می‌شود. تفاوت زمانی (fast vs slow) به مهاجم اجازه می‌دهد تشخیص دهد آیا username معتبر است یا نه. با ۲۰۰ کاربر، این sufficient برای username enumeration است. | (۱) اگر کاربر یافت نشد، یک `bcrypt.compare` با هش تصادفی اجرا شود تا timing یکسان شود. (۲) یا اجرای `bcrypt.compare` با هش از یک کاربر reference (مثلاً admin). (۳) پیام خطا یکسان باشد («نام کاربری یا رمز عبور اشتباه است» — درست است). |
| D3-13 | **X-Forwarded-For بدون validation + trust proxy** | `scripts/local-api-server.mjs:118-121` | `getClientIp` فقط اولین IP از `x-forwarded-for` را برمی‌گرداند بدون validation. اگر API مستقیماً expose شود (نه پشت nginx) یا nginx به‌اشتباه `proxy_set_header X-Forwarded-For $remote_addr` را overwrite نکند، مهاجم می‌تواند IP دلخواه ارسال کند و rate limit را bypass کند. در حال حاضر API روی `127.0.0.1:3000` listen می‌کند (`server.listen(PORT, '127.0.0.1')`) پس فقط localhost قابل دسترسی است. اما اگر پشت nginx باشد و nginx XFF را pass کند، validation لازم است. | (۱) اضافه کردن env `TRUSTED_PROXY_HOPS=1` و گرفتن IP از آخرین hop غیرقابل اعتماد. (۲) یا محدود کردن به `req.socket.remoteAddress` اگر API مستقیم expose نمی‌شود. (۳) در nginx config، `proxy_set_header X-Forwarded-For $remote_addr` (نه append). (۴) rate limit باید هم روی IP و هم روی username باشد (D3-3). |
| D3-14 | **`@google/genai: "*"` wildcard version** | `package.json:52` | `"@google/genai": "*"` یعنی هر نسخه‌ای (شامل major breaking). اگر publish شده با vulnerability، supply chain attack ممکن است. این الگوی wildcard در production dependencies نباید استفاده شود. | (۱) Pin به نسخه مشخص: `"@google/genai": "^0.21.0"` یا `"=0.21.0"`. (۲) `npm audit signatures` در CI. (۳) `npm ci` (نه `npm install`) در CI/production. (۴) اضافه کردن `npm-audit` step به CI با threshold high+. |
| D3-15 | **`xlsx@0.18.5` با CVE شناخته‌شده** | `package.json:63` | `xlsx@0.18.5` (SheetJS Community Edition) دارای CVE-2023-30533 (prototype pollution در `sheet_to_json`) و CVE-2024-22363 (ReDoS در `check_ws`). در ۱۳ فایل import شده (`pages/admin/useAdminLogic.ts`, `pages/engineering/Projects.tsx`, `pages/hr/Performance.tsx`, `pages/maintenance/PMScheduler.tsx`, `pages/reports/Reports.tsx`, etc.). اگر ادمین فایل Excel مخرب upload کند (مثلاً از منبع نامعتبر)، prototype pollution می‌تواند به RCE منجر شود. (توسط security-reviewer Phase 1 و DB-reviewer نیز یادداشت شد.) | (۱) مهاجرت به `exceljs@4.4.0` (که در dependencies هست) برای import نیز، نه فقط export. (۲) یا ارتقا به `xlsx` نسخه patched (SheetJS Pro یا نسخه‌های بعد از CVE fix که در npm public نیستند — نیاز به SheetJS CDN). (۳) sandbox کردن import workbook (parse در worker thread با prototype frozen). (۴) validation محتوای cell (reject sheet با فرمول‌های مخرب). |
| D3-16 | **input validation ناقص در file upload** | `scripts/local-api-server.mjs:1032-1046` | `handleStorageUpload` فقط `assertStorageBucket` چک می‌کند. هیچ MIME type validation نیست (`Content-Type` از کلاینت ارسال می‌شود و trusted است). هیچ file size limit در upload endpoint نیست (`MAX_BODY_BYTES = 15MB` global است اما زیاد). هیچ content sniffing (magic bytes) نیست. پس مهاجم می‌تواند فایل `.png` نام‌گذاری شده ولی در واقع SVG با XSS payload یا HTML با JS upload کند. path traversal با `safeName.replace(/\\/g, '/').replace(/\.\./g, '')` محافظت می‌کند اما به‌صورت non-recursive — اگر `....` ارسال شود، regex فقط ۲-char `..` می‌بیند. (در عمل `....` -> دو `..` که هر دو حذف می‌شوند، safe است. اما `..%2F..` URL decoded به `../..` سپس `..` حذف، safe. می‌توان با `path.resolve` + check prefix قوی‌تر بود.) | (۱) Magic bytes check (مثلاً `file-type` npm package) برای هر bucket. (۲) MIME allowlist per bucket: `avatars` → `image/jpeg, image/png, image/webp`, `documents` → `application/pdf`, etc. (۳) File size limit per bucket (مثلاً `avatars` → 2MB). (۴) path sanitization قوی‌تر: `path.resolve(dir, safeName)` و check `if (!full.startsWith(dir))` reject. (۵) scan با ClamAV برای productions با sensitivity بالا. |
| D3-17 | **`system_logs` policy باز برای anon/authenticated در Supabase Cloud path** | `supabase/migrations/supabase_migration_sync_tracking_codes_and_rls.sql:67,75` | این migration `DISABLE ROW LEVEL SECURITY` روی `personal_notes` می‌کند (D1 دیروز) و `CREATE POLICY messages_anon_all FOR ALL TO anon, authenticated USING (true)` می‌سازد. برای `system_logs` نیز در `db_integrity_comprehensive.sql` policy مالک (`newray_app`) ساخته می‌شود، اما اگر `rls_hardening.sql` (که SKIP شده) اعمال می‌شد، policy باز `Allow authenticated read access` روی `system_logs` می‌ساخت. در حال حاضر در production (با SKIP list)، وضعیت `system_logs` برای newray_app مالک است (خوب) اما برای `anon/authenticated` بستگی به `db_integrity_comprehensive.sql` دارد. شامل IP addresses، user names، personnel codes — حساس. | (۱) `REVOKE SELECT ON system_logs FROM anon, authenticated`. (۲) `GRANT SELECT ON system_logs TO newray_app` (که با policy مالک محدود می‌شود). (۳) `GRANT INSERT ON system_logs TO newray_app` برای فرانت log. (۴) audit log table (`data_change_audit`) نیز فقط admin خواندن (D-7 دیروز). |
| D3-18 | **`is_default_password` بعد از reset هنوز true می‌ماند اگر فرانت bypass شود** | `scripts/lib/bootstrap-admin.mjs:11`, `scripts/local-api-server.mjs:735,773` | `is_default_password = true` در seed-admin.mjs:75 و bootstrap-admin.mjs. در `handleAuthChangePassword`، `is_default_password = false` set می‌شود (خوب). اما اگر اپراتور مستقیماً `UPDATE app_users SET is_default_password = false WHERE username = 'admin'` بزند بدون تغییر رمز، session بدون `mustChangePassword` صادر می‌شود. این یک defense-in-depth gap است. | (۱) `is_default_password` را در API بعد از login چک کنید و اگر true است، حتی اگر فرانت reset نکرد، session با `mustChangePassword: true` صادر شود (درست است در `handleAuthLogin:735` — اما اگر اپراتور مستقیم DB را update کند، bypass می‌شود). (۲) trigger BEFORE UPDATE که اگر `is_default_password` از true به false تغییر کند، `password_hash` باید تغییر کرده باشد. (۳) periodic check: cron که `SELECT count(*) FROM app_users WHERE is_default_password = true` را alert کند. |

### 🟡 متوسط (Medium — P2: طولانی‌مدت)

| # | عنوان | فایل/خط | توضیح | راهکار |
|---|-------|---------|-------|--------|
| D3-19 | **session fixation: توکن قدیمی revoke نمی‌شود** | `scripts/local-api-server.mjs:706-740` | در `handleAuthLogin`، اگر کاربر قبلاً توکن داشت (مثلاً از session قدیمی)، توکن جدید صادر می‌شود اما توکن قدیمی revoke نمی‌شود. اگر مهاجم توکن قدیمی را داشته باشد (مثلاً از localStorage به سرقت رفته)، همچنان معتبر است. `clearSessionToken()` در فرانت (`services/auth.ts:65`) فقط localStorage را پاک می‌کند، نه توکن را revoke. | (۱) در `handleAuthLogin`، اگر هدر `x-session-token` موجود باشد، `revokeToken` آن را صدا بزند. (۲) یا session rotation: هر login، توکن قدیمی revoke + توکن جدید. |
| D3-20 | **CSRF protection ندارد (با cookie migration ضروری)** | (در حال حاضر header-based، نه cookie) | در حال حاضر API key + session token در header ارسال می‌شود، نه cookie. پس CSRF در حالت پیش‌فرض نیست (مرورگر cookies را auto-send می‌کند، نه custom headers). اما اگر D3-4 (مهاجرت به HttpOnly cookie) اجرا شود، CSRF protection الزامی است. | (۱) Double-submit cookie pattern. (۲) یا SameSite=Strict cookie (در LAN با same-origin کافی است). (۳) custom header requirement (مثلاً `X-Requested-With`) که مرورگر در cross-site requests simple ارسال نمی‌کند. |
| D3-21 | **PII در rest رمزنگاری نمی‌شود** | `personnel.full_name`, `personnel.personnel_code`, `personnel.phone`, `app_users.username` | هیچ column-level encryption با `pgcrypto` استفاده نمی‌شود. برای محیط LAN با DB user محدود (`newray_app`)، risk پایین است. اما اگر backup به دست بیگانه برسد (D3-24)، یا DB dump leak شود، تمام PII قابل خواندن است. برای compliance (GDPR/شخصی data protection law ایران)، encryption at rest برای PII حساس لازم است. | (۱) `CREATE EXTENSION pgcrypto`. (۲) column-level encryption برای `personnel.phone`, `personnel.address`, `personnel.national_id` با `pgp_sym_encrypt`. (۳) app-level encryption برای PII در API layer. (۴) TDE (Transparent Data Encryption) در سطح PostgreSQL (PostgreSQL 16 + `pg_tde` extension). |
| D3-22 | **backup بدون encryption** | `scripts/backup-db.ps1:34` | `pg_dump --no-owner --no-privileges | gzip` روزانه. اگر backup file به دست بیگانه برسد (سرقت از storage، آپلود اشتباه به cloud، ransomware)، تمام داده قابل خواندن است. (توسط DB-reviewer D17 نیز یادداشت شد.) | (۱) `gpg --symmetric --cipher-algo AES256` یا `age` برای encryption. (۲) کلید encryption در KMS یا HSM، نه در همان سرور. (۳) upload به S3/MinIO با SSE. (۴) retention ۳۰ روز + monthly snapshot برای ۱۲ ماه. (۵) تست restore هفتگی. |
| D3-23 | **debug info در startup چاپ می‌شود** | `scripts/local-api-server.mjs:1213-1226` | `console.log(\`Database: ${DB.database}@${DB.host}:${DB.port}\`)`, `console.log(\`DB user: ${DB.user}\`)`. این اطلاعات برای production logging کمتر ایده‌آل است. در حال حاضر critical نیست چون logها فقط در stdout سرور هستند، اما اگر log به syslog/journald بروند و shared شوند، leak می‌شود. | (۱) `NODE_ENV=production` gating: اگر production، فقط `Local API ready on port ${PORT}` چاپ شود. (۲) sensitive fields در log mask شوند. |
| D3-24 | **`app_users.role` بدون CHECK constraint** | `supabase/schema_full.sql` (app_users table) | `role` از نوع `text` بدون CHECK constraint. هر مقدار text قابل set شدن است (مثلاً `'ADMIN'`, `'admin'`, `'Admin'`, `'super admin'`, `'مدیر سیستم'`). `isAdminRole` (`scripts/lib/admin-role.mjs:2`) hardcoded list دارد: `['admin', 'super admin', 'administrator', 'مدیر سیستم']`. اما اگر اپراتور `'ADMIN'` (uppercase) set کند، `String(role || '').trim().toLowerCase()` درست normalize می‌کند. اگر `'ADMIN '` (با فاصله) باشد، trim می‌کند. اما اگر `'ADMIN\x00'` باشد یا `' admin\n'` باشد، edge case ممکن است. مهم‌تر: role‌های invalid مثل `'ROOT'` یا `'GOD'` بدون خطا قبول می‌شوند. | (۱) `ALTER TABLE app_users ADD CONSTRAINT role_check CHECK (role IN ('ADMIN', 'USER', 'OPERATOR', 'MANAGER'))`. (۲) یا enum type: `CREATE TYPE user_role AS ENUM ('ADMIN', 'USER', ...)`. (۳) migration برای normalize مقادیر موجود. |
| D3-25 | **Migration‌های SKIP شده: چرا و چه‌کار کنیم** | `scripts/apply-all-migrations.mjs:13-18` | `rls_hardening.sql` و `rls_restrict_write_policies.sql` در SKIP list هستند. دلیل: این migrationها به `auth.uid()` و `auth.role()` (Supabase Auth) وابسته‌اند. API محلی از JWT custom استفاده می‌کند (نه Supabase Auth)، پس `auth.uid()` همیشه NULL است و این policyها همه writes را block می‌کنند. به‌جای این migrationها، `zz_security_hardening_final.sql` دیروز اضافه شد که با `current_setting('app.user_id', true)` و `current_setting('app.role', true)` کار می‌کند (که API در `db-session.mjs` تنظیم می‌کند). این درست است. اما **ریسک**: اگر کسی در آینده بخواهد به Supabase Cloud برگردد، این migrationها نیاز به refactor دارند. | (۱) مستندسازی صریح در `README-security.md` که این migrationها فقط برای Supabase Cloud path هستند. (۲) اگر در آینده به Cloud برگشت، باید `auth.uid()` را با `COALESCE(auth.uid(), current_setting('app.user_id', true)::uuid)` جایگزین کرد. (۳) نگه داشتن این فایل‌ها در repo برای reference، اما در SKIP list. |
| D3-26 | **debug mode در production نمی‌تواند خاموش شود** | `scripts/local-api-server.mjs:1227-1229` | `if (AUTH_ENABLED && !SESSION.enabled) { console.warn('SECURITY: ...') }` و `if (DB.user === 'postgres') { console.warn('SECURITY: ...') }` — این warningها خوب هستند اما در production اگر اپراتور یادش برود `newray_app` set کند، فقط warning می‌بیند نه fail. | (۱) `NODE_ENV=production` باید این warningها را به **fatal** تبدیل کند (`process.exit(1)`). (۲) یا حداقل alert به monitoring. |
| D3-27 | **CSP `unsafe-inline` در script-src** | `index.html:6` | `script-src 'self' 'unsafe-inline'` اجازه inline script می‌دهد. اگر XSS پیدا باشد، attacker می‌تواند inline script تزریق کند. Vite در production به‌طور پیش‌فرض inline script برای module preload استفاده می‌کند، اما با nonce قابل حل است. | (۱) استفاده از nonce-based CSP: `<script nonce="...">` و `script-src 'self' 'nonce-...'`. (۲) Vite plugin `vite-plugin-csp` برای auto nonce. (۳) تا آن زمان، حداقل `unsafe-eval` نباشد (الان نیست، خوب). |
| D3-28 | **هیچ dependency audit در CI** | (CI file: `.github/workflows/ci.yml`) | در `package.json` script برای `npm audit` نیست. در CI نیز step audit وجود ندارد (بر اساس go-live-security.md). | (۱) اضافه کردن `npm audit --audit-level=high --production` به CI. (۲) Dependabot یا Renovate برای PR خودکار. (۳) Snyk یا GitHub Dependabot alerts. |
| D3-29 | **path traversal در storage: قوی‌تر اما نه کافی** | `scripts/local-api-server.mjs:1040,1051` | `safeName = objectPath.replace(/\\/g, '/').replace(/\.\./g, '')`. این pattern در اکثر cases safe است اما: (الف) `....` -> دو `..` که هر دو حذف می‌شوند -> safe. (ب) `..%2F..` URL decoded به `../..` سپس `..` حذف -> safe. (پ) اما اگر بعد از `..` حذف، نتیجه `/etc/passwd` شود (با absolute path)، `path.join(dir, '/etc/passwd')` در Node.js `/etc/passwd` می‌دهد (نه `${dir}/etc/passwd`)! این **بحرانی** است. | (۱) `path.resolve(dir, safeName)` و check `if (!full.startsWith(dir + path.sep))` reject. (۲) reject اگر `safeName` با `/` شروع شود (absolute path). (۳) reject اگر `safeName` شامل null byte باشد. |
| D3-30 | **`Permission-Definitions` sync از فرانت (user non-admin می‌تواند sync کند)** | `services/accessControl.ts:43-62` | `syncPermissionDefinitions` از فرانت `upsert` به `permission_definitions` می‌زند. اگرچه این جدول در `ADMIN_WRITE_TABLES` است (line 209 of allowed-tables.mjs) و API فقط admin اجازه write می‌دهد، اما در fallback Supabase Cloud path، هر کاربر authenticated می‌تواند بنویسد (`GRANT SELECT, INSERT, UPDATE, DELETE` در access_control.sql:104-106). اگر مهاجم با نقش authenticated (نه admin) روی Supabase Cloud بنویسد، می‌تواند permission‌های مخرب inject کند. | (۱) `REVOKE INSERT, UPDATE, DELETE ON permission_definitions FROM anon, authenticated`. (۲) `GRANT SELECT ON permission_definitions TO newray_app`. (۳) sync فقط از admin script (`scripts/sync-permissions.mjs`) انجام شود، نه از فرانت. (۴) یا fallback اگر API key + admin session داشته باشد. |

## ۳) مواردی که باید قبل از شروع توسعه فعال رفع شوند (P0)

به ترتیب اولویت:

1. **D3-1 (SQL Query Builder):** `REVOKE EXECUTE ON exec_read_only_query FROM anon, authenticated` + blocklist داخل تابع + `statement_timeout`. بدون این، admin می‌تواند password_hashها را extract کند (که با D3-5 و D3-6 که fallback plain-text دارند، فاجعه‌بار است).
2. **D3-5 + D3-6 (fallback plain-text):** حذف fallback در `verifyPassword` (API) و `verify_password_hash` (DB). پس از migration کامل، `DROP COLUMN password`.
3. **D3-2 (password policy):** `MIN_PASSWORD_LENGTH=10` + complexity + history + blacklist.
4. **D3-3 (account lockout):** کاهش `AUTH_RATE_MAX` به ۵ + lockout بعد از ۵ failed.
5. **D3-7 (bootstrap admin/reset scripts):** gate با `ALLOW_DANGEROUS_RESET=1`.
6. **D3-8 (CORS + secrets):** `LOCAL_API_CORS_ORIGIN=<explicit>` + چرخش کلیدها.
7. **D3-4 (session in localStorage):** مهاجرت به HttpOnly cookie (نیازمند refactor فرانت + API).
8. **D3-29 (path traversal absolute):** `path.resolve` + prefix check.

## ۴) مواردی که می‌توانند در طول توسعه رفع شوند (P1/P2)

- **P1 (هفته اول):** D3-9 (server-side timeout)، D3-10 (operation-level RBAC)، D3-11 (failed login audit)، D3-12 (timing oracle)، D3-13 (XFF validation)، D3-14 (genai pin)، D3-15 (xlsx upgrade)، D3-16 (file upload validation)، D3-17 (system_logs revoke)، D3-18 (is_default_password trigger)
- **P2 (طولانی‌مدت):** D3-19 (session fixation)، D3-20 (CSRF با cookie)، D3-21 (PII encryption)، D3-22 (backup encryption)، D3-23 (debug info)، D3-24 (role CHECK)، D3-25 (SKIP docs)، D3-26 (NODE_ENV fail)، D3-27 (CSP nonce)، D3-28 (npm audit CI)، D3-30 (permission_definitions revoke)

## ۵) توصیه‌های config

### `.env.local` (سرور API — production)
```env
# تغییرات لازم نسبت به وضعیت فعلی:
MIN_PASSWORD_LENGTH=10                    # تغییر از 8 به 10
LOCAL_API_CORS_ORIGIN=http://<server-ip>  # تغییر از * به explicit
AUTH_RATE_MAX=10                          # تغییر از 60 به 10
LOCAL_API_SESSION_TTL_MS=3600000          # تغییر از 8h به 1h (تا D3-9 رفع شود)
# در صورت رفع D3-3:
ACCOUNT_LOCKOUT_THRESHOLD=5
ACCOUNT_LOCKOUT_DURATION_MS=900000        # 15 دقیقه
```

### `.env.production` (فرانت)
```env
VITE_API_URL=http://<server-ip>
VITE_API_KEY=<random-64-char>
VITE_INTERNAL_NETWORK=true
VITE_BASE_URL=/
# حذف VITE_GEMINI_API_KEY اگر استفاده نمی‌شود (الان در .env.local هست)
```

### توصیه‌های اضافی
- **`newray_app` نقش DB**: در `.env.local` فعلی `API_POSTGRES_USER=newray_app` set شده (خوب)، اما `POSTGRES_PASSWORD=Rahil1367@` هم برای postgres و هم برای newray_app یکسان است. این یعنی اگر `newray_app` leak شود، postgres password هم leak شده. پسوردهای متفاوت برای نقش‌های مختلف.
- **`LOCAL_API_JWT_SECRET`**: در `.env.local` فعلی `newray-dev-jwt-secret-min16chars` است — این dev secret است و در production باید random 32+ char باشد.
- **`smoke-test-api.mjs`**: از admin/admin استفاده می‌کند. در CI production، باید از admin با پسورد random در env استفاده کند.

## ۶) جمع‌بندی

زیرساخت امنیتی پس از رفع ۸ مسئله بحرانی دیروز به‌طور قابل توجهی بهبود یافته است. اما **۸ مسئله P0** باقی مانده که باید قبل از شروع توسعه فعال رفع شوند. مهم‌ترین: SQL Query Builder (که با GRANT به anon/authenticated و نبود blocklist، به admin اجازه extract password_hash می‌دهد)، fallback plain-text در verifyPassword (هم API هم DB)، پالیسی رمز عبور ضعیف (طول ۸ بدون complexity/history/blacklist)، نبود account lockout با rate limit ناکافی، و session در localStorage.

پس از رفع P0ها (تخمین ۳-۵ روز کاری)، سطح پذیرش امنیتی برای محیط صنعتی LAN با ۲۰۰ کاربر قابل دفاع است. P1ها در هفته اول production و P2ها در ماه اول.

**توصیه نهایی**: پیش از شروع توسعه فعال، (الف) رفع ۸ مورد P0 به ترتیب بالا، (ب) اجرای `npm run db:migrate` برای اعمال `zz_security_hardening_final.sql` اگر هنوز اعمال نشده، (ج) چرخش کامل کلیدهای افشا‌شده (Google API Key، Supabase anon key، POSTGRES_PASSWORD، LOCAL_API_JWT_SECRET)، (د) تست penetration از طریق API با کاربر non-admin برای verify RBAC، (هـ) تست SQL Query Builder با query `SELECT password_hash FROM app_users` برای verify که reject می‌شود.


---
Task ID: D5
Agent: ux-ui-reviewer (Senior UX/UI & Accessibility)
Task: بررسی عمیق UX/UI و دسترس‌پذیری رای‌نو با تمرکز بر محیط صنعتی (کارخانه، کاربر فنی، دستگاه لمسی)

Work Log:
- مطالعه worklog.md و گزارش‌های قبلی (Task 0، 3، 4، 5، 6، FIX) برای جلوگیری از تکرار
- مطالعه کامل فایل‌های کلیدی: components/Layout.tsx (937), components/SmartTable.tsx (975), components/DynamicFormRenderer.tsx (1227 بخش‌های کلیدی), components/ConfirmModal.tsx, components/FeedbackModal.tsx, components/ReportSubmitConfirmModal.tsx, components/ReportSaveButton.tsx, components/ShamsiDatePicker.tsx, components/ClockTimePicker.tsx, components/IranianPlateInput.tsx, components/MasterDataSelect.tsx, components/LookupField.tsx, components/ChatAssistant.tsx, components/SplashScreen.tsx, components/SnowEffect.tsx, components/DataPage.tsx, components/MatrixCellInput.tsx, components/PwaInstallButton.tsx
- مطالعه contexts/AppContext.tsx (793), hooks/useNoteReminders.ts, hooks/useUnreadPolling.ts, hooks/usePwaInstall.ts, hooks/useReportModuleLayoutBack.ts
- مطالعه pages: auth/Login.tsx, core/Dashboard.tsx (785), core/Settings.tsx, reports/Reports.tsx (837 بخش کلیدی), reports/DynamicReportRuntime.tsx, workflow/Inbox.tsx, workflow/Messages.tsx, workflow/Notes.tsx, maintenance/WorkOrders.tsx (1044 بخش کلیدی)
- مطالعه utils/feedback.ts, utils/formatDbError.ts, utils/validateDynamicForm.ts
- مطالعه config/colorThemes.ts, config/themePatterns.ts, utils/colorTheme.ts
- مطالعه index.html, index.css (443), tailwind.config.js, public/404.html, App.tsx, index.tsx, vite.config.ts
- جستجوی الگوها با Grep: alert(, window.confirm(, aria-label, aria-modal, aria-expanded, aria-live, role="dialog", role="alert", role="status", aria-invalid, aria-describedby, FocusTrap/useFocusTrap, prefers-color-scheme, prefers-contrast, navigator.onLine, offline/online events, barcode/QR/scanner, debounce/throttle, autosave/draft, fontSize/fontScale, min-h-[44px], Skeleton, BroadcastChannel, ErrorBoundary, vite-plugin-pwa runtimeCaching, onNeedRefresh
- شمارش دقیق: 238 مورد `alert(` در 54 فایل، 6 مورد `window.confirm(`، 12 مورد `aria-modal=` (فقط 3 کامپوننت مودال)، 0 مورد focus-trap، 0 مورد aria-invalid/aria-describedby، 0 مورد prefers-color-scheme، 0 مورد navigator.onLine در App/Layout، 1 مورد role="status" (فقط Login)

Stage Summary:
رای‌نو در زمینه‌ی RTL-native، شمسی‌سازی، تم‌بندی ۸ گانه، lazy-loading، prefers-reduced-motion، :focus-visible، و Splash انیمیشن‌دار پایه قوی دارد. اما ۵ مسئله بحرانی برای محیط صنعتی وجود دارد: (۱) ۲۳۸ `alert()` به‌عنوان مکانیزم اصلی feedback — بلاک‌کننده، ناگهانی، و غیرقابل دسترس برای screen readerها؛ (۲) auto-logout بدون هشدار قبلی و countdown — از دست رفتن داده‌ی فرم در حال تکمیل؛ (۳) PWA بدون offline indicator، بدون update notification، و بدون fallback آفلاین برای API؛ (۴) نبود focus trap در ۱۲+ مودال — Tab از مودال خارج می‌شود؛ (۵) SmartTable با double-click برای ویرایش و بدون virtualization — روی دستگاه لمسی کار نمی‌کند و با ۲۰۰ ردیف کند می‌شود. همچنین نبود barcode scanner integration در فرم‌های اصلی، نبود font size قابل تنظیم، نبود global search، نبود breadcrumb، touch target‌های زیر ۴۴px، و نبود retry در error state‌ها از جنبه‌های مهم ضعف UX صنعتی هستند. گزارش کامل با شاهد فایل/خط در ادامه آمده است.

---

# گزارش تخصصی بررسی UX/UI و دسترس‌پذیری — پروژه رای‌نو (Task ID: D5)

## ۱) خلاصه اجرایی

رای‌نو یک CMMS/EAM صنعتی با کاربران فنی کارخانه است. پروژه در زمینه RTL، شمسی‌سازی، تم‌بندی، و انیمیشن‌های ظریف بالغ است. اما از منظر **UX صنعتی** — جایی که کاربر در محیط پر سروصدا، با نور کم، روی دستگاه لمسی، با دستکش، و تحت فشار زمان کار می‌کند — شکاف‌های جدی وجود دارد. **۲۳۸ `alert()` بلاک‌کننده**، **auto-logout بدون هشدار**، **PWA بدون offline واقعی**، **نبود focus trap**، **نبود virtualization و double-click برای ویرایش**، **touch target‌های زیر ۴۴px**، و **نبود barcode scanner** در فرم‌های اصلی، تجربه کاربر فنی را به‌شدت تخریب می‌کنند.

پیش از go-live، ۶ مورد بحرانی (P0) باید رفع شوند. ۱۴ مورد P1 در اولین sprint پس از go-live، و ۱۸ مورد P2/P3 در فاز بعدی.

---

## ۲) نقاط قوت UX/UI (شاهد فایل/خط)

| # | مورد | شاهد |
|---|------|------|
| 1 | RTL-native با `dir="rtl"` در `<html>` و `direction: rtl` در body | `index.html:2`, `index.css:16` |
| 2 | شمسی‌سازی جامع: ShamsiDatePicker، ClockTimePicker، getShamsiDate، gregorianToJalali، shift rotation، Persian day names | `components/ShamsiDatePicker.tsx`, `components/ClockTimePicker.tsx`, `utils/index.ts`, `pages/core/Dashboard.tsx:96` |
| 3 | ۸ تم رنگی متمایز با RGB triplet + `<alpha-value>` و الگوی SVG اختصاصی هر تم | `config/colorThemes.ts:29-126`, `config/themePatterns.ts:8-130` |
| 4 | `prefers-reduced-motion` سراسری برای احترام به ترجیح کاربر | `index.css:386-395` |
| 5 | `:focus-visible` سراسری برای دسترس‌پذیری کیبورد | `index.css:379-383` |
| 6 | Splash با انیمیشن SVG (morph line → triangle → rhombus stack → flash dot) | `components/SplashScreen.tsx:131-204` |
| 7 | Skeleton CSS class تعریف‌شده (shimmer animation) | `index.css:336-354` |
| 8 | ConfirmModal، FeedbackModal، ReportSubmitConfirmModal با `role="dialog"`, `aria-modal="true"`, `aria-labelledby` | `components/ConfirmModal.tsx:32-33`, `components/FeedbackModal.tsx:74-77`, `components/ReportSubmitConfirmModal.tsx:35-38` |
| 9 | IranianPlateInput با aria-label فارسی توصیفی روی هر فیلد و `inputMode="numeric"` | `components/IranianPlateInput.tsx:142,149,165,185,219,226,242,254` |
| 10 | ClockTimePicker با `createPortal` برای z-index صحیح و positioning هوشمند (RTL-aware) | `components/ClockTimePicker.tsx:25-44,245` |
| 11 | SmartTable با column resize، drag-reorder، visibility، checkbox filter، column search، server-side pagination | `components/SmartTable.tsx` کلاً |
| 12 | `useDeferredValue` برای جستجوی غیرمسدودکننده در SmartTable | `components/SmartTable.tsx:93` |
| 13 | `useUnreadPolling` با توقف هوشمند polling در تب مخفی + pub/sub رویداد | `hooks/useUnreadPolling.ts:47-54` |
| 14 | Dashboard با Quick Access قابل تنظیم توسط کاربر (تا ۱۰ مورد، ذخیره در DB) | `pages/core/Dashboard.tsx:116-119,131-138,306-318` |
| 15 | Empty state در Inbox با icon + متن فارسی | `pages/workflow/Inbox.tsx:634-643` |
| 16 | Login با connection status indicator (checking/connected/error) و retry button | `pages/auth/Login.tsx:33,84-88,239-248` |
| 17 | PWA با manifest، maskable icon، theme-color، apple-touch-icon | `index.html:26-34`, `vite.config.ts:17-58` |
| 18 | فونت Vazirmatn محلی با `font-display: swap` و preload | `index.css:6-12`, `index.html:25` |
| 19 | ErrorBoundary با دو دکمه «تلاش مجدد» و «پاکسازی کش» + جزئیات خطا در `<details>` | `index.tsx:62-126` |
| 20 | اعلان سراسری با acknowledgment per-user (announcement_acknowledgments) | `components/Layout.tsx:258-315` |

---

## ۳) مسائل یافته‌شده — بحرانی (P0)

### 🔴 D5-C1. ۲۳۸ `alert()` به‌عنوان مکانیزم اصلی feedback کاربر
- **شاهد**: 238 مورد در 54 فایل. `utils/feedback.ts:5` — `alert(message)`. موارد سنگین: `utils/validateDynamicForm.ts` (12 alert در یک حلقه — اگر ۵ فیلد نامعتبر باشد، ۵ alert پشت سر هم)، `pages/reports/DynamicReportRuntime.tsx` (16)، `pages/reports/ReportFormDesign.tsx` (13)، `pages/reports/HSEReport.tsx` (9)، `pages/system/SystemConfig.tsx` (9)، `pages/system/AccessManagement.tsx` (8)، `pages/reports/ReportTemplateDesign.tsx` (8)، `pages/engineering/Documents.tsx` (8)، `pages/workflow/ProcessFormDesign.tsx` (8)، `pages/reports/Reports.tsx` (1)
- **مشکل**: `alert()` بلاک‌کننده است، طراحی اپ را ندارد، روی موبایل تمام‌صفحه می‌شود، توسط screen readerها به‌سختی خوانده می‌شود، و در محیط پر سروصدا کارخانه ممکن است کاربر متوجه نشود. در `validateDynamicForm.ts`، اگر چند فیلد نامعتبر باشند، کاربر باید ۵ بار OK بزند و هر بار فقط یک خطا می‌بیند.
- **راه‌حل**: (الف) یک سیستم Toast سراسری (مثلاً `react-hot-toast` یا custom با `role="status"` و `aria-live="polite"`) برای success/warning/info؛ (ب) برای validation، inline error per-field با `aria-invalid="true"` و `aria-describedby="error-id"`؛ (ب) یک `showError(message)` سراسری به‌جای alert در `utils/feedback.ts`.
- **اولویت**: P0 — پیش از go-live.

### 🔴 D5-C2. Auto-logout بدون هشدار قبلی، بدون countdown، بدون «ادامه نشست» — از دست رفتن داده فرم
- **شاهد**: `contexts/AppContext.tsx:131` — `inactivityLimit = 300000` (۵ دقیقه پیش‌فرض). `AppContext.tsx:611` — `logoutTimerRef.current = setTimeout(() => handleLogout(true), inactivityLimit)`. `App.tsx:110-132` — مودال `autoLogoutModal` پس از logout نمایش داده می‌شود (نه قبل). `App.tsx:121` — «به دلیل عدم فعالیت به مدت X دقیقه... خارج شدید.»
- **مشکل**: کاربر فنی در حال پر کردن فرم طولانی WorkOrders (با labor rows، parts، docs) است؛ بعد از ۵ دقیقه بی‌حرکتی، نشست بسته می‌شود و **همه داده‌ی فرم از بین می‌رود** بدون اینکه کاربر هشدار ببیند. مودال فقط پس از خروج نمایش داده می‌شود و فقط دکمه «متوجه شدم» دارد — کاربر باید دوباره login کند و فرم را از نو پر کند.
- **راه‌حل**: (الف) ۶۰ ثانیه قبل از `inactivityLimit`، یک modal با countdown زنده نمایش داده شود: «نشست شما تا ۵۹...۵۸... ثانیه دیگر پایان می‌یابد. ادامه می‌دهید؟» با دو دکمه «ادامه نشست» (reset timer) و «خروج»؛ (ب) قبل از logout واقعی، draft فرم فعال در `sessionStorage` ذخیره شود تا پس از re-login قابل بازیابی باشد؛ (ج) `inactivityLimit` پیش‌فرض به ۱۵ دقیقه افزایش یابد (۵ دقیقه برای اپ سازمانی پرکاربرد بسیار کوتاه است).
- **اولویت**: P0 — پیش از go-live.

### 🔴 D5-C3. PWA بدون offline indicator، بدون update notification، بدون fallback آفلاین برای API
- **شاهد**: `vite.config.ts:44-52` — `runtimeCaching` فقط `NetworkOnly` برای `/rest/`, `/auth/`, `/storage/` تعریف کرده (بدون `options.fallback`). `index.tsx:10-15` — `registerSW({ immediate: true, onOfflineReady() })` بدون `onNeedRefresh`. جستجوی Grep برای `navigator.onLine` در App/Layout → صفر نتیجه. جستجوی Grep برای `aria-live` یا `role="alert"` → صفر.
- **مشکل**: کارخانه ممکن است قطعی شبکه داشته باشد. وقتی شبکه قطع می‌شود، کاربر هیچ indicatorی نمی‌بیند — هر کلیک روی منو به API می‌رسد و fail می‌شود با پیام مبهم `formatDbError` («اتصال به پایگاه داده برقرار نیست»). هیچ صف همگام‌سازی برای mutation‌ها وجود ندارد. وقتی نسخه جدید SW آماده می‌شود، کاربر بدون اطلاع از نسخه قدیمی استفاده می‌کند تا یک reload کامل انجام دهد.
- **راه‌حل**: (الف) یک `<OfflineBanner>` سراسری در `Layout` که هنگام `navigator.onLine === false` (با `online`/`offline` events) نمایش داده شود: «شما آفلاین هستید — برخی عملیات ممکن است کار نکنند»؛ (ب) برای endpoint‌های GET read-only با `NetworkFirst` + fallback به cache؛ (ج) `workbox-background-sync` برای صف mutation‌های POST/PUT در IndexedDB؛ (د) `onNeedRefresh` در `registerSW` با toast «نسخه جدید آماده است — بارگذاری مجدد؟».
- **اولویت**: P0 — پیش از go-live.

### 🔴 D5-C4. نبود focus trap در ۱۲+ مودال — Tab از مودال خارج می‌شود
- **شاهد**: جستجوی Grep برای `FocusTrap|useFocusTrap` → صفر نتیجه. مودال‌های بدون focus trap: `Layout.tsx:513-538` (اعلان سراسری)، `Layout.tsx:541-628` (alert یادآوری + snooze picker)، `Layout.tsx:631-659` (تأیید خروج)، `App.tsx:110-132` (auto-logout)، `Dashboard.tsx:724-779` (ویرایش quick links)، `Inbox.tsx` (مودال ارجاع/کامنت در CartableItemDetailPanel)، `Notes.tsx` (مودال ویرایش یادداشت)، `Messages.tsx` (مودال مشاهده پیام)، `Reports.tsx` (مودال‌های گزارش)، `Settings.tsx:197` (FeedbackModal)، `DynamicReportRuntime.tsx` (ReportSubmitConfirmModal).
- **مشکل**: وقتی مودال باز است، Tab کاربر به محتوای زیرین می‌رود. کاربر کیبوردی نمی‌تواند focus را در مودال نگه دارد. نقض WCAG 2.4.3 (Focus Order). روی دستگاه لمسی با کیبورد بلوتوثی (که در کارخانه برای data entry سریع استفاده می‌شود) این مشکل جدی‌تر است.
- **راه‌حل**: یک hook `useFocusTrap(ref, isOpen)` سراسری که: (الف) وقتی مودال باز شد، focus به اولین عنصر قابل focus در مودال برود؛ (ب) Tab در آخرین عنصر → focus به اولین عنصر (cycle)؛ (ج) Shift+Tab در اولین عنصر → focus به آخرین؛ (د) Escape مودال را ببندد؛ (هـ) وقتی مودال بسته شد، focus به trigger button بازگردد. کتابخانه سبک `focus-trap-react` یا پیاده‌سازی دستی.
- **اولویت**: P0 — پیش از go-live.

### 🔴 D5-C5. SmartTable: double-click برای ویرایش + نبود virtualization — نامناسب برای لمسی و داده زیاد
- **شاهد**: `components/SmartTable.tsx:841-847` — `onClick={() => handleSelectOne(item.id)}` (انتخاب)، `onDoubleClick={(e) => { ... if (onEdit) void onEdit(item); else if (onViewDetails) void onViewDetails(item); }}` (ویرایش). `hooks/useServerTable.ts:77` — `maxRows = 15000`. `SmartTable.tsx:95` — `rowsPerPage = 10` پیش‌فرض، اما `SmartTable.tsx:911-914` گزینه‌های 10/50/100/200 دارد. جستجوی Grep برای `react-window|react-virtual|@tanstack/react-virtual` → صفر.
- **مشکل**: (الف) روی دستگاه لمسی، double-click قابل تشخیص نیست — کاربر باید دو بار ضربه بزند که اولی انتخاب و دومی (که به‌عنوان double ثبت نمی‌شود) هیچ کاری نمی‌کند. کاربر فنی برای باز کردن یک دستور کار باید به جای دو ضربه، روی checkbox بزند و بعد روی دکمه ویرایش؛ (ب) با 200 ردیف در یک صفحه × 20 ستون = 4000 سلول همزمان رندر می‌شود؛ برای جدول کارتابل با ۱۵۰۰۰ رکورد، scroll جایی ندارد چون همه در یک صفحه کلاینت-side slice می‌شود.
- **راه‌حل**: (الف) single-click روی row → باز کردن detail/edit (با یک دکمه انتخاب جداگانه یا long-press برای انتخاب multi)؛ (ب) `@tanstack/react-virtual` روی tbody برای virtualization؛ (ج) صفحه‌بندی واقعی سرور-side با `range(from, to)` و `count: 'exact'` در `useServerTable` (نه limit 15000).
- **اولویت**: P0 — پیش از go-live (double-click روی موبایل کار نمی‌کند).

### 🔴 D5-C6. ۶ `window.confirm()` بدون styling و بدون a11y — در کنار `ConfirmModal` که وجود دارد
- **شاهد**: `pages/workflow/Notes.tsx:135` — `window.confirm('Delete note?')` (متن انگلیسی!). `pages/system/DataEntryToolSettings.tsx:217`, `pages/reports/ReportTemplateDesign.tsx:890`, `pages/maintenance/WorkOrders.tsx:500` — `window.confirm("آیا از ثبت درخواست و ارسال به کارتابل اطمینان دارید؟")`, `components/ProcessEntityFormPage.tsx:202`, `pages/admin/useAdminLogic.ts:820`. در مقابل، `components/ConfirmModal.tsx` و `components/ReportSubmitConfirmModal.tsx` وجود دارند و در `DataPage.tsx:236-243` و `DynamicReportRuntime.tsx` استفاده شده‌اند.
- **مشکل**: `window.confirm()` از موتور رندر مرورگر استفاده می‌کند — در Firefox/Chrome/Safari ظاهر متفاوت دارد، در PWA standalone ظاهر plugin-managed دارد، متن انگلیسی (Notes.tsx)، بدون کنترل روی دکمه‌ها، بدون focus trap، بدون aria. **ناسازگاری کامل با `ConfirmModal` که وجود دارد.**
- **راه‌حل**: همه‌ی `window.confirm()` به `ConfirmModal` یا `ReportSubmitConfirmModal` (بسته به context) مهاجرت کنند. یک helper `confirmAsync({ title, message, confirmText, variant })` در `utils/feedback.ts` که یک Promise برمی‌گرداند.
- **اولویت**: P0.

---

## ۴) مسائل یافته‌شده — بالا (P1)

### 🟠 D5-H1. نبود aria-label روی دکمه‌های آیکن‌محور در Layout و SmartTable
- **شاهد**: `Layout.tsx:689-691` (دکمه بستن سایدبار موبایل — فقط `<X>` بدون label و بدون title)، `Layout.tsx:706-712` (collapse toggle — فقط `title`، بدون `aria-label`)، `Layout.tsx:884-892` (theme toggle — فقط `title`), `Layout.tsx:894-902` (logout — فقط `title`)، `Layout.tsx:910-912` (hamburger — بدون `aria-label` و بدون `title`), `Layout.tsx:914-916` (back button — بدون `aria-label` و بدون `title`). `SmartTable.tsx:574-609` (دکمه‌های filter/add/clear/columns — فقط `title`). `SmartTable.tsx:923-968` (دکمه‌های pagination — فقط `title`). `Inbox.tsx:722-724` (refresh — فقط `title`).
- **مشکل**: `title` attribute برای screen readerها به‌عنوان نام قابل اعتماد نیست (WCAG 4.1.2). کاربر کیبوردی/screen reader نمی‌تواند منظور دکمه را تشخیص دهد. در محیط کارخانه با کاربران مسن یا کم‌بینا، این بحرانی است.
- **راه‌حل**: همه‌ی دکمه‌های آیکن‌محور باید `aria-label` فارسی داشته باشند. مثلاً `aria-label="بستن منو"`، `aria-label="باز کردن منو"`، `aria-label="بازگشت"`، `aria-label="تغییر تم روشن/تیره"`، `aria-label="خروج از حساب"`.
- **اولویت**: P1.

### 🟠 D5-H2. Touch target‌های زیر ۴۴px — نقض WCAG 2.5.5
- **شاهد**: `SmartTable.tsx:574-609` — `p-2 rounded-lg` با `w-5 h-5` icon = ~36px. `SmartTable.tsx:923-968` — pagination buttons `p-2 border` با `w-4 h-4` icon = ~32px. `Inbox.tsx:722-724` — refresh `p-1` با `w-4 h-4` = ~32px. `Layout.tsx:910-912` — hamburger `p-2` با `w-6 h-6` = ~40px (borderline). `Layout.tsx:697-703` — submenu toggle `p-1.5` با `w-5 h-5` = ~36px.
- **مشکل**: WCAG 2.5.5 حداقل 44×44px را برای touch target الزامی می‌کند. در محیط کارخانه با دستکش یا انگشتان خسته، 32px بسیار کوچک است. کاربر به‌جای دکمه، روی cell مجاور ضربه می‌زند.
- **راه‌حل**: همه‌ی دکمه‌های آیکن‌محور به `min-h-[44px] min-w-[44px]` با `flex items-center justify-center` تغییر کنند. برای دکمه‌های متراکم (pagination)، فاصله `gap-1` به `gap-2` افزایش یابد.
- **اولویت**: P1.

### 🟠 D5-H3. نبود skeleton loader در SmartTable، DataPage، Inbox، Reports، Dashboard widgets
- **شاهد**: `index.css:336-354` — کلاس `.skeleton` با shimmer تعریف شده. اما فقط در `features/inspection/components/SkeletonCard.tsx` و `AnalyticsDashboard.tsx:139-141` استفاده شده. `SmartTable.tsx:828-836` — spinner `RefreshCw` + متن «در حال دریافت اطلاعات...». `Inbox.tsx:624-632` — spinner `RefreshCw`. `Dashboard.tsx:522,575,621` — EmptyState با «در حال بارگذاری...». `Reports.tsx` — spinner.
- **مشکل**: spinner نشان نمی‌دهد چه چیزی در حال بارگذاری است. skeleton شبیه‌ساختار جدول (ردیف‌های خاکستری با عرض ستون‌ها) تجربه بسیار بهتری می‌دهد — کاربر می‌بیند ساختار چیست و CLS کاهش می‌یابد.
- **راه‌حل**: (الف) یک `SkeletonRow` component در SmartTable که به‌جای spinner، ۵-۱۰ ردیف skeleton با `animate-pulse` نمایش دهد؛ (ب) در Dashboard widgets، skeleton به‌جای EmptyState هنگام loading؛ (ج) در Inbox، skeleton به‌جای spinner.
- **اولویت**: P1.

### 🟠 D5-H4. نبود field-level validation در فرم‌ها — فقط `alert()` یا error box بالای فرم
- **شاهد**: `pages/maintenance/WorkOrders.tsx:449-467` — `validateForm()` یک string برمی‌گرداند → `setErrorMsg(error)` → نمایش در بالای فرم (line 494-497). `utils/validateDynamicForm.ts:46` — `alert(...)` برای هر فیلد نامعتبر. جستجوی Grep برای `aria-invalid|aria-describedby` → صفر نتیجه.
- **مشکل**: کاربر فرم طولانی را پر می‌کند، submit می‌زند، و یک error مبهم در بالای فرم می‌بیند (یا ۵ alert پشت سر هم در `validateDynamicForm`). نمی‌داند کدام فیلد اشتباه است. باید scroll کند تا فیلد را پیدا کند. در محیط کارخانه با نور کم، این خسته‌کننده است.
- **راه‌حل**: (الف) validation در `onBlur` هر فیلد (نه فقط submit)؛ (ب) `aria-invalid="true"` و `aria-describedby="error-{fieldKey}"` روی فیلد نامعتبر؛ (ج) پیام خطای فارسی زیر فیلد با `text-red-600 text-xs`؛ (د) scroll به اولین فیلد نامعتبر با `scrollIntoView({ behavior: 'smooth', block: 'center' })`.
- **اولویت**: P1.

### 🟠 D5-H5. نبود autosave / draft restore برای فرم‌های طولانی
- **شاهد**: جستجوی Grep برای `autosave|sessionStorage.*form|localStorage.*draft` → صفر. `WorkOrders.tsx:218-244` — `formData` state با ۱۸ فیلد، `laborRows`، `partRows`، `docRows`. `DynamicFormRenderer.tsx` — `value` state با arbitrary fields. اگر کاربر در حال پر کردن فرم دستور کار باشد و auto-logout (D5-C2) رخ دهد یا browser crash کند یا tab بسته شود، همه از بین می‌رود.
- **مشکل**: در محیط کارخانه، کاربر ممکن است در حال پر کردن فرم دستور کار باشد که ناگهان شیفت تمام می‌شود، یا برق قطع می‌شود، یا سیستم restart می‌شود. داده‌ی نیمه‌تمام از بین می‌رود و کاربر باید از نو شروع کند.
- **راه‌حل**: (الف) `useFormDraft(formKey, value)` hook که هر ۳۰ ثانیه (یا روی `onChange` با debounce) value را در `sessionStorage` ذخیره کند؛ (ب) هنگام mount فرم، اگر draft موجود باشد، toast «پیش‌نویس ذخیره‌شده یافت شد — بازیابی؟» نمایش دهد؛ (ج) پس از submit موفق، draft پاک شود.
- **اولویت**: P1.

### 🟠 D5-H6. نبود global search — کاربر برای یافتن یک دستور کار باید منو را طی کند
- **شاهد**: جستجوی Grep برای `global search|CommandPalette|Ctrl\+K` → صفر. `Layout.tsx:908-926` — header فقط title + back + PwaInstallButton. `config/dashboardQuickAccess.ts` — فقط quick links (max 10).
- **مشکل**: کاربر فنی می‌خواهد یک دستور کار با tracking code «W2410-0123» را پیدا کند. باید به `/work-orders` برود، در SmartTable جستجو کند، یا در کارتابل فیلتر بزند. اگر نداند کدام ماژول است، باید همه را بررسی کند. در محیط کارخانه با زمان محدود، این کند است.
- **راه‌حل**: یک Command Palette با `Ctrl+K` (یا `Cmd+K` روی Mac) که: (الف) tracking code جستجو کند در work_orders، part_requests، purchase_requests، cartable_items؛ (ب) equipment code/name جستجو کند؛ (ج) menu items را نشان دهد؛ (د) recent items. کتابخانه `cmdk` یا پیاده‌سازی دستی.
- **اولویت**: P1.

### 🟠 D5-H7. نبود breadcrumb — برای مسیرهای تودرتو کاربر گم می‌شود
- **شاهد**: `Layout.tsx:918-920` — فقط `resolvePageTitle(location.pathname)` به‌عنوان h1. مسیرهای تودرتو: `/work-orders/new`، `/admin/:tab`، `/reports/:slug`، `/list-report/edit/:id`. کاربر فقط عنوان صفحه فعلی را می‌بیند، نه مسیر.
- **مشکل**: کاربر در `/reports/shift-report` است، می‌خواهد بداند از کجا آمده. باید back بزند و امیدوار باشد درست برگردد. در اپ سازمانی با ۵۰+ صفحه، breadcrumb ضروری است.
- **راه‌حل**: یک `<Breadcrumb>` component در `Layout` زیر header که با `flattenMenuByPath(menuItems, pathname)` مسیر را بسازد: «داشبورد / گزارشات / گزارش شیفت».
- **اولویت**: P1.

### 🟠 D5-H8. نبود retry button در error state‌ها — فقط بنر قرمز
- **شاهد**: `components/DataPage.tsx:245-253` — `serverError` به‌صورت بنر قرمز با `AlertCircle` و متن، بدون دکمه retry. `pages/workflow/Inbox.tsx:592-596` — `errorMsg` به‌صورت بنر قرمز بدون retry. `pages/reports/Reports.tsx` — error بدون retry.
- **مشکل**: وقتی API fail می‌شود، کاربر فقط خطا را می‌بیند. باید صفحه را reload کند یا در منو دور بزند. در محیط کارخانه با قطعی موقت شبکه، retry سریع ضروری است.
- **راه‌حل**: همه‌ی error state‌ها یک دکمه «تلاش مجدد» داشته باشند که `onReload` یا `loadData` را صدا بزند.
- **اولویت**: P1.

### 🟠 D5-H9. نبود keyboard shortcut برای عملیات رایج
- **شاهد**: جستجوی Grep برای `addEventListener\('keydown'` → فقط `ReportTemplateDesign.tsx:492` و `ReportFormDesign.tsx:545` (صفحات ادمین). `CartableItemListCard.tsx:22` — `onKeyDown={e => e.key === 'Enter' && onOpen()}` (خوب). `Dashboard.tsx:398` — Enter روی کارت تقویم. `Projects.tsx:329,350` — Enter روی input. هیچ shortcut سراسری برای Ctrl+S (save)، Ctrl+N (new)، Esc (close modal)، Ctrl+K (search) وجود ندارد.
- **مشکل**: کاربر فنی برای data entry سریع باید دستش را از کیبورد بردارد و موس را حرکت دهد. در حالی که با Ctrl+S می‌توانست فرم را ذخیره کند.
- **راه‌حل**: یک hook `useGlobalShortcuts` در `Layout` که: `Ctrl+S` → save فرم فعال (با `document.activeElement.closest('form')?.requestSubmit()`)؛ `Esc` → بستن مودال فعال؛ `Ctrl+N` → ثبت جدید در صفحه لیست؛ `Ctrl+/` → نمایش لیست shortcut‌ها.
- **اولویت**: P1.

### 🟠 D5-H10. نبود `prefers-color-scheme` — اولین visit همیشه light
- **شاهد**: `contexts/AppContext.tsx:139` — `useState<boolean>(() => cachedUser?.darkMode ?? localStorage.getItem('theme') === 'dark')`. جستجوی Grep برای `prefers-color-scheme` → صفر.
- **مشکل**: کاربر تازه در محیط کارخانه با OS dark mode، اولین visit light mode می‌بیند (که در نور کم کارخانه چشم را خسته می‌کند). باید دستی به Settings برود و dark mode را فعال کند.
- **راه‌حل**: در `AppContext.tsx:139`، در نبود `cachedUser.darkMode` و `localStorage.theme`، از `window.matchMedia('(prefers-color-scheme: dark)').matches` استفاده شود.
- **اولویت**: P1.

### 🟠 D5-H11. ChatAssistant با مدل اشتباه و کلید نشت‌یافته — در کارخانه کار نمی‌کند
- **شاهد**: `components/ChatAssistant.tsx:109` — `import.meta.env.VITE_GEMINI_API_KEY` (نشت در باندل). `ChatAssistant.tsx:122` — `model: 'gemini-3-flash-preview'` (این مدل وجود ندارد — مدل‌های واقعی: `gemini-2.5-flash`, `gemini-1.5-flash`). `ChatAssistant.tsx:146` — «اگر از داخل ایران متصل هستید، فیلترشکن روشن کنید» — در محیط کارخانه با شبکه‌ی بسته، این غیرممکن است.
- **مشکل**: در کارخانه با شبکه داخلی (بدون اینترنت آزاد)، ChatAssistant اصلاً کار نمی‌کند. حتی اگر کار کند، مدل `gemini-3-flash-preview` در API وجود ندارد و خطا می‌دهد. کلید Gemini در باندل فرانت نشت کرده (نکته‌ی امنیتی که در Task 6 هم ذکر شد).
- **راه‌حل**: (الف) کلید Gemini به بک‌اند منتقل شود (Endpoint داخلی `/api/ai/chat`)؛ (ب) مدل به `gemini-2.5-flash` اصلاح شود؛ (ج) اگر شبکه کارخانه به Gemini دسترسی ندارد، ChatAssistant غیرفعال شود و به‌جای آن یک help/static FAQ نمایش داده شود.
- **اولویت**: P1.

### 🟠 D5-H12. `useNoteReminders` هر ۱۵ ثانیه poll می‌کند (تکرار از Task 6 — تأکید روی محیط کارخانه)
- **شاهد**: `hooks/useNoteReminders.ts:99` — `setInterval(checkReminders, 15000)`. در `Layout.tsx:256` فعال است.
- **مشکل**: در تبلت کارخانه با باتری محدود، هر ۱۵ ثانیه یک query به `personal_notes` می‌زند. در تب مخفی هم متوقف نمی‌شود (برخلاف `useUnreadPolling`). اگر شبکه قطع باشد، هر ۱۵ ثانیه یک خطای console.
- **راه‌حل**: (الف) فاصله به ۶۰-۱۲۰ ثانیه افزایش یابد؛ (ب) با `document.visibilityState` متوقف/راه‌اندازی شود (مانند `useUnreadPolling`).
- **اولویت**: P1.

### 🟠 D5-H13. Splash با progress bar ناقص — duration 6000ms اما splash در 1800/2800ms بسته می‌شود
- **شاهد**: `components/SplashScreen.tsx:14` — `const duration = 6000`. `contexts/AppContext.tsx:589-596` — `setTimeout(() => setShowSplash(false), delay)` با `delay = 1800` (returning user) یا `2800` (new user). progress bar هرگز به ۱۰۰٪ نمی‌رسد.
- **مشکل**: کاربر یک progress bar ناقص می‌بیند که ناگهان ناپدید می‌شود. حس ناپایداری.
- **راه‌حل**: (الف) splash بر اساس `apiSessionReady` و آماده‌شدن داده‌های اولیه بسته شود، نه تایمر ثابت؛ (ب) duration نوار پیشرفت با delay واقعی هماهنگ شود؛ (ج) progress به‌صورت logarithmic نزدیک به ۹۵٪ بماند تا ready شود.
- **اولویت**: P1.

### 🟠 D5-H14. رنگ کنتراست پایین در حالت‌های خاص — نقض WCAG AA
- **شاهد**: `components/SmartTable.tsx:894` — `text-gray-400` روی `bg-white` = نسبت کنتراست ~3.2:1 (زیر 4.5:1 برای متن normal). `SmartTable.tsx:833` — `text-gray-400` برای «در حال دریافت اطلاعات...». `Layout.tsx:735` — `text-[10px] text-gray-500` برای نقش کاربر. `Dashboard.tsx:379` — `text-sm text-gray-400` برای EmptyState. `SmartTable.tsx:778` — `text-gray-400 text-xs` برای «موردی یافت نشد» در منوی فیلتر.
- **مشکل**: در محیط کارخانه با نور کم یا نمایشگر قدیمی، متن‌های `text-gray-400` خوانده نمی‌شوند. WCAG AA حداقل 4.5:1 را الزامی می‌کند.
- **راه‌حل**: `text-gray-400` به `text-gray-500` (4.6:1) یا `text-gray-600` (7:1) ارتقا یابد. برای متن‌های کوچک (`text-xs`، `text-[10px]`) حداقل `text-gray-600`.
- **اولویت**: P1.

---

## ۵) مسائل یافته‌شده — متوسط (P2)

### 🟡 D5-M1. نبود barcode/QR scanner integration در فرم‌های اصلی
- **شاهد**: `features/inspection/components/QRScanner.tsx` فقط در ماژول بازرسی. `WorkOrders.tsx:297` — `handleEquipmentChange(code)` فقط با تایپ دستی کد. `pages/supply/Inventory.tsx`، `pages/supply/PartRequests.tsx` — بدون scanner. جستجوی Grep برای `barcode|Barcode` → صفر در فرم‌های اصلی.
- **مشکل**: در کارخانه، هر تجهیز پلاک یا QR code دارد. کاربر فنی باید کد را دستی تایپ کند (۱۲ کاراکتر) که خطای تایپ دارد و کند است. در ماژول بازرسی QR scanner هست اما در فرم‌های اصلی کاربردی‌تر (دستور کار، انبار) نیست.
- **راه‌حل**: یک `<BarcodeInput>` component که: (الف) `inputMode="numeric"` برای keypad عددی روی تبلت؛ (ب) listener برای barcode scanner USB (که به‌عنوان keyboard input با prefix خاص مثل `~` یا suffix Enter عمل می‌کند)؛ (ج) دکمه «اسکن QR» که دوربین را باز کند (با `getUserMedia` یا `jsQR`).
- **اولویت**: P2.

### 🟡 D5-M2. نبود font size قابل تنظیم — کاربران مسن محروم
- **شاهد**: جستجوی Grep برای `fontSize|fontScale|userFontSize|--app-font` → فقط در `services/reportTemplates.ts` (برای PDF export) و `ReportsDashboard.tsx` (CSS print). در `pages/core/Settings.tsx` هیچ کنترلی برای font size نیست. `tailwind.config.js` بدون تنظیمات font scale.
- **مشکل**: کاربر مسن کارخانه با چشم ضعیف نمی‌تواند font size را بزرگ کند. `user-scalable=no` از viewport حذف شده (در Task FIX اصلاح شد)، اما zoom مرورگر روی PWA standalone کار نمی‌کند.
- **راه‌حل**: (الف) یک `--app-font-scale` CSS variable که در `:root` تنظیم شود؛ (ب) در Settings.tsx، یک slider «اندازه متن» با سه حالت «کوچک / متوسط / بزرگ» (scale: 0.9 / 1.0 / 1.15)؛ (ج) `body { font-size: calc(1rem * var(--app-font-scale, 1)); }` در index.css؛ (د) ذخیره در `user_preferences`.
- **اولویت**: P2.

### 🟡 D5-M3. نبود high-contrast mode — برای محیط با نور زیاد (بیرون کارخانه)
- **شاهد**: جستجوی Grep برای `prefers-contrast` → صفر. `config/colorThemes.ts` — ۸ تم با کنتراست متفاوت اما هیچ‌کدام high-contrast واقعی نیستند. `midnight` تیره‌ترین است اما برای نور زیاد مناسب نیست.
- **مشکل**: در محیط با نور شدید (مثلاً پنجره‌ای رو به آفتاب در دفتر سرپرست)، رنگ‌های pastel خوانده نمی‌شوند.
- **راه‌حل**: یک تم `high-contrast` اضافه شود: پس‌زمینه سفید/سیاه خالص، متن سیاه/سفید خالص، border ضخیم (2px)، بدون opacity. یا پشتیبانی از `@media (prefers-contrast: more)`.
- **اولویت**: P2.

### 🟡 D5-M4. multi-tab auto-logout race condition
- **شاهد**: `contexts/AppContext.tsx:607` — `localStorage.setItem('lastActivityTime', Date.now().toString())` مشترک بین tab‌ها. اما `AppContext.tsx:611` — `logoutTimerRef.current = setTimeout(...)` per-tab. `AppContext.tsx:575-583` — بررسی `lastActivityTime` فقط در mount.
- **مشکل**: اگر کاربر در tab A فعال باشد و tab B در پس‌زمینه باشد، tab B همچنان timer خود را دارد. اگر کاربر در tab A ۶ دقیقه فعال باشد، tab B ممکن است logout کند (چون visibilityChange در tab B فقط `fetchSessionTimeout` را reset می‌کند، نه `inactivityLimit` را).
- **راه‌حل**: (الف) `BroadcastChannel` API برای هماهنگی logout بین tab‌ها؛ (ب) یا `storage` event listener برای `lastActivityTime` — هر tab وقتی `lastActivityTime` در tab دیگری به‌روزرسانی شود، timer خود را reset کند.
- **اولویت**: P2.

### 🟡 D5-M5. SmartTable column show/hide پنهان پشت right-click
- **شاهد**: `components/SmartTable.tsx:526-530` — `handleHeaderContextMenu` روی `<thead>`. `SmartTable.tsx:603-609` — دکمه `Columns3` در toolbar هم هست اما فقط با `e.clientX, e.clientY` position می‌گیرد (menu位置 نادرست روی موبایل).
- **مشکل**: کاربر فنی «راست‌کلیک» را نمی‌داند. حتی اگر بداند، روی دستگاه لمسی right-click وجود ندارد (long-press ممکن است کار کند اما کشف نشدنی است). دکمه `Columns3` وجود دارد اما منوی آن position-based است و روی موبایل ممکن است خارج صفحه برود.
- **راه‌حل**: (الف) دکمه `Columns3` به‌جای position-based، منوی fixed در زیر toolbar باز کند (با `absolute top-full right-0`)؛ (ب) tooltip «ستون‌های قابل نمایش» روی دکمه؛ (ج) `aria-haspopup="menu"` و `aria-expanded`.
- **اولویت**: P2.

### 🟡 D5-M6. empty state فقط متن — بدون illustration و بدون CTA
- **شاهد**: `SmartTable.tsx:891-897` — «موردی یافت نشد.» بدون icon و CTA. `Dashboard.tsx:374-381` — `EmptyState` component با icon + text اما بدون CTA. `Inbox.tsx:634-643` — `CheckCircle` + text بدون CTA. `Notes.tsx` — empty state بدون CTA.
- **مشکل**: کاربر می‌بیند «موردی یافت نشد» اما نمی‌داند بعد چه کند. آیا باید جدید ثبت کند؟ آیا فیلتر را عوض کند؟
- **راه‌حل**: empty state با: (الف) illustration (SVG inline، نه تصویر خارجی)؛ (ب) text توضیحی («هنوز دستور کاری ثبت نشده است»)؛ (ج) CTA («ثبت دستور کار جدید» → `onAdd`).
- **اولویت**: P2.

### 🟡 D5-M7. صف ۴۰۴ طراحی نشده — `<Navigate to="/" />` مسیر ناشناخته را می‌بلعد
- **شاهد**: `App.tsx:215` — `<Route path="*" element={<Navigate to="/" />} />`. `public/404.html` — فقط یک script redirect برای GitHub Pages SPA fallback (متن انگلیسی «Redirecting...»، بدون styling).
- **مشکل**: اگر کاربر URL اشتباه وارد کند یا bookmark قدیمی داشته باشد، بدون اطلاع به Dashboard منتقل می‌شود. نمی‌داند چه اتفاقی افتاد.
- **راه‌حل**: یک `<NotFoundPage>` با: «صفحه یافت نشد — ممکن است آدرس اشتباه باشد یا صفحه حذف شده باشد.» + دکمه «بازگشت به داشبورد» + دکمه «بازگشت به صفحه قبل». در `App.tsx:215` جایگزین `Navigate` شود.
- **اولویت**: P2.

### 🟡 D5-M8. نبود onboarding / first-time guidance
- **شاهد**: `SplashScreen.tsx` — فقط انیمیشن لوگو، بدون معرفی feature. جستجوی Grep برای `walkthrough|tour|coachmark|onboarding` → صفر. `ChatAssistant.tsx` — یک پیام خوش‌آمد دارد اما نیاز به Gemini API دارد.
- **مشکل**: کاربر فنی تازه‌وارد هیچ راهنمایی نمی‌بیند. باید با آزمون و خطا یاد بگیرد. در کارخانه با زمان محدود، این کند است.
- **راه‌حل**: (الف) یک `useOnboarding(user.id)` hook که در اولین login، یک walkthrough ۴ مرحله‌ای نشان دهد (منو سمت راست، کارتابل، ثبت دستور کار، تنظیمات)؛ (ب) با `localStorage.onboarding_done_${userId}` یا `user_preferences.onboarded` flag؛ (ج) کتابخانه `driver.js` یا `react-joyride`.
- **اولویت**: P2.

### 🟡 D5-M9. `validateDynamicForm` با alert در حلقه — ۵ خطا = ۵ alert
- **شاهد**: `utils/validateDynamicForm.ts:46,52,56,60,74,81,91,95,103,112,116,132` — ۱۲ `alert()` در یک تابع.
- **مشکل**: اگر کاربر ۵ فیلد نامعتبر داشته باشد، پس از کلیک OK روی اولین alert، alert دوم ظاهر می‌شود، و الی آخر. کاربر نمی‌تواند همه خطاها را یکجا ببیند.
- **راه‌حل**: تابع به‌جای `alert` و `return false`، یک آرایه از خطاها برمی‌گرداند: `{ valid: boolean; errors: { fieldKey: string; message: string }[] }`. فرم می‌تواند همه خطاها را زیر فیلدهای مربوطه نمایش دهد.
- **اولویت**: P2 (مرتبط با D5-C1 و D5-H4).

### 🟡 D5-M10. PWA update notification وجود ندارد
- **شاهد**: `index.tsx:10-15` — `registerSW({ immediate: true, onOfflineReady() { console.log(...) } })` بدون `onNeedRefresh`. `vite.config.ts:18` — `registerType: 'autoUpdate'`.
- **مشکل**: وقتی نسخه جدید SW آماده می‌شود، `autoUpdate` آن را فعال می‌کند اما کاربر بدون اطلاع از نسخه قدیمی استفاده می‌کند تا یک reload کامل انجام دهد. در کارخانه، کاربر ممکن است هفته‌ها از نسخه قدیمی استفاده کند.
- **راه‌حل**: `onNeedRefresh` در `registerSW` با toast «نسخه جدید آماده است — بارگذاری مجدد؟» و دکمه «به‌روزرسانی» که `updateSW(true)` را صدا بزند.
- **اولویت**: P2.

### 🟡 D5-M11. `PwaInstallButton` در همه صفحات header — بدون dismiss
- **شاهد**: `Layout.tsx:924` — `<PwaInstallButton />` در header همه صفحات. `Login.tsx:182` — در top-left. `usePwaInstall.ts` — `canInstall` فقط روی non-iOS و non-standalone true می‌شود.
- **مشکل**: روی iOS Safari هرگز نمایش داده نمی‌شود (چون `beforeinstallprompt` پشتیبانی نمی‌شود) — اما روی Android و desktop در هر صفحه دیده می‌شود. کاربری که نمی‌خواهد install کند، نمی‌تواند آن را مخفی کند.
- **راه‌حل**: (الف) `localStorage.pwa_install_dismissed` flag با دکمه `X` روی banner؛ (ب) برای iOS، راهنمای «Add to Home Screen» نمایش داده شود (با `window.matchMedia('(display-mode: standalone)')` و `navigator.userAgent` برای iOS detection).
- **اولویت**: P2.

### 🟡 D5-M12. number formatting ناهماهنگ — لاتین و فارسی مخلوط
- **شاهد**: `SmartTable.tsx:918` — `مجموع: {totalRecords} رکورد` (لاتین). `Dashboard.tsx:412,479,502` — `toPersianDigits` (فارسی). `Dashboard.tsx:734` — `toPersianDigits(draftQuickLinkIds.length)` (فارسی). `Inbox.tsx` — counts بدون `toPersianDigits`.
- **مشکل**: در یک صفحه هم لاتین هم فارسی. برای کاربر فنی آشنا به فارسی، ناهماهنگ.
- **راه‌حل**: یک `<PersianNumber>` component یا `formatNumber(n)` سراسری که همیشه فارسی نمایش دهد. در SmartTable footer، Inbox badge counts، Reports.tsx.
- **اولویت**: P2.

### 🟡 D5-M13. Reports.tsx با recharts و Excel export سفارشی — خارج از الگوی SmartTable/DataPage
- **شاهد**: `pages/reports/Reports.tsx` (837 خط) — جدول سفارشی با recharts، `import * as XLSX from 'xlsx'` (line 11)، pagination خودساخته. `Reports.tsx:139-155` — useEffect با dependency ناقص (`loadData` و `sourceDefinitions` در closure). `Reports.tsx:11` — eager import `xlsx`.
- **مشکل**: (الف) UX ناهماهنگ با سایر صفحات (SmartTable یکدست نیست)؛ (ب) `xlsx` در باندل اولین صفحه‌ای که Reports.tsx استفاده می‌کند لود می‌شود (حتی اگر کاربر هرگز export نزند)؛ (ج) `useEffect` با deps ناقص ممکن است stale closure ایجاد کند.
- **راه‌حل**: (الف) Reports.tsx به `DataPage` + `SmartTable` مهاجرت کند (با chart view به‌عنوان extra tab)؛ (ب) `const XLSX = await import('xlsx')` داخل handler export؛ (ج) `loadData` با `useCallback` و deps کامل.
- **اولویت**: P2.

### 🟡 D5-M14. Reports.tsx هنگام تغییر source، `currentPage` را reset نمی‌کند
- **شاهد**: `pages/reports/Reports.tsx:139-155` — `setSortConfig(null)` دارد اما `setCurrentPage(1)` ندارد.
- **مشکل**: کاربر در صفحه ۵ از «دستور کارها» است، source را به «گزارشات شیفت» تغییر می‌دهد، اما همچنان در صفحه ۵ است (که ممکن است خالی باشد).
- **راه‌حل**: `setCurrentPage(1)` به effect اضافه شود.
- **اولویت**: P2.

### 🟡 D5-M15. نبود live region برای screen reader — تغییرات وضعیت اعلام نمی‌شود
- **شاهد**: جستجوی Grep برای `aria-live|role="alert"` → صفر. `role="status"` فقط در `Login.tsx:237` (connection indicator). وقتی toast نمایش داده شود (پس از اصلاح D5-C1)، یا وقتی unread count تغییر کند، یا وقتی auto-logout countdown شروع شود، screen reader چیزی نمی‌گوید.
- **راه‌حل**: (الف) یک `<LiveRegion>` سراسری با `aria-live="polite"` برای اعلان تغییرات (toast، unread count، loading state)؛ (ب) برای خطاهای بحرانی `role="alert"` (assertive).
- **اولویت**: P2.

### 🟡 D5-M16. `localStorage.setItem('lastActivityTime', ...)` در هر mousemove — I/O سنگین
- **شاهد**: `contexts/AppContext.tsx:603-613` — `resetInactivityTimer` در هر فراخوانی `localStorage.setItem('lastActivityTime', Date.now().toString())` می‌زند. `AppContext.tsx:621-625` — `mousemove`, `keydown`, `scroll`, `touchstart` همه به آن وصل‌اند. `mousemove` ده‌ها بار در ثانیه fire می‌شود.
- **مشکل**: در تبلت قدیمی کارخانه، I/O localStorage روی هر mousemove می‌تواند jank ایجاد کند. همچنین باتری مصرف می‌کند.
- **راه‌حل**: throttle با ۳۰ ثانیه (فقط اگر آخرین write > ۳۰s پیش بود، دوباره بنویس). `lastActivityTime` را در `sessionStorage` یا یک ref نگه‌داری کنید (با نوشتن در localStorage فقط هنگام `visibilitychange` به hidden).
- **اولویت**: P2.

### 🟡 D5-M17. ناسازگاری `ReportSaveButton` — `hover:bg-red-800` hardcoded
- **شاهد**: `components/ReportSaveButton.tsx:30` — `bg-primary text-white ... hover:bg-red-800`. در حالی که `bg-primary` با تم تغییر می‌کند، `hover:bg-red-800` ثابت است. اما `index.css:85-88` یک override دارد: `.bg-primary.hover\:bg-red-800:hover { background-color: rgb(var(--color-primary-hover-rgb)) !important; }`.
- **مشکل**: این یک hack است که با selector specificity کار می‌کند. اگر کلاس `hover:bg-red-800` حذف شود، hover از کار می‌افتد. همچنین `ReportSaveButton` فقط variant «ذخیره» دارد — نه «ثبت نهایی»، «ارسال»، «تأیید».
- **راه‌حل**: (الف) `hover:bg-red-800` به `hover:bg-primary-hover` تغییر کند (با افزودن `primary.hover` به Tailwind config که قبلاً هست)؛ (ب) variant‌های `submit | save | confirm | danger` اضافه شود.
- **اولویت**: P2.

### 🟡 D5-M18. نبود skip-to-content link — کاربر کیبوردی باید کل منو را Tab بزند
- **شاهد**: `Layout.tsx` — هیچ `skip-link` ندارد. منو سمت راست ۲۰+ آیتم دارد.
- **مشکل**: کاربر کیبوردی برای رسیدن به محتوای اصلی باید ۲۰+ بار Tab بزند. WCAG 2.4.1 (Bypass Blocks).
- **راه‌حل**: یک `<a href="#main-content" className="sr-only focus:not-sr-only ...">` در ابتدای `Layout` + `id="main-content"` روی `<main>`.
- **اولویت**: P2.

---

## ۶) مسائل یافته‌شده — پایین (P3)

### 🟢 D5-L1. `utils/feedback.ts` فقط ۷ خط — فقط `showSaveSuccess` با alert
- **شاهد**: `utils/feedback.ts:1-8` — فقط `SAVE_SUCCESS_MESSAGE` و `showSaveSuccess` (با alert).
- **راه‌حل**: گسترش به: `showSuccess(msg)`, `showError(msg)`, `showWarning(msg)`, `showInfo(msg)`, `confirmAsync({ title, message, ... })`. همه با toast system (D5-C1).
- **اولویت**: P3.

### 🟢 D5-L2. `formatDbError` برای خطاهای شبکه پیام طولانی و فنی دارد
- **شاهد**: `utils/formatDbError.ts:25` — «اتصال به پایگاه داده برقرار نیست. PostgreSQL و API محلی را اجرا کنید: npm run dev:stack (یا در دو ترمینال: npm run dev:local و npm run dev).» — این پیام برای توسعه‌دهنده است، نه کاربر فنی کارخانه.
- **راه‌حل**: دو پیام مجزا: (الف) پیام کاربر: «اتصال به سرور برقرار نیست. لطفاً شبکه را بررسی کنید یا با پشتیبانی تماس بگیرید.»؛ (ب) پیام فنی در `console.error` یا `<details>` برای دیباگ.
- **اولویت**: P3.

### 🟢 D5-L3. tooltip سایدبار collapse‌شده فقط با `:hover` — نه با focus کیبورد
- **شاهد**: `Layout.tsx:802-807` — `opacity-0 group-hover:opacity-100`. فقط hover. اگر کاربر با Tab روی دکمه focus کند، tooltip نمایش داده نمی‌شود.
- **راه‌حل**: `group-hover:opacity-100 group-focus-within:opacity-100`.
- **اولویت**: P3.

### 🟢 D5-L4. `Layout.tsx` handleBack با `window.dispatchEvent` — coupling ضمنی
- **شاهد**: `Layout.tsx:449,454,459,463,467` — پنج `CustomEvent` مختلف برای صفحات مختلف (`report-design-back-to-list`, `report-form-design-back-to-list`, `report-template-design-back-to-list`, `inspection-module-back`, `REPORT_MODULE_BACK_EVENT`).
- **مشکل**: سخت برای تست، سخت برای دیباگ، نقض single responsibility.
- **راه‌حل**: یک context `BackHandlerContext` با `registerBackHandler(key, fn)` و `triggerBack(key)`.
- **اولویت**: P3.

### 🟢 D5-L5. `Layout.tsx` با props و context هم‌زمان — دو منبع حقیقت
- **شاهد**: `Layout.tsx:37` — `Layout` هم `user`, `darkMode`, `toggleDarkMode` را از props می‌گیرد و هم `useApp()` را صدا می‌زند (line 58).
- **راه‌حل**: همه از context خوانده شود (props حذف شوند).
- **اولویت**: P3.

### 🟢 D5-L6. `tailwind.config.js` بدون `tailwindcss-rtl` plugin
- **شاهد**: `tailwind.config.js:32` — `plugins: []`. اکثر کلاس‌ها فیزیکی (`pr-`, `pl-`, `mr-`, `ml-`, `left-0`, `right-0`).
- **مشکل**: برای اپ Persian-only RTL-native قابل قبول است. اما در `SmartTable.tsx:788` از `document.documentElement.dir === 'rtl'` برای inline style استفاده شده —fragile.
- **راه‌حل**: مهاجرت تدریجی به logical properties (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`) یا فعال‌سازی `tailwindcss-rtl`.
- **اولویت**: P3.

### 🟢 D5-L7. Suspense fallback برای ChatAssistant `null` است
- **شاهد**: `App.tsx:134` — `<Suspense fallback={null}>`.
- **راه‌حل**: یک spinner کوچک یا skeleton.
- **اولویت**: P3.

### 🟢 D5-L8. `public/manifest.json` اضافی — VitePWA خودش manifest.webmanifest تولید می‌کند
- **شاهد**: `public/manifest.json` وجود دارد اما `index.html:29` به `/manifest.webmanifest` لینک می‌دهد.
- **راه‌حل**: حذف `public/manifest.json`.
- **اولویت**: P3.

### 🟢 D5-L9. `document.documentElement.dir === 'rtl'` در هر رندر خوانده می‌شود
- **شاهد**: `SmartTable.tsx:788`, `ClockTimePicker.tsx:30`.
- **راه‌حل**: یک‌بار در module scope کش شود: `const IS_RTL = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';`
- **اولویت**: P3.

### 🟢 D5-L10. `Login.tsx` setTimeout بدون cleanup
- **شاهد**: `pages/auth/Login.tsx:161` — `setTimeout(() => { ... }, 1500)` بدون `clearTimeout` در `useEffect` cleanup.
- **مشکل**: اگر کاربر در ۱.۵s navigate کند، setState روی unmounted رخ می‌دهد (React warning).
- **راه‌حل**: `const t = setTimeout(...); return () => clearTimeout(t);` در `useEffect`.
- **اولویت**: P3.

---

## ۷) Quick Wins UX (کم‌تلاش، تأثیر بالا)

| # | مورد | فایل/خط | تلاش | تأثیر |
|---|------|---------|------|-------|
| QW1 | افزودن `aria-label` فارسی به ۱۵+ دکمه آیکن‌محور در Layout و SmartTable | Layout.tsx:689,706,884,894,910,914; SmartTable.tsx:574-609,923-968 | ۲ ساعت | بالا (a11y) |
| QW2 | جایگزینی ۶ `window.confirm()` با `ConfirmModal` موجود | Notes.tsx:135; DataEntryToolSettings.tsx:217; ReportTemplateDesign.tsx:890; WorkOrders.tsx:500; ProcessEntityFormPage.tsx:202; useAdminLogic.ts:820 | ۳ ساعت | بالا (UX یکدست) |
| QW3 | افزایش touch target دکمه‌های pagination و toolbar به `min-h-[44px] min-w-[44px]` | SmartTable.tsx:574-609,923-968; Inbox.tsx:722 | ۲ ساعت | بالا (لمسی) |
| QW4 | افزودن retry button به error state‌ها | DataPage.tsx:245-253; Inbox.tsx:592-596 | ۱ ساعت | متوسط |
| QW5 | `setCurrentPage(1)` در Reports.tsx هنگام تغییر source | Reports.tsx:139-155 | ۱۰ دقیقه | متوسط |
| QW6 | `text-gray-400` → `text-gray-500` در SmartTable empty state و loading | SmartTable.tsx:833,894 | ۱۵ دقیقه | متوسط (کنتراست) |
| QW7 | `prefers-color-scheme` در AppContext برای اولین visit | AppContext.tsx:139 | ۲۰ دقیقه | متوسط |
| QW8 | `group-hover:opacity-100` → `group-hover:opacity-100 group-focus-within:opacity-100` روی tooltip سایدبار | Layout.tsx:803 | ۵ دقیقه | پایین (a11y) |
| QW9 | حذف `public/manifest.json` اضافی | public/manifest.json | ۱ دقیقه | پایین |
| QW10 | `clearTimeout` در Login.tsx useEffect | Login.tsx:161 | ۵ دقیقه | پایین |
| QW11 | `document.documentElement.dir` cache در module scope | SmartTable.tsx:788; ClockTimePicker.tsx:30 | ۱۵ دقیقه | پایین (کارایی) |
| QW12 | `hover:bg-red-800` → `hover:bg-primary-hover` در ReportSaveButton + حذف hack در index.css | ReportSaveButton.tsx:30; index.css:85-88 | ۱۵ دقیقه | پایین (تمیز) |
| QW13 | `onNeedRefresh` در registerSW با toast | index.tsx:10-15 | ۱ ساعت | متوسط (PWA) |
| QW14 | `<OfflineBanner>` با `navigator.onLine` و `online`/`offline` events در Layout | Layout.tsx (new) | ۲ ساعت | بالا (صنعتی) |
| QW15 | اسکیپ‌لینک `Skip to content` در ابتدای Layout | Layout.tsx | ۱۵ دقیقه | متوسط (a11y) |

---

## ۸) بهبودهای متوسط (P1/P2 — ۱-۳ روز کاری هر مورد)

| # | مورد | فایل | اولویت |
|---|------|------|--------|
| M-A | پیاده‌سازی Toast system سراسری (`react-hot-toast` یا custom) + جایگزینی ۲۳۸ `alert()` | utils/feedback.ts + 54 فایل | P1 |
| M-B | Auto-logout countdown modal با «ادامه نشست» + draft save | AppContext.tsx; App.tsx | P1 |
| M-C | Focus trap hook + اعمال روی ۱۲+ مودال | new hooks/useFocusTrap.ts | P1 |
| M-D | Skeleton loader در SmartTable، Inbox، Dashboard، Reports | SmartTable.tsx; Inbox.tsx; Dashboard.tsx; Reports.tsx | P1 |
| M-E | Field-level validation با `aria-invalid` و `aria-describedby` در WorkOrders و DynamicFormRenderer | WorkOrders.tsx; DynamicFormRenderer.tsx; validateDynamicForm.ts | P1 |
| M-F | Autosave draft برای فرم‌های طولانی (WorkOrders، Reports) با sessionStorage | new hooks/useFormDraft.ts | P1 |
| M-G | Single-click روی row SmartTable → باز کردن detail (نه double-click) + checkbox جداگانه برای انتخاب | SmartTable.tsx | P1 |
| M-H | Virtualization در SmartTable با `@tanstack/react-virtual` | SmartTable.tsx; useServerTable.ts | P1 |
| M-I | Global search (Command Palette) با Ctrl+K | new components/CommandPalette.tsx; Layout.tsx | P1 |
| M-J | Breadcrumb در Layout زیر header | Layout.tsx | P1 |
| M-K | Keyboard shortcuts سراسری (Ctrl+S, Esc, Ctrl+N) | new hooks/useGlobalShortcuts.ts | P1 |
| M-L | `<NotFoundPage>` با دکمه بازگشت | App.tsx:215; new pages/NotFound.tsx | P2 |
| M-M | BarcodeInput component + integration در WorkOrders equipment field و Inventory | new components/BarcodeInput.tsx | P2 |
| M-N | Font size slider در Settings با `--app-font-scale` | Settings.tsx; index.css | P2 |
| M-O | High-contrast theme | config/colorThemes.ts | P2 |
| M-P | Onboarding walkthrough با `driver.js` برای اولین login | new hooks/useOnboarding.ts | P2 |
| M-Q | `workbox-background-sync` برای صف mutation‌های آفلاین + `NetworkFirst` برای GET read-only | vite.config.ts | P2 |
| M-R | Multi-tab auto-logout هماهنگ با BroadcastChannel | AppContext.tsx | P2 |

---

## ۹) بهبودهای بزرگ (P2/P3 — ۳+ روز کاری)

| # | مورد | توضیح | اولویت |
|---|------|-------|--------|
| L-A | مهاجرت Reports.tsx به الگوی DataPage + SmartTable | هماهنگ‌سازی UX گزارشات با سایر صفحات | P2 |
| L-B | تقسیم AppContext به AuthContext، ThemeContext، SessionContext | کاهش re-render سراسری (نکته‌ی Task 6) | P3 |
| L-C | مهاجرت تدریجی به logical properties Tailwind (`ps-`, `pe-`, `start-`, `end-`) | پشتیبانی LTR در آینده | P3 |
| L-D | SWR یا React Query برای کش داده‌های Dashboard و صفحات پرترافیک | کاهش بار API، UX سریع‌تر | P3 |
| L-E | ChatAssistant: انتقال کلید Gemini به بک‌اند + اصلاح مدل + offline fallback (FAQ استاتیک) | کار در محیط کارخانه | P1 |
| L-F | صفحه‌بندی واقعی سرور-side در useServerTable با `range(from, to)` + `count: 'exact'` | کارایی برای جداول بزرگ | P2 |
| L-G | LiveRegion سراسری با `aria-live="polite"` برای اعلان تغییرات به screen reader | a11y کامل | P2 |

---

## ۱۰) جمع‌بندی نهایی — تمرکز بر محیط صنعتی

رای‌نو در زمینه‌ی **شمسی‌سازی، RTL، تم‌بندی، و انیمیشن** بالغ است. اما از منظر **UX صنعتی** — جایی که کاربر فنی در محیط پر سروصدا، با نور کم، روی دستگاه لمسی، تحت فشار زمان، و با شبکه‌ی ناپایدار کار می‌کند — شکاف‌های جدی دارد:

### ۳ مسئله‌ی بحرانی برای محیط کارخانه (باید پیش از go-live رفع شوند):

1. **۲۳۸ `alert()` بلاک‌کننده** (D5-C1) — در محیط پر سروصدا، کاربر ممکن است alert را نشنودد یا نادیده بگیرد. در `validateDynamicForm`، ۵ فیلد نامعتبر = ۵ alert پشت سرهم. **راه‌حل**: Toast system + inline validation.

2. **Auto-logout بدون هشدار** (D5-C2) — کاربر فنی در حال پر کردن فرم دستور کار طولانی است؛ بعد از ۵ دقیقه بی‌حرکتی، نشست بسته می‌شود و **همه داده از بین می‌رود**. در شیفت شب با یک نفر مسئول، این فاجعه است. **راه‌حل**: countdown modal ۶۰ ثانیه قبل + draft save.

3. **PWA بدون offline واقعی** (D5-C3) — کارخانه ممکن است قطعی شبکه داشته باشد. کاربر هیچ indicatorی نمی‌بیند، هر کلیک fail می‌شود با پیام مبهم. **راه‌حل**: OfflineBanner + NetworkFirst برای GET + Background Sync برای mutation.

### ۳ مسئله‌ی مهم برای کاربر فنی:

4. **SmartTable با double-click و بدون virtualization** (D5-C5) — روی تبلت، double-click کار نمی‌کند. با ۲۰۰ ردیف، صفحه کند می‌شود. **راه‌حل**: single-click → detail + `@tanstack/react-virtual`.

5. **نبود barcode scanner** (D5-M1) — کاربر کد تجهیز ۱۲ کاراکتری را دستی تایپ می‌کند. **راه‌حل**: BarcodeInput component با USB scanner listener + QR camera.

6. **نبود font size قابل تنظیم** (D5-M2) — کاربر مسن با چشم ضعیف نمی‌تواند متن را بزرگ کند. **راه‌حل**: `--app-font-scale` variable + slider در Settings.

### توصیه نهایی:

پیش از go-live، **۶ مورد P0** (D5-C1 تا D5-C6 + QW14 OfflineBanner) باید رفع شوند. این ۷ مورد مجموعاً ۵-۷ روز کاری نیاز دارند و تأثیر مستقیم بر تجربه‌ی کاربر فنی در محیط کارخانه دارند. ۱۴ مورد P1 در اولین sprint پس از go-live، و ۱۸ مورد P2/P3 در فاز بعدی.

**هیچ کدی تغییر نکرد — این گزارش فقط تحلیل و تحقیق است.**


---
Task ID: D1
Agent: dynamic-form-report-engine-reviewer
Task: بررسی بسیار عمیق موتور داینامیک فرم/گزارش رای‌نو (قلب نرم‌افزار No-Code) — معماری، چالش‌های ادمین، امنیت، کارایی، UX، نگهداری، یکپارچگی DB

Work Log:
- مطالعه عمیق ۲۸ فایل کلیدی موتور داینامیک (services, components, pages, utils, config, migrations)
- بررسی معماری لایه‌بندی: Definition → Template → Runtime → Renderer
- تحلیل دو مدل ذخیره‌سازی متفاوت: report_records.payload (jsonb) در برابر entity tables واقعی
- بررسی expression engine امن‌سازی‌شده (post CRIT-6) و توابع آن
- تحلیل زنجیره RPCهای خطرناک: exec_read_only_query, get_report_matrix_cell_value, list_public_tables
- بررسی N+1 در LookupField و fetchSelectOptionsFromTable
- تحلیل schema evolution و versioning
- بررسی designer UX (undo/redo, drag-drop, live preview, design-time validation)
- مطالعه مقایسه‌ای reportDefinitions.ts ↔ processFormDefinitions.ts (دو مسیر موازی)
- بررسی print/PDF pipeline (html2pdf.js + html2canvas rasterization)
- استخراج نقاط ضعف No-Code که ادمین در آینده با آن‌ها مواجه می‌شود

Stage Summary:
- موتور داینامیک پایه معماری قوی دارد (لایه‌بندی تمیز، expression engine امن، validation قابل توسعه، دو مدل ذخیره‌سازی)
- اما **چالش‌های ذاتی No-Code به‌شدت ناقص** پیاده شده‌اند: schema evolution بدون snapshot، versioning بدون link به رکوردها، computed fields غایب، file upload غایب، repeatable sections فقط string، per-field permissions غایب
- **۳ مشکل امنیتی بحرانی** کشف شد: نشت password_hash از app_users از طریق select options، RPC باز get_report_matrix_cell_value برای همه کاربران با regex bypass، custom_sql در matrix cells بدون UI ولی با runtime path باز
- **۵ مشکل کارایی** بحرانی: fetchAllPages بدون cache، SUM سمت کلاینت با limit 10000، N+1 در LookupField، گزارش بدون pagination، payload jsonb بدون GIN index
- **۲۸ توصیه** در ۳ سطح اولویت (P0/P1/P2) ارائه شد — ۸ مورد P0 باید پیش از شروع توسعه ادمین-fix رفع شوند
- این گزارش برای تصمیم‌گیری «آیا موتور آمادهٔ فاز ادمین است یا بازنویسی جزئی لازم است» حیاتی است

---

## ۱) خلاصه اجرایی

موتور فرم/گزارش داینامیک رای‌نو **پایه معماری محکم** دارد: لایه‌بندی تمیز (Definition → Template → Runtime → Renderer)، expression engine امن‌سازی‌شده با tokenizer/recursive-descent parser (پس از CRIT-6 دیروز)، validation قابل توسعه با قواعد cross-field، caching چندلایه (API + module + localStorage)، و دو مدل ذخیره‌سازی منعطف (jsonb برای گزارش‌های پویا، entity tables واقعی برای فرآیندها).

اما **برای تحویل وعدهٔ «ادمین بدون کدنویسی فرم بسازد» ناکامل است**. مهم‌ترین شکاف‌ها:

1. **عدم Schema Snapshotting**: وقتی ادمین فیلدی را حذف/تغییر می‌دهد، رکوردهای قدیمی با schema جدید رندر می‌شوند → داده‌های قدیمی «مخفی» یا شکسته می‌شوند.
2. **دو مدل ذخیره‌سازی ناهماهنگ**: گزارش‌ها در jsonb ذخیره می‌شوند (انعطاف‌پذیر، بدون query/index) ولی فرآیندها در ستون‌های واقعی (نیازمند DDL دستی per field change). ادمین نمی‌تواند بدون DBA فرآیند را تغییر دهد.
3. **Computed Fields غایب**: هیچ مکانیزمی برای فیلد محاسباتی (A+B=C، total from matrix، date-derived weekday به‌صورت عمومی) در form_schema وجود ندارد — فقط در template calculatedFields.
4. **File Upload غایب**: هیچ نوع فیلد file/image در FieldType وجود ندارد.
5. **Per-field Permissions غایب**: readOnly استاتیک است، نقش‌محور نیست.
6. **RPC باز get_report_matrix_cell_value**: هر کاربر لاگین‌شده می‌تواند SELECT دلخواه اجرا کند (با محدودیت‌های RLS و grants).
7. **نشت password_hash**: `app_users` در SELECT_OPTIONS_TABLES است و `fetchSelectOptionsFromTable` از `select('*')` استفاده می‌کند.
8. **Print/PDF rasterize**: خروجی html2pdf.js تصویری است، نه vector؛ انتخاب متن ممکن نیست، حجم فایل بالا.

**توصیه نهایی**: پیش از فاز «ادمین-fix»، **۸ مورد P0** باید رفع شوند (بخش ۸). بدون این رفع‌ها، ادمین در ۳ ماه اول با داده‌های گم‌شده، گزارش‌های شکسته، و نشت‌های امنیتی مواجه می‌شود. **۵ مورد P1** در ۲ ماه اول و **۱۵ مورد P2** در فاز بعدی.

---

## ۲) معماری فعلی (نقاط قوت و ضعف)

### ۲-۱) لایه‌بندی کلی

```
┌─────────────────────────────────────────────────────────────────┐
│ L1: Definition Layer                                            │
│   report_definitions.form_schema (jsonb)  → گزارش‌های پویا       │
│   process_modules.form_schema (jsonb)     → فرآیندها/Entity     │
│   ReportFieldSchema (TS type)              → قرارداد مشترک     │
├─────────────────────────────────────────────────────────────────┤
│ L2: Template Layer                                              │
│   report_templates.body (jsonb)            → قالب چاپ           │
│   ReportElement[] + bands + datasets       → چیدمان چاپ         │
│   evaluateTemplateExpression (safe parser) → calculated fields  │
├─────────────────────────────────────────────────────────────────┤
│ L3: Runtime Layer                                               │
│   DynamicReportRuntime                      → گزارش‌های پویا     │
│   ProcessEntityFormPage                     → فرآیندها           │
│   entityFormRuntime (formValuesToDbRow)     → نگاشت به ستون     │
│   dynamicReports (payload jsonb)            → ذخیره در report_records│
├─────────────────────────────────────────────────────────────────┤
│ L4: Renderer Layer                                              │
│   DynamicFormRenderer (1226 خط)             → رندر فرم          │
│   ReportTemplatePreview                     → رندر قالب چاپ     │
│   TemplateTable / TemplateChart             → اجزای چاپ          │
└─────────────────────────────────────────────────────────────────┘
```

### ۲-۲) نقاط قوت معماری

| قوت | شاهد |
|------|------|
| **لایه‌بندی clean** | `services/reportDefinitions.ts` (تعریف) ↔ `services/dynamicReports.ts` (runtime) ↔ `components/DynamicFormRenderer.tsx` (renderer) — سه لایه جدا |
| **Type system مشترک** | `ReportFieldSchema` در `services/reportDefinitions.ts:97-131` هم در report و هم در process فرم استفاده می‌شود → یکدستی |
| **Expression engine امن** | `services/reportTemplates.ts:291-514` — tokenizer + recursive-descent parser، SAFE_OPS whitelist، بدون `eval`/`new Function` (post CRIT-6) |
| **Caching چندلایه** | API query-cache (30s) → module cache (60-90s) → localStorage fallback (offline) |
| **Validation قابل توسعه** | `utils/validateDynamicForm.ts` — required/regex/min/max/mustBeLessOrEqualField/totalMustEqualField/dependsOn/minItems/maxItems |
| **Designer با undo/redo** | `pages/reports/ReportFormDesign.tsx:421-472` و `ReportTemplateDesign.tsx:270-271,720-738` — ۵۰ past + ۴۰ future snapshot |
| **Template versioning** | `report_templates.version` + `is_active` + `deactivateOtherTemplatesInDb` — نسخه‌های متعدد با فعال‌سازی واحد |
| **Audit trail** | `insertAudit` در `reportDefinitions.ts:350-365` + `appendAuditLog` در `reportTemplates.ts:180-192` |
| **Safe ident quoting** | `scripts/lib/sql-ident.mjs` (assertSafeIdent + quoteId) برای جلوگیری از SQL injection در API |
| **Per-user scoping در API** | `local-api-server.mjs:191-220` perUserScopeSql برای personal_notes/messages/cartable_item_reads |
| **Live preview در designer** | `components/formDesign/FormDesignWorkspace.tsx:182-198` — پیش‌نمایش زنده با DynamicFormRenderer |

### ۲-۳) نقاط ضعف معماری

| ضعف | شاهد | تأثیر |
|------|------|-------|
| **دو مدل ذخیره‌سازی ناهماهنگ** | `dynamicReports.ts:42-48` (payload jsonb) ↔ `entityFormRuntime.ts:16-41` (field→column) | ادمین باید بداند کدام مسیر کدام رفتار دارد؛ افزودن فیلد در process نیاز DDL دارد ولی در report نه |
| **DynamicFormRenderer یکپارچه ۱۲۲۶ خط** | `components/DynamicFormRenderer.tsx:430-1224` — یک کامپوننت giant با switch-case تودرتو | افزودن type جدید نیاز به ویرایش ۲ شاخهٔ موازی (groupFields و main) دارد → bug-prone |
| **تکرار منطق validation** | `utils/validateDynamicForm.ts` + تکرار داخل `DynamicReportRuntime.tsx:228-300` (validateForm دوباره نوشته شده) | drift بین design-time و runtime validation |
| **State management بدون reducer** | `setField` در `DynamicFormRenderer.tsx:431-436` با onChange بالا به parent | برای ۱۰۰+ فیلد re-render سراسری در هر keystroke |
| **تکرار توابع utility** | `parseTimeToMinutes`, `toNumber`, `resolveTotalMustEqualValue` در ۴ فایل تکرار شده (DynamicFormRenderer, validateDynamicForm, DynamicReportRuntime) | maintainer nightmare |
| **گسست بین schema و published_version** | `report_definitions.version` و `published_version` موجود ولی `report_records.payload_version` به آن‌ها link نمی‌شود | رکوردهای قدیمی با schema جدید رندر می‌شوند → شکست داده |
| **generateSqlForDefinition بی‌استفاده** | `services/reportDefinitions.ts:576-608` SQL تولید می‌کند ولی runtime از report_records.payload استفاده می‌کند | ادمین گیج می‌شود: «این SQL را کجا اجرا کنم؟» |
| **Lookup بدون cache مشترک** | `components/LookupField.tsx:43-64` هر instance کوئری جدا برای resolveLabel می‌زند | N+1 در فرم با ۱۰ lookup field |
| **report_templates RLS باز** | `supabase_migration_report_templates_db.sql:39` GRANT ALL به anon/authenticated + policy باز (implicit) | هر کاربر می‌تواند template هر کاربر را ویرایش کند |

### ۲-۴) Data Flow تحلیلی

**مسیر گزارش پویا (Dynamic Report)**:
```
admin → ReportFormDesign → upsertReportDefinitionDraft → report_definitions.form_schema (jsonb)
                                                                  ↓
user → ReportModulePage → getReportDefinitionBySlug → DynamicReportRuntime
                                                                  ↓
user fills form → validateDynamicForm → saveDynamicReportRecord → report_records.payload (jsonb)
                                                                  ↓
user → ReportTemplatePreview → getActiveReportTemplateByModule → buildTemplateRuntimeContext
       → fetchTemplateSourceData (select * limit 500) → executeTemplateDatasets → render
```

**مسیر فرآیند (Process Form)**:
```
admin → ProcessFormDesign → saveProcessFormDraft → process_modules.form_schema (jsonb)
                                                              ↓
user → ProcessEntityFormPage → fetchEntityRecords (select * from entity_table)
       → dbRowToFormValues (field.key → column)
       → DynamicFormRenderer
                                                              ↓
user submits → validateDynamicForm → saveEntityFormRecord → formValuesToDbRow
       → api.from(entity_table).insert(row)  ←—if column missing, FAILS
```

**نکته بحرانی**: در مسیر فرآیند، اگر ادمین فیلد جدیدی اضافه کند، `formValuesToDbRow` یک key جدید تولید می‌کند که در entity_table ستون ندارد → INSERT با خطای PostgREST `column "x" does not exist` شکست می‌خورد. هیچ مکانیزم auto-migration وجود ندارد.

---

## ۳) چالش‌های ذاتی No-Code که ادمین در آینده با آن‌ها مواجه می‌شود (مهم‌ترین بخش)

### ۳-۱) Schema Evolution (🚨 بحرانی — P0)

**مشکل**: وقتی ادمین فیلدی را حذف، rename، یا type-change می‌کند، داده‌های قدیمی چه می‌شوند؟

**وضعیت فعلی**:
- `report_records` دارد `payload jsonb` و `payload_version int`، ولی `payload_version` هیچ‌وقت به `report_definitions.version` link نمی‌شود (`services/dynamicReports.ts:47`).
- هیچ snapshot از form_schema در زمان save رکورد گرفته نمی‌شود.
- `getAllReportDefinitions` همیشه current form_schema را برمی‌گرداند (`services/reportDefinitions.ts:380-405`).
- `DynamicReportRuntime` از current form_schema برای رندر استفاده می‌کند.

**سناریوهای شکست**:
1. **حذف فیلد**: ادمین فیلد `old_field` را حذف می‌کند. رکوردهای قدیمی همچنان `payload.old_field` را دارند ولی UI آن را نمایش نمی‌دهد → داده «مخفی» می‌ماند، کاربر فکر می‌کند پاک شده.
2. **rename فیلد**: ادمین `field_a` را به `field_b` تغییر می‌دهد. رکوردهای قدیمی `payload.field_a` دارند ولی UI به دنبال `field_b` می‌گردد → فیلد خالی نمایش داده می‌شود، داده قدیمی در DB می‌ماند.
3. **تغییر type**: ادمین فیلد text را به number تغییر می‌دهد. رکوردهای قدیمی مقدار متنی دارند → validation شکست می‌خورد یا `Number('abc') = NaN` → نمایش `NaN` یا خطای رندر.
4. **change required**: ادمین فیلد اختیاری را اجباری می‌کند. رکوردهای قدیمی بدون مقدار → در زمان edit رکورد قدیمی، validation شکست می‌خورد.
5. **change options در select**: ادمین گزینه `option_a` را حذف می‌کند. رکوردهای قدیمی با `value=option_a` → نمایش value خام به جای label.

**برای Process Forms (بسیار بدتر)**:
- هر تغییر نیاز به DDL روی entity_table دارد:
  - add column: `ALTER TABLE work_orders ADD COLUMN new_field text`
  - drop column: `ALTER TABLE work_orders DROP COLUMN old_field` (داده از دست می‌رود!)
  - rename: `ALTER TABLE work_orders RENAME COLUMN a TO b`
  - change type: `ALTER TABLE work_orders ALTER COLUMN x TYPE numeric USING x::numeric`
- هیچ auto-migration وجود ندارد.
- `generateSqlForDefinition` در `services/reportDefinitions.ts:576-608` SQL تولید می‌کند ولی برای جدول `report_<slug>` است (که runtime از آن استفاده نمی‌کند!) — گمراه‌کننده.

**توصیه**: پیاده‌سازی Schema Snapshotting:
- هنگام publish، یک snapshot از form_schema در `report_definition_versions` (جدول جدید) ذخیره شود.
- هنگام save رکورد، `definition_version` در report_records ذخیره شود.
- هنگام رندر، snapshot مربوط به `record.definition_version` بارگذاری شود.
- برای migration داده‌ها: ابزار admin با diff بین versions و تبدیل خودکار (یا تعاملی).

### ۳-۲) Validation (🟡 متوسط — P1)

**وضعیت فعلی** (`utils/validateDynamicForm.ts`):
- ✅ required (با درنظرگرفتن تفاوت انواع: basic/repeatable/multi_select/time_pair/matrix/attendance)
- ✅ number min/max
- ✅ regex + regexMessage
- ✅ date/time mustBeLessOrEqualField (cross-field)
- ✅ time_pair requireReasonWhenStop
- ✅ matrix totalMustEqualField
- ✅ repeatable_list minItems/maxItems

**غایب**:
- ❌ **dependent required** (X required if Y=Z) — فقط `dependsOn` برای show/hide داریم
- ❌ **multi-condition validation** (A+B ≤ 100)
- ❌ **async validation** (unique check, exists in DB)
- ❌ **date range** (date1 تا date2 ≤ ۳۰ روز)
- ❌ **custom validator با expression** (admin بنویسد `field_a + field_b ≤ 100`)
- ❌ **error message customization per rule** (الerweise پیام‌های فارسی ثابت)
- ❌ **validation در زمان طراحی** (designer فقط duplicate key و empty options را چک می‌کند، نه cross-field references)
- ❌ **bypass از devtools**: `validateDynamicForm` از `alert()` استفاده می‌کند (`utils/validateDynamicForm.ts:46-138`). کاربر با `window.alert = () => {}` در console می‌تواند validation را خاموش کند. سپس `saveDynamicReportRecord` بدون re-check ذخیره می‌کند.

**توصیه**: 
- انتقال validation به event-driven model با اکستنشن `validation.rules: ValidationRule[]` که هر کدام `{ when: expression, message: string }` دارند.
- استفاده از expression engine امن (مثل همان `safeEvalExpression`) برای ارزیابی شرط‌ها.
- اضافه کردن server-side validation در `saveDynamicReportRecord` و `saveEntityFormRecord`.

### ۳-۳) Conditional Logic (🟠 بالا — P1)

**وضعیت فعلی**:
- فقط `validation.dependsOn: { field, equals }` برای show/hide (`DynamicFormRenderer.tsx:209-213`).
- فقط equality (برابر با مقدار مشخص).
- فقط یک شرط per field.

**غایب**:
- ❌ operators دیگر: `>`, `<`, `in`, `contains`, `not_equals`
- ❌ multi-condition (AND/OR): «نمایش اگر field_a = 'X' AND field_b > 10»
- ❌ nested conditions: «نمایش اگر (A OR B) AND C»
- ❌ hide-if (معادل show-if NOT)
- ❌ conditional required (X required اگر Y=Z)
- ❌ conditional options (select options بر اساس فیلد دیگر)
- ❌ conditional validation rules

**سناریوی واقعی**: ادمین می‌خواهد فیلد «علت توقف» را فقط وقتی «مدت توقف > 0» نمایش دهد. الان فقط می‌تواند بگوید «وقتی stop_reason = 'Y'».

**توصیه**: 
- ارتقاء `dependsOn` به `visibilityRule: { expression: string }` که از `safeEvalExpression` استفاده می‌کند.
- اضافه کردن `requiredRule`, `optionsRule` با همان الگو.

### ۳-۴) Computed Fields (🚨 بحرانی — P0)

**وضعیت فعلی**:
- ❌ هیچ مکانیزم computed field در `ReportFieldSchema` وجود ندارد.
- فقط در template: `ReportTemplateCalculatedField` با `expression: string` (`services/reportTemplates.ts:61-64`).
- `weekday` در DynamicReportRenderer به‌صورت هاردکدد برای shift report محاسبه می‌شود (`DynamicReportRenderer.tsx:754-758`, `DynamicReportRuntime.tsx:124-134`).
- `matrix` op نمایشی دارد (sum/avg/min/max) ولی ذخیره نمی‌شود.

**سناریوی واقعی**: ادمین می‌خواهد فیلد «مجموع توقفات» = sum(downtime_matrix) را داشته باشد. الان نمی‌تواند.

**توصیه**:
- اضافه کردن `type: 'computed'` به FieldType.
- اضافه کردن `computedConfig: { expression: string, refreshOn: string[] }` به ReportFieldSchema.
- در DynamicFormRenderer، subscribe به تغییرات `refreshOn` و re-evaluate با `safeEvalExpression`.
- نمایش readOnly با badge «محاسباتی».

### ۳-۵) Repeatable Sections (🟠 بالا — P1)

**وضعیت فعلی**:
- `repeatable_list` فقط لیست رشته‌ای است (`DynamicFormRenderer.tsx:766-812`) — هر item یک text input.
- `matrix` ساختار grid دارد ولی fixed rows/columns.
- هیچ repeatable section با فیلدهای متعدد در هر row وجود ندارد.

**سناریوی واقعی**: ادمین می‌خواهد «لیست اقلام» داشته باشد که هر ردیف شامل: نام قطعه، تعداد، واحد، قیمت. الان باید ۴ فیلد repeatable_list جدا بسازد یا از matrix استفاده کند (که مناسب نیست).

**توصیه**:
- اضافه کردن `type: 'repeatable_section'` با `sectionFields: ReportFieldSchema[]`.
- در DynamicFormRenderer، رندر هر row با sub-DynamicFormRenderer.
- در DB: ذخیره به‌صورت jsonb array of objects.

### ۳-۶) File Upload in Forms (🟠 بالا — P1)

**وضعیت فعلی**:
- ❌ هیچ نوع `file` یا `image` در FieldType (`services/reportDefinitions.ts:5-20`).
- ❌ هیچ UI برای آن در DynamicFormRenderer.
- ✅ `documentsStorage.ts` و Supabase Storage bucket وجود دارد ولی به dynamic form متصل نیست.
- در entityFormPresets، `file_url` به‌صورت text field تعریف شده (`config/entityFormPresets.ts:172`) — کاربر باید URL را دستی وارد کند!

**توصیه**:
- اضافه کردن `type: 'file'` و `type: 'image'` به FieldType.
- اضافه کردن `fileConfig: { accept: string, multiple: boolean, maxSize: number, bucket: string }`.
- در DynamicFormRenderer، کامپوننت FileUploadField با progress bar و drag-drop.
- در DB: ذخیره path در ستون، فایل در storage bucket.

### ۳-۷) Cross-Form References / Lookup (🟡 متوسط — P1)

**وضعیت فعلی**:
- ✅ `lookup` field type با `LookupConfig` وجود دارد (`services/reportDefinitions.ts:23-38`).
- ✅ LookupField با جستجوی ilike و debounce 250ms (`components/LookupField.tsx`).
- ✅ lookup فقط `valueField` و `labelField` را select می‌کند (`LookupField.tsx:70`) — column-level security خوب.

**مشکلات**:
- ❌ **No caching**: هر instance LookupField روی mount یک query می‌زند تا label را از value resolve کند (`LookupField.tsx:43-64`). اگر ۱۰ lookup field به یک table باشد → ۱۰ query در mount.
- ❌ **No batching**: نمی‌توان چندین lookup را در یک query resolve کرد.
- ❌ **No prefetch**: هنگام open dropdown، query زده می‌شود — برای جداول بزرگ (personnel با ۵۰۰۰ رکورد) کند.
- ❌ **filters ثابت**: `LookupConfig.filters` فقط equality ثابت دارد، نه dynamic بر اساس فیلد دیگر در form.
- ❌ **No cascade**: نمی‌توان گفت «وقتی field_a انتخاب شد، field_b فقط گزینه‌های وابسته را نشان دهد».
- ❌ **select field با optionsTable**: `fetchSelectOptionsFromTable` از `select('*')` استفاده می‌کند (`utils/selectOptionsFromTable.ts:46`) → همه ستون‌ها از جمله password_hash از app_users بارگذاری می‌شود. **بحرانی امنیتی**.

**توصیه**:
- Cache مشترک `(table, value) → label` با TTL 5 دقیقه.
- prefetch هنگام focus.
- اضافه کردن `dynamicFilters: { field: string, operator: string, valueFromField: string }[]` به LookupConfig.
- اصلاح `fetchSelectOptionsFromTable` برای select فقط `labelCol, valueCol`.

### ۳-۸) Versioning (🚨 بحرانی — P0)

**وضعیت فعلی**:
- `report_definitions` دارد `version` و `published_version` (`supabase_migration_report_builder.sql:16-17`).
- `report_records` دارد `payload_version` ولی هیچ‌وقت به definition.version link نمی‌شود (`supabase_migration_report_builder.sql:30`).
- `report_templates` دارد `version` و `is_active` — فقط یک template فعال per module.
- `process_modules` دارد `form_version` و `published_form_version` (`supabase_migration_process_form_schema.sql:8-9`).

**مشکلات**:
- ❌ وقتی admin template جدید publish می‌کند، رکوردهای قدیمی با template جدید چاپ می‌شوند → layout شکسته.
- ❌ وقتی admin form schema جدید publish می‌کند، رکوردهای قدیمی با schema جدید رندر می‌شوند → فیلدهای غایب یا داده‌های مخفی.
- ❌ هیچ «view historical version» وجود ندارد.
- ❌ هیچ «compare versions» در designer وجود ندارد (به‌جز `compareTemplateVersions` در `services/reportTemplates.ts:804-821` که فقط shallow diff دارد).
- ❌ هیچ rollback به نسخه قبلی وجود ندارد (delete template version داریم، ولی rollback form definition نه).

**توصیه**:
- جدول `report_definition_versions` با `(definition_id, version, form_schema_snapshot, published_at, published_by)`.
- `report_records.definition_version` (FK به جدول بالا).
- هنگام رندر رکورد، استفاده از snapshot نسخه مربوطه.
- UI در designer: «مشاهدهٔ رکوردهای ذخیره‌شده با نسخه N»، «مهاجرت به نسخه جدید».

### ۳-۹) Permissions per Field (🟠 بالا — P2)

**وضعیت فعلی**:
- `readOnly` در ReportFieldSchema (`services/reportDefinitions.ts:130`) — استاتیک و global.
- هیچ `canEdit: string[]` یا `canView: string[]` per field وجود ندارد.
- `governance.requiredRoles` در ReportTemplate برای کل template است، نه per field (`services/reportTemplates.ts:90-95`).

**سناریوی واقعی**: ادمین می‌خواهد فیلد «هزینه برآوردی» فقط برای مدیر قابل ویرایش باشد، اپراتور فقط ببیند. الان نمی‌تواند.

**توصیه**:
- اضافه کردن `permissions: { canView: string[], canEdit: string[] }` به ReportFieldSchema.
- در DynamicFormRenderer، با توجه به role کاربر، `readOnly` پویا.
- در validation، فیلدهای بدون canView کاملاً از payload حذف شوند.

### ۳-۱۰) Print/PDF (🟡 متوسط — P1)

**وضعیت فعلی**:
- `ReportTemplatePreview` با `window.print()` چاپ می‌گیرد (`pages/reports/ReportTemplatePreview.tsx:649`).
- `utils/pdfExport.ts` از `html2pdf.js` با html2canvas استفاده می‌کند (rasterization).
- `pageBreakBefore` و `keepTogether` props در ReportElement وجود دارد ولی pagination engine واقعی نیست.
- bands (reportHeader, pageHeader, detail, pageFooter) تعریف شده ولی pagination در سمت کلاینت ناقص است.

**مشکلات**:
- ❌ خروجی raster است نه vector → حجم بالا، انتخاب متن ممکن نیست، کیفیت در zoom افت می‌کند.
- ❌ page break روی table rows خوب کار نمی‌کند (row می‌تواند بین دو صفحه شکسته شود).
- ❌ header/footer صفحه فقط در print:first و print:last درست رندر می‌شود.
- ❌ برای گزارش‌های چند صفحه‌ای با جدول بزرگ، html2canvas کند است و memory زیاد مصرف می‌کند.
- ❌ RTL layout در html2canvas گاهی مشکل دارد.
- ❌ font های فارسی باید در DOM بارگذاری شوند تا در raster نمایش داده شوند.

**توصیه**:
- مهاجرت به راهکار vector PDF:
  - گزینه A: Puppeteer/Playwright در backend (ولی نیاز node server دارد).
  - گزینه B: jsPDF + jspdf-autotable برای table-driven reports (ساختاردهی).
  - گزینه C: print stylesheet پیشرفته با `@page` و `position: running()` برای header/footer.
- حداقل: استفاده از `window.print()` با CSS print-only به‌جای html2canvas.

---

## ۴) مشکلات امنیتی موتور داینامیک

### ۴-۱) Expression Engine (✅ امن، با محدودیت‌ها)

**وضعیت** (`services/reportTemplates.ts:291-514`):
- ✅ Custom tokenizer + recursive-descent parser.
- ✅ SAFE_OPS whitelist: `+ - * / % **`, `> < >= <= == != === !==`, `&& || !`, parens.
- ✅ فقط literal های number/string/boolean/null/undefined و identifier (با dot-path).
- ✅ توابع محدود: `IF, SUM, AVG, MIN, MAX, ROUND, CONCAT, DATE_DIFF`.
- ✅ هیچ دسترسی به `window`, `document`, `fetch`, `globalThis`, `constructor`, `__proto__` وجود ندارد.
- ✅ خطا در صورت توکن غیرمجاز (`throw new Error('unexpected character')`).

**محدودیت‌ها/گپ‌ها**:
- 🟡 توابع کم است: `NOW()`, `TODAY()`, `COALESCE()`, `IFNULL()`, `STRING_AGG()`, `FORMAT_DATE()`, `DIFF_HOURS()` غایب.
- 🟡 `parseExpressionToken` در `services/reportTemplates.ts:275-289` برای توکن تکی، اگر nested_fn باشد، دوباره `evaluateTemplateExpression` صدا می‌زند → recursive ولی فقط برای pattern `name(args)`.
- 🟡 `getValue` (line 152-156) برای dot-path در context، ولی اگر context یک prototype داشته باشد (مثلاً `__proto__`), می‌تواند به property های prototype دسترسی یابد. ریسک کم ولی باید `Object.create(null)` باشد.
- 🟡 `parseExpressionToken` برای identifier، `context[trimmed]` را در fallback برمی‌گرداند — اگر context کلید `__proto__` داشته باشد، می‌تواند prototype را برگرداند. باید `Object.prototype.hasOwnProperty.call(context, trimmed)` چک شود.

**توصیه**:
- افزودن توابع مورد نیاز CMMS: `NOW()`, `TODAY()`, `COALESCE(a, b)`, `IFNULL(a, b)`, `FORMAT_DATE(date, format)`, `DIFF_HOURS(a, b)`, `ROUND_HALF_UP(n, digits)`, `PERSIAN_DATE_TO_GREGORIAN(d)`.
- hardening: استفاده از `Object.create(null)` برای context در `safeEvalExpression`.
- افزودن fuzz testing برای expression engine (input‌های تصادفی، property access chain، JSON.stringify، prototype pollution).

### ۴-۲) Lookup از جدول دیگر — SQL Injection (✅ امن)

**وضعیت** (`components/LookupField.tsx:66-91`):
- ✅ همه filters از طریق `req.eq(f.column, f.value)` — parameterized.
- ✅ `orExpr` با `ilike` از طریق Supabase client — parameterized.
- ✅ `valueField` و `labelField` در select list — ولی اگر ادمین نام ستون مخرب بگذارد (مثلاً `id; DROP TABLE x`), PostgREST خطا می‌دهد (column not found).
- ✅ `assertSafeIdent` در `scripts/lib/sql-ident.mjs` برای API layer.

**گپ‌ها**:
- 🟡 هیچ validation در designer برای `lookupConfig.table` وجود ندارد — ادمین می‌تواند نام جدول نامعتبر بگذارد، فقط در runtime خطا می‌دهد.
- 🟡 هیچ allowlist برای جداول قابل lookup وجود ندارد — ادمین می‌تواند به جدول حساس (مثلاً `app_users`) lookup بزند.

### ۴-۳) `selectOptionsFromTable` — نشت password_hash (🚨 بحرانی — P0)

**مشکل** (`utils/selectOptionsFromTable.ts:40-69`):

```typescript
const runQuery = async (withSort: boolean) => {
  let q = api.from(table).select('*');  // ← ALL COLUMNS!
  ...
};
```

و `SELECT_OPTIONS_TABLES` در `pages/reports/reportFormDesign.constants.ts:177-193`:

```typescript
export const SELECT_OPTIONS_TABLES = [
  ...
  { id: 'app_users', label: 'کاربران سیستم' },  // ← CRITICAL!
  ...
];
```

**سناریو**: ادمین فیلد select می‌سازد و منبع را `app_users` انتخاب می‌کند. در runtime، `fetchSelectOptionsFromTable('app_users')` از `api.from('app_users').select('*')` استفاده می‌کند → تمام ستون‌ها از جمله `password_hash`, `password`, `is_default_password`, `personnel_id`, `email`, ... به کلاینت منتقل می‌شود. سپس فقط `label` و `value` استخراج می‌شود، ولی همه داده‌ها در JavaScript heap هستند و قابل exfiltrate توسط XSS یا devtools.

**شاهد اضافی**: `FieldPropertiesEditor.tsx:340-356` — وقتی ادمین «بارگذاری از جدول» را انتخاب می‌کند، از `fetchMasterData(table)` استفاده می‌کند که آن هم از `fetchAllPages(table)` با `select('*')` استفاده می‌کند (`services/masterData.ts:46`) — همان مشکل.

**توصیه**:
- اصلاح `fetchSelectOptionsFromTable` برای select فقط `cfg.labelCol, cfg.valueCol`:
  ```typescript
  let q = api.from(table).select(`${labelCol},${valueCol}`);
  ```
- حذف `app_users` از `SELECT_OPTIONS_TABLES`.
- اضافه کردن allowlist در API برای ستون‌های قابل select.

### ۴-۴) `exec_read_only_query` RPC (🚨 بحرانی — P0)

**مشکل** (`supabase/migrations/supabase_migration_list_report_metadata.sql:94-114`):

```sql
create or replace function public.exec_read_only_query(query_text text)
returns setof json
language plpgsql
security definer  -- ← runs as OWNER (postgres)!
set search_path = public
as $$
declare
  q text;
  limited text;
begin
  q := trim(query_text);
  if q = '' or upper(left(q, 6)) <> 'SELECT' then
    raise exception 'فقط کوئری SELECT مجاز است.';
  end if;
  if q ~ ';\s*$' then
    q := regexp_replace(q, ';\s*$', '');
  end if;
  limited := q || ' LIMIT 500';
  return query execute 'SELECT row_to_json(t) FROM (' || limited || ') AS t';
end;
$$;

grant execute on function public.exec_read_only_query(text) to anon, authenticated;
```

**مشکلات**:
1. `SECURITY DEFINER` → اجرا به‌عنوان owner (postgres) → دسترسی به همه جداول.
2. `GRANT ... to anon, authenticated` → در سطح SQL همه می‌توانند صدا بزنند.
3. فقط `^\s*SELECT\s+` چک می‌شود — bypassهای شناخته‌شده:
   - `SELECT pg_read_file('/etc/passwd')` (اگر superuser باشد).
   - `SELECT * FROM pg_authid` (password hash کاربران PG).
   - `SELECT * FROM pg_shadow`.
   - `SELECT string_agg(username||':'||password_hash, ',') FROM app_users` — all credentials.
4. در API layer (`scripts/lib/allowed-tables.mjs:223-237`) در `ADMIN_ONLY_RPC` است — فقط admin می‌تواند صدا بزند. ✅ defense-in-depth.
5. ولی: اگر کسی از Supabase Cloud مستقیم استفاده کند (مثلاً با anon key از .env لو رفته)، محدودیت API اعمال نمی‌شود.

**توصیه**:
- `REVOKE EXECUTE ON exec_read_only_query FROM anon, authenticated` — فقط به newray_app یا service_role.
- `SECURITY DEFINER` → `SECURITY INVOKER`.
- اضافه کردن statement timeout: `SET statement_timeout = '5s'`.
- اضافه کردن allowlist برای جداول قابل query (مثلاً `IF query_text !~* '\b(pg_|information_schema)' THEN`).
- اضافه کردن `SET row_security = on` برای فعال بودن RLS.

### ۴-۵) `get_report_matrix_cell_value` RPC (🚨 بحرانی — P0)

**مشکل** (`supabase/migrations/supabase_migration_report_matrix_cell_query.sql`):

```sql
CREATE OR REPLACE FUNCTION public.get_report_matrix_cell_value(query_sql text)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER  -- ← better than DEFINER
SET search_path = public
AS $$
DECLARE result text;
BEGIN
  IF query_sql IS NULL OR trim(query_sql) = '' THEN RETURN ''; END IF;
  IF query_sql !~* '^\s*SELECT\s+' THEN
    RAISE EXCEPTION 'Only SELECT queries are allowed';
  END IF;
  IF query_sql ~* '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|GRANT|REVOKE|EXECUTE)\s' THEN
    RAISE EXCEPTION 'Only SELECT queries are allowed';
  END IF;
  EXECUTE query_sql INTO result;  -- ← dynamic SQL!
  RETURN COALESCE(result::text, '');
EXCEPTION
  WHEN OTHERS THEN RETURN '';
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_report_matrix_cell_value(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_report_matrix_cell_value(text) TO anon;
```

**مشکلات**:
1. در `ALLOWED_RPC` در `local-api-server.mjs:999-1017` ولی **NOT در `ADMIN_ONLY_RPC`** — هر کاربر لاگین‌شده می‌تواند صدا بزند.
2. `SECURITY INVOKER` بهتر است ولی با `db_hardening.sql:180` که `GRANT SELECT ON ALL PUBLIC TABLES TO anon, authenticated` می‌دهد، invoker می‌تواند همه جدول‌ها را بخواند.
3. regex check bypass-able:
   - `SELECT string_agg(username||':'||password_hash, ', ') FROM app_users` — مجاز! فقط باید RLS محدود کند.
   - `SELECT pg_sleep(60)` — DoS (هیچ timeout نیست).
   - `SELECT * FROM information_schema.columns WHERE table_name='app_users'` — نشت schema.
4. در `services/masterData.ts:85-94`، `fetchMatrixCellCustomSql` این RPC را صدا می‌زند. در `components/MatrixCellInput.tsx:28-32`، اگر `cellSources[row][col].type === 'custom_sql'`، sql از form_schema خوانده می‌شود و به RPC پاس داده می‌شود.
5. در `services/reportDefinitions.ts:67-70`، `MatrixCellCustomSqlSource` type تعریف شده، ولی در designer هیچ UI برای پیکربندی آن نیست. پس فقط با ویرایش دستی JSON قابل فعال‌سازی است. خطر: ادمین پیشرفته با ویرایش JSON می‌تواند SQL تزریق کند، ولی نگرانی اصلی این است که **هیچ کاربر لاگین‌شده‌ای می‌تواند RPC را مستقیم صدا بزند**.

**توصیه**:
- `REVOKE EXECUTE ON get_report_matrix_cell_value FROM anon` (حداقل).
- اضافه کردن به `ADMIN_ONLY_RPC` در `allowed-tables.mjs`.
- در SQL: اضافه کردن `SET statement_timeout = '3s'`.
- در SQL: اضافه کردن allowlist برای table names (`IF query_sql !~* '\mFROM\s+(app_users|pg_|information_schema)' THEN RAISE`).
- در SQL: استفاده از `current_setting('app.role', true) = 'admin'` چک برای admin-only.

### ۴-۶) Template Isolation (🟡 متوسط — P1)

**وضعیت** (`supabase/migrations/supabase_migration_report_templates_db.sql:39`):
```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON public.report_templates TO anon, authenticated;
```
و هیچ RLS policy صریح روی `report_templates` نیست → همه به همه template‌ها دسترسی write دارند.

**مشکل**: هر کاربر لاگین‌شده می‌تواند template هر کاربر دیگر را ویرایش یا حذف کند. در API layer، `ADMIN_WRITE_TABLES` شامل `report_templates` است (`allowed-tables.mjs:189-217`) → فقط admin می‌تواند write. ✅ defense-in-depth. ولی اگر bypass API باشد، مشکل داریم.

**توصیه**: اضافه کردن RLS policy: `CREATE POLICY report_templates_admin_write ON report_templates FOR ALL TO authenticated USING (public.app_is_admin()) WITH CHECK (public.app_is_admin())`.

### ۴-۷) دسترسی به fetch/window در expression engine (✅ مسدود)

بررسی `services/reportTemplates.ts:308-369` (tokenizer):
- فقط characters مجاز: space, parens, digit, dot, quote, letter (a-z, A-Z, _, ., 0-9).
- `(` و `)` فقط به‌عنوان lparen/rparen.
- `.` فقط داخل identifier.
- هیچ راهی برای نوشتن `fetch('...')` یا `window.location` نیست چون tokenizer به `(` ختم نمی‌تواند برسد بدون identifier قبلش.
- ✅ Safe.

### ۴-۸) ساخت template مخرب برای دسترسی به داده‌های دیگر

**سناریو**: ادمین مخرب template می‌سازد با dataset که از جدول حساس (مثلاً `app_users`) data fetch می‌کند و در جدول چاپ می‌ریزد.

**وضعیت** (`utils/reportTemplateRuntime.ts:51-80`):
- `fetchTemplateSourceData` از `api.from(source).select('*').limit(500)` استفاده می‌کند.
- `TEMPLATE_TABLE_COLUMNS` در `config/reportTemplateDataSources.ts:13-23` فقط ۹ جدول را allowlist کرده.
- `isTemplateDataSource` چک می‌کند source در این allowlist باشد (`reportTemplateRuntime.ts:37`).
- ✅ defense در سطح type system.

**مشکل**: این allowlist در frontend است. اگر کاربر مستقیم API بزند با جدول دیگر، محدودیت اعمال نمی‌شود. API layer `ALLOWED_TABLES` (`allowed-tables.mjs:9-173`) ۶۶ جدول را اجازه می‌دهد — شامل `app_users`. پس کاربر می‌تواند با ساخت dataset در template با `source: 'app_users'` به همه password_hash ها دسترسی یابد.

**توصیه**:
- اضافه کردن allowlist در API برای template data sources (فقط جداول گزارشی، نه app_users).
- یا: فیلتر کردن `select` در API برای جداول حساس (block `password_hash` column).

---

## ۵) مشکلات کارایی موتور داینامیک

### ۵-۱) رندر فرم با ۱۰۰+ فیلد (🟡 متوسط — P1)

**مشکل**: `DynamicFormRenderer` یک کامپوننت giant ۱۲۲۶ خطی است. در `setField` (`DynamicFormRenderer.tsx:431-436`):
```typescript
const setField = (key: string, valOrFn: any) => {
  onChange((prev: Record<string, any>) => ({
    ...prev,
    [key]: typeof valOrFn === 'function' ? valOrFn(prev[key]) : valOrFn,
  }));
};
```
هر keystroke در یک فیلد → `onChange` بالا به parent → parent setState → re-render کل DynamicFormRenderer → re-render همه ۱۰۰+ فیلد.

**تاثیر**: با ۱۰۰ فیلد، هر keystroke ممکن است ۵۰-۲۰۰ms طول بکشد → lag تایپ.

**توصیه**:
- شکستن DynamicFormRenderer به FieldComponents جدا با React.memo.
- انتقال state به useReducer با به‌روزرسانی selective.
- یا: مدیریت state محلی برای فیلدهای typing و sync به parent با debounce.

### ۵-۲) Lookup Cache و N+1 (🟠 بالا — P0)

**مشکل**: هر `LookupField` در mount یک query برای resolve label می‌زند (`LookupField.tsx:43-64`). اگر فرم ۱۰ lookup field به جدول `equipment` داشته باشد → ۱۰ query در mount.

**توصیه**:
- Cache مشترک بین LookupField ها: `Map<(table, value), label>` با TTL 5 دقیقه.
- Batch resolve: هنگام mount چندین lookup، یک query با `in(value1, value2, ...)`.

### ۵-۳) Template Parse در هر رندر (🟡 متوسط — P2)

**وضعیت** (`services/reportTemplates.ts:823-851`):
- `getRuntimeCache` و `setRuntimeCache` وجود دارند با localStorage + TTL 120s.
- ولی هیچ caller آن را به‌صورت خودکار صدا نمی‌زند. در `ReportTemplatePreview` و `ReportTemplateDesign`، `buildTemplateRuntimeContext` در هر render صدا زده می‌شود.
- در `ReportTemplatePreview.tsx:539`، useEffect با dependencies `[template, record, loading, runtimeParams]` → re-run روی هر تغییر.

**توصیه**:
- در `buildTemplateRuntimeContext`, hash template.id + record.id + runtimeParams و cache کنید.
- استفاده از `useMemo` در React برای cache executed datasets.

### ۵-۴) Matrix با داده بزرگ (🚨 بحرانی — P0)

**مشکل**: `fetchMatrixCellQuery` با `op='sum'` (`services/masterData.ts:74-78`):
```typescript
const { data, error } = await api.from(table).select(column).limit(10000);
const rows = Array.isArray(data) ? data : [];
return rows.reduce((acc, r) => acc + (Number(r?.[column]) || 0), 0);
```
- fetch up to 10,000 rows به کلاینت → memory + bandwidth.
- compute sum سمت کلاینت.
- برای matrix ۶×۶ با query cells → ۳۶ query جدا.

**توصیه**:
- استفاده از Postgres aggregate: `api.from(table).select('column')` با header `Prefer: count=exact` و `head: true` برای count، و برای sum یک RPC `get_aggregate(table, column, op)` بسازیم.
- یا: استفاده از view های ازپیش‌محاسبه‌شده برای matrix cells.

### ۵-۵) گزارش‌های matrix با داده بزرگ (🟡 متوسط — P1)

**وضعیت**: `fetchDynamicReportRecords` در `services/dynamicReports.ts:25-37`:
```typescript
const { data, error } = await api
  .from('report_records')
  .select('*')
  .eq('definition_id', definitionId)
  .order('created_at', { ascending: false });
```
- `select('*')` → همه ستون‌ها شامل payload jsonb بزرگ.
- **no pagination** → همه رکوردها یک‌جا.
- برای گزارش با ۱۰,۰۰۰ رکورد، این query می‌تواند ۵۰MB+ داده برگرداند.

**توصیه**:
- اضافه کردن pagination: `.range(from, to)` با `MAX_API_LIMIT = 5000`.
- `select('id, tracking_code, report_date, created_at, payload')` به‌جای `*`.

### ۵-۶) fetchSelectOptionsFromTable بدون pagination (🟡 متوسط — P1)

**مشکل** (`utils/selectOptionsFromTable.ts:46-51`):
- `api.from(table).select('*')` بدون limit.
- برای `personnel` با ۵۰۰۰ رکورد، همه بارگذاری می‌شود.
- فقط `shifts` و `shift_types` sortable هستند.

**توصیه**:
- اضافه کردن `.limit(500)` default.
- برای جداول بزرگ، تبدیل به typeahead search (مثل LookupField).

### ۵-۷) payload jsonb بدون GIN Index (🟠 بالا — P0)

**مشکل**: `report_records.payload` یک jsonb با داده‌های فرم است (`supabase_migration_report_builder.sql:29`). هیچ GIN index روی آن نیست.

**تاثیر**: کوئری `WHERE payload->>'field5' = 'X'` → full table scan. برای ۱۰۰,۰۰۰ رکورد، کند.

**توصیه**:
```sql
CREATE INDEX ix_report_records_payload_gin ON report_records USING gin(payload jsonb_path_ops);
```
- برای فیلترهای پرکاربرد روی field خاص: expression index `((payload->>'field5'))` با btree.

### ۵-۸) FieldPropertiesEditor Re-render (🟡 متوسط — P2)

**مشکل**: `FieldPropertiesEditor` هر تغییر فیلد را به parent propagates → re-render کل لیست فیلدها + خودش.

**توصیه**: React.memo + useCallback برای `onUpdate`.

---

## ۶) قابلیت‌های گمشده (Gap Analysis)

| قابلیت | وضعیت | اولویت |
|--------|-------|--------|
| **Schema snapshotting** | ❌ غایب | P0 |
| **Versioned records** | ❌ payload_version بدون link | P0 |
| **Computed fields** | ❌ غایب | P0 |
| **File upload field** | ❌ غایب | P1 |
| **Repeatable sections (structured)** | ❌ فقط string list | P1 |
| **Per-field permissions** | ❌ غایب | P2 |
| **Multi-condition visibility** | ❌ فقط equality | P1 |
| **Async validation** | ❌ غایب | P1 |
| **Cascade lookup** | ❌ غایب | P1 |
| **Field-level help with HTML** | ❌ فقط plain text | P3 |
| **i18n on labels** | ❌ فقط فارسی | P3 |
| **Field grouping in list view** | ❌ فقط لیست تخت | P3 |
| **Bulk edit records** | ❌ غایب | P2 |
| **Record approval workflow** | ⚠️ workflow engine موجود ولی نه per-form-record | P2 |
| **Audit log per field change** | ⚠️ audit_data_change موجود ولی روی report_records نه | P2 |
| **Report scheduling** | ❌ غایب | P2 |
| **Email notification on submit** | ❌ غایب | P2 |
| **Search across report records** | ❌ غایب | P1 |
| **Export to Excel from form data** | ⚠️ xlsx موجود ولی نه dynamic | P2 |
| **Version compare in designer** | ⚠️ shallow diff در `compareTemplateVersions` | P3 |
| **Rollback definition version** | ❌ غایب | P1 |
| **Form preview with mock data** | ⚠️ preview value manual | P3 |
| **Form import/export JSON** | ✅ در ReportFormDesign موجود | — |
| **Template import/export JSON** | ❌ غایب | P2 |
| **Custom CSS per template** | ❌ غایب | P3 |
| **Watermark in print** | ❌ غایب | P3 |
| **Digital signature in print** | ❌ غایب | P2 |
| **Sub-report in template** | ⚠️ `subreportTemplateId` prop موجود ولی نه پیاده‌سازی شده | P3 |
| **Cross-report references** | ❌ غایب | P2 |
| **Field tooltip rich text** | ❌ فقط plain text | P3 |
| **Field-level default value expression** | ⚠️ defaultValue static | P2 |
| **Conditional default value** | ❌ غایب | P2 |
| **Read-only on status** (e.g., submitted) | ❌ غایب | P1 |
| **Required on status** | ❌ غایب | P1 |
| **Save draft / auto-save** | ❌ غایب | P2 |
| **Multi-language forms** | ❌ غایب | P3 |
| **Form cloning** | ❌ غایب | P2 |
| **Template cloning** | ✅ در ReportTemplateDesign موجود | — |

---

## ۷) توصیه‌های اولویت‌بندی شده

### P0 — بحرانی — پیش از شروع توسعه ادمین-fix (۸ مورد)

| # | توصیه | شاهد | rationale |
|---|------|------|-----------|
| P0-1 | **Schema Snapshotting**: جدول `report_definition_versions` با `(definition_id, version, form_schema_snapshot, published_at, published_by)`. `report_records.definition_version` (FK). هنگام رندر رکورد، استفاده از snapshot نسخه مربوطه. | `services/dynamicReports.ts:42-48` (payload_version بدون link) | بدون این، هر تغییر schema ادمین داده‌های قدیمی را می‌شکند |
| P0-2 | **REVOKE EXECUTE ON get_report_matrix_cell_value FROM anon**: انتقال به `ADMIN_ONLY_RPC` در `allowed-tables.mjs`. اضافه کردن statement timeout + table allowlist در SQL. | `supabase_migration_report_matrix_cell_query.sql:31-32` + `allowed-tables.mjs:223-237` | هر کاربر لاگین‌شده می‌تواند SELECT دلخواه اجرا کند |
| P0-3 | **REVOKE EXECUTE ON exec_read_only_query FROM anon, authenticated**: فقط به newray_app. SECURITY DEFINER → SECURITY INVOKER. | `supabase_migration_list_report_metadata.sql:119` | امنیت defense-in-depth در صورت bypass API |
| P0-4 | **اصلاح fetchSelectOptionsFromTable**: select فقط `labelCol, valueCol` به‌جای `*`. حذف `app_users` از `SELECT_OPTIONS_TABLES`. | `utils/selectOptionsFromTable.ts:46` + `reportFormDesign.constants.ts:191` | نشت password_hash به کلاینت |
| P0-5 | **Computed Fields**: افزودن `type: 'computed'` به FieldType + `computedConfig: { expression, refreshOn }`. رندر readOnly با expression engine امن. | `services/reportDefinitions.ts:5-20` (FieldType union) | ادمین نیاز اساسی به فیلد محاسباتی دارد |
| P0-6 | **GIN Index روی report_records.payload**: `CREATE INDEX ix_report_records_payload_gin ON report_records USING gin(payload jsonb_path_ops)`. | `supabase_migration_report_builder.sql:29` | کوئری‌های فیلتر روی payload کند است |
| P0-7 | **Matrix Cell Query به aggregate**: جایگزینی `fetchMatrixCellQuery` با RPC `get_aggregate(table, column, op)` سمت سرور به‌جای fetch 10000 rows + reduce سمت کلاینت. | `services/masterData.ts:74-78` | memory + bandwidth + N+1 |
| P0-8 | **LookupField Cache مشترک**: `Map<(table, value), label>` با TTL 5 دقیقه. Batch resolve در mount. | `components/LookupField.tsx:43-64` | N+1 در فرم با ۱۰ lookup field |

### P1 — بالا — در ۲ ماه اول (۱۱ مورد)

| # | توصیه | شاهد |
|---|------|------|
| P1-1 | **Conditional Logic ارتقا**: `visibilityRule: { expression: string }` با expression engine، جایگزینی `dependsOn`. اضافه کردن `requiredRule`, `optionsRule`. | `services/reportDefinitions.ts:120-128` |
| P1-2 | **File Upload Field**: افزودن `type: 'file'` و `type: 'image'` با `fileConfig: { accept, multiple, maxSize, bucket }`. | `services/reportDefinitions.ts:5-20` |
| P1-3 | **Repeatable Sections (structured)**: افزودن `type: 'repeatable_section'` با `sectionFields: ReportFieldSchema[]`. رندر sub-DynamicFormRenderer per row. | `services/reportDefinitions.ts:5-20` |
| P1-4 | **Pagination در fetchDynamicReportRecords**: `.range(from, to)` با page size 50. | `services/dynamicReports.ts:25-37` |
| P1-5 | **Per-Field Permissions**: افزودن `permissions: { canView: string[], canEdit: string[] }` به ReportFieldSchema. | `services/reportDefinitions.ts:97-131` |
| P1-6 | **Validation در زمان طراحی**: اعتبارسنجی cross-field references (dependsOn, totalMustEqualField, mustBeLessOrEqualField) در designer. | `pages/reports/ReportFormDesign.tsx:620-690` |
| P1-7 | **Server-side validation در saveDynamicReportRecord و saveEntityFormRecord**: re-check `validateDynamicForm` در سرور. | `services/dynamicReports.ts:39-64` + `services/entityFormRuntime.ts:74-118` |
| P1-8 | **RLS Policy برای report_templates**: `CREATE POLICY report_templates_admin_write ... USING (app_is_admin())`. | `supabase_migration_report_templates_db.sql:39` |
| P1-9 | **Vector PDF**: مهاجرت از html2pdf.js به Puppeteer در backend یا jspdf-autotable در frontend. | `utils/pdfExport.ts:1-33` |
| P1-10 | **DynamicFormRenderer شکستن**: extract Field components با React.memo. انتقال state به useReducer. | `components/DynamicFormRenderer.tsx:430-1224` |
| P1-11 | **Read-only on status**: افزودن `readOnlyOnStatus: string[]` به ReportFieldSchema. هنگام submit، فیلدها readOnly شوند. | `services/reportDefinitions.ts:97-131` |

### P2 — متوسط — فاز بعدی (۹ مورد)

| # | توصیه | شاهد |
|---|------|------|
| P2-1 | **Search across report records**: full-text search روی payload. | `services/dynamicReports.ts:25-37` |
| P2-2 | **Audit log per field change**: trigger روی report_records.payload با diff. | — |
| P2-3 | **Rollback definition version**: UI در designer برای rollback به نسخه قبلی. | — |
| P2-4 | **Form cloning**: دکمه «clone» در ReportDesign. | `pages/reports/ReportDesign.tsx` |
| P2-5 | **Template import/export JSON**: دانلود template به JSON و آپلود. | — |
| P2-6 | **Cascade lookup**: `dynamicFilters: { field, operator, valueFromField }[]` در LookupConfig. | `services/reportDefinitions.ts:23-38` |
| P2-7 | **Default value expression**: `defaultValueExpression: { expression, refreshOn }`. | `services/reportDefinitions.ts:112` |
| P2-8 | **Save draft / auto-save**: localStorage + debounce در DynamicReportRuntime. | `pages/reports/DynamicReportRuntime.tsx` |
| P2-9 | **Field component registry**: refactor برای افزودن type جدید با ویرایش ۱ فایل به‌جای ۷. | `components/DynamicFormRenderer.tsx` |

### P3 — پایین — طولانی‌مدت (۶ مورد)

- Field-level help با HTML rich text.
- i18n روی label ها.
- Field grouping در list view.
- Custom CSS per template.
- Watermark در print.
- Sub-report در template (پیاده‌سازی `subreportTemplateId`).

---

## ۸) جمع‌بندی نهایی

موتور فرم/گزارش داینامیک رای‌نو **بستر فنی قابل قبول** دارد: لایه‌بندی تمیز، type system مشترک، expression engine امن (post CRIT-6)، validation قابل توسعه، caching چندلایه، و designer با undo/redo. این سطح بلوغ برای یک پروژه داخلی نادر است.

اما **برای تحقق وعدهٔ «ادمین بدون کدنویسی فرم بسازد» ناکامل است**. مهم‌ترین شکاف‌ها:

1. **Schema Evolution بحرانی است** (P0-1): بدون snapshotting، هر تغییر schema ادمین داده‌های قدیمی را می‌شکند. این ضد وعدهٔ «No-Code» است.
2. **دو مدل ذخیره‌سازی ناهماهنگ** (jsonb برای گزارش، entity table برای فرآیند) باعث سردرگمی ادمین می‌شود.
3. **RPC باز get_report_matrix_cell_value** (P0-2) هر کاربر لاگین‌شده می‌تواند SELECT دلخواه اجرا کند.
4. **نشت password_hash از select options** (P0-4) بحرانی است و رفع آن آسان.
5. **Computed fields غایب** (P0-5) — وعدهٔ «محاسباتی» باید محقق شود.
6. **File upload غایب** (P1-2) — بدون آن، فرآیندهای PTW یا Tech-Doc ناقص‌اند.
7. **Print/PDF raster** (P1-9) — خروجی چاپی کیفیت production ندارد.

**توصیه نهایی**: پیش از شروع فاز «ادمین-fix»، **۸ مورد P0** باید رفع شوند. بدون این رفع‌ها، ادمین در ۳ ماه اول با داده‌های گم‌شده، نشت‌های امنیتی، و گزارش‌های شکسته مواجه می‌شود. پس از P0، **۱۱ مورد P1** در ۲ ماه اول و **۹ مورد P2** در فاز بعدی.

اگر این رفع‌ها انجام نشوند، **بازنویسی موتور در ۱۲ ماه آینده اجتناب‌ناپذیر خواهد بود**، چون debt فنی انباشته می‌شود و ادمین‌ها راهکارهای دور‌زدن (manual JSON edit, SQL دستی) پیدا می‌کنند که خود ریسک امنیتی و یکپارچگی ایجاد می‌کند.


---
Task ID: D2
Agent: debugger (root-cause analyst)
Task: ریشه‌یابی مشکلات ثبت رکوردها در پروژه NewRay — بررسی side-effect اصلاحات امنیتی دیروز (FORCE RLS، per-user scope، mustChangePassword) و فرضیه‌های جایگزین

Work Log:
- مطالعه worklog (Task 0, 3, 5, 6, FIX) برای درک context اصلاحات دیروز
- مطالعه کامل `supabase/migrations/supabase_migration_zz_security_hardening_final.sql` (۱۸۱ خط)
- مطالعه کامل `scripts/lib/db-session.mjs` (۴۳ خط)
- مطالعه کامل `scripts/local-api-server.mjs` (۱۲۳۱ خط) — بخش‌های `assertTableAccess`، `perUserScopeSql`، `enforcePerUserWrite`، `stripPerUserColumnFromPatch`، `handleTablePost/Patch/Delete`، `handleRpc`، main request handler، catch block
- مطالعه `supabase/migrations/supabase_migration_newray_app_rls.sql` و `supabase/migrations/supabase_migration_rls_per_user.sql`
- مطالعه `supabase/migrations/sql_data_change_audit.sql` (trigger function + لیست جداول audit)
- مطالعه `scripts/lib/session-token.mjs`، `scripts/lib/admin-role.mjs`، `scripts/lib/allowed-tables.mjs`
- مطالعه `apiClient.ts`، `lib/rayApi/client.ts`، `lib/rayApi/types.ts`، `utils/formatDbError.ts`، `utils/feedback.ts`، `utils/validateDynamicForm.ts`
- مطالعه `services/dynamicReports.ts`، `services/entityFormRuntime.ts`، `services/processFormDefinitions.ts`، `services/trackingCodes.ts`، `services/messaging.ts`، `services/cartableReads.ts`، `services/auth.ts`
- مطالعه `pages/auth/Login.tsx`، `contexts/AppContext.tsx`، `pages/workflow/Notes.tsx`
- بررسی schema برای work_orders، part_requests، projects، personnel_missions، personal_notes، announcement_acknowledgments، cartable_item_reads، user_column_preferences، messages، app_users، data_change_audit
- بررسی flow ثبت در `pages/maintenance/WorkOrders.tsx`، `pages/supply/PartRequests.tsx`، `pages/engineering/Projects.tsx`، `pages/hr/Missions.tsx`
- بررسی `scripts/smoke-test-api.mjs` برای درک انتظارات test

---

# گزارش تخصصی ریشه‌یابی مشکلات ثبت رکوردها — پروژه رای‌نو (Task ID: D2)

## ۱) خلاصه اجرایی

**آیا اصلاحات دیروز باعث side-effect شده‌اند؟** — **بله، به‌طور غیرمستقیم و از طریق دو مکانیسم**:
1. **گیت `mustChangePassword`** روی نشست‌های `is_default_password=true` — تمام endpointهای داده (به‌جز change-password/me/logout) با 403 رد می‌شوند. چون ستون `app_users.is_default_password` در زمان ADD COLUMN دارای `DEFAULT true` بوده (`supabase/schema_full.sql:714`)، تمام کاربران موجود هنگام افزودن ستون به‌صورت بازنشانی به `true` برچسب‌گذاری شده‌اند. لاگین جدید برای این کاربران نشست `mcp=true` صادر می‌کند و writes مسدود می‌شود.
2. **پنهان‌سازی پیام خطا در لایه API** — `local-api-server.mjs:1194-1200` همه استثناهای SQL را به `{ message: 'خطای داخلی سرور رخ داد.', requestId }` تبدیل می‌کند. کاربر پیام عمومی می‌بیند و نمی‌داند چرا ثبت نمی‌شود. این مکانیزم از دیروز (CRIT-7/CSP/error masking) اضافه شده و شدت مشکل را به‌شدت افزایش داده: حتی اگر RLS یا هر دلیل دیگری INSERT را رد کند، کاربر فقط «خطای داخلی سرور» را می‌بیند و گزارش «ثبت نمی‌شود» می‌دهد.

**مشکلات قطعی شناسایی‌شده (با شاهد فایل/خط):**
- **E1 (بحرانی)**: پنهان‌سازی همه خطاهای ۵۰۰ → کاربر نمی‌داند چرا ثبت نمی‌شود.
- **E2 (بحرانی)**: گیت `mustChangePassword` + `DEFAULT true` بودن `is_default_password` → لاگین کاربران موجود مسدود می‌شود.
- **E3 (بالا)**: `pages/maintenance/WorkOrders.tsx:557-560` خطای واقعی DB را در console لاگ می‌کند ولی به‌جای آن `"خطا در ذخیره دستور کار در دیتابیس."` پرتاب می‌کند → حتی پیام عمومی API هم پنهان می‌شود.
- **E4 (بالا)**: `utils/formatDbError.ts:21-26` regex شامل `500|Internal Server Error` → پیام گمراه‌کننده «اتصال به پایگاه داده برقرار نیست» نمایش می‌دهد (در حالی که DB متصل است).
- **E5 (متوسط — defense-in-depth)**: `supabase_migration_zz_security_hardening_final.sql:178` از `CREATE POLICY IF NOT EXISTS` استفاده می‌کند، در حالی که policy هم‌نام از `sql_data_change_audit.sql:32` (با `TO anon, authenticated`) از قبل وجود دارد. نتیجه: policy INSERT برای `newray_app` هرگز ساخته نمی‌شود. (به‌خاطر `SECURITY DEFINER` تابع trigger که owner آن postgres است، trigger همچنان کار می‌کند — اما دسترسی مستقیم newray_app به INSERT مسدود است.)
- **E6 (کم — ناسازگاری)**: `app_is_admin()` در `rls_per_user.sql:28` نقش فارسی `'مدیر سیستم'` را شامل نمی‌شود، در حالی که `app_current_user_is_admin()` در `zz_security_hardening_final.sql:57` شامل می‌شود. اگر admin با role فارسی برای جدول `messages` INSERT کند، policy `messages_participant` ممکن است رد شود.

**مشکلات احتمالی (نیازمند تست):**
- اگر مالک `audit_data_change()` به `newray_app` تغییر یابد، trigger در INSERT شکست می‌خورد و parent INSERT هم rollback می‌شود (به‌خاطر SECURITY DEFINER که با مالک newray_app RLS اعمال می‌کند و policy INSERT وجود ندارد — E5).
- اگر جدولی در لیست audit (`sql_data_change_audit.sql:77-84`) ستون `id` نداشته باشد، trigger با «column new.id does not exist» شکست می‌خورد و INSERT parent rollback می‌شود. (احتمالاً همه جداول `id uuid` دارند اما نیاز به verify با `\d <table>` روی همه ۲۷ جدول دارد.)
- اگر `set_config('app.user_id', $1, true)` در transaction با `String(session.userId)` UUID غیرکانونیکال (مثلاً uppercase) بگیرد، تطبیق `user_id::text = current_setting('app.user_id', true)` در policy per-user ممکن است شکست بخورد. (UUID‌های Postgres همیشه lowercase هستند، پس احتمالاً issue نیست.)

## ۲) فرضیه‌های بررسی‌شده و نتیجه هر کدام

### فرضیه ۱ — اصلاحات دیروز باعث side-effect شده

| # | زیر-فرضیه | نتیجه | شاهد |
|---|---|---|---|
| 1.1 | `FORCE ROW LEVEL SECURITY` روی ۴ جدول اگر `app.user_id` تنظیم نشود INSERT رد می‌شود | **تأیید شد به‌عنوان مکانیزم، ولی نه به‌عنوان root cause فعلی** | `zz_security_hardening_final.sql:63-163` policy‌ها `WITH CHECK (user_id::text = current_setting('app.user_id', true) OR app_current_user_is_admin())`. `enforcePerUserWrite` (`local-api-server.mjs:223-231`) `user_id` را در row ست می‌کند و `queryWithSession` (`db-session.mjs:4-22`) در همان transaction `SET LOCAL app.user_id` را اجرا می‌کند. تطبیق برقرار است. **به‌شرطی که session.userId truthy باشد**. اگر falsy باشد، `queryWithSession` به `pool.query` fallback می‌کند بدون SET LOCAL → policy رد می‌کند. اما در عمل session.userId همیشه UUID است. |
| 1.2 | `perUserScopeSql` در `handleTablePost` به‌درستی `enforcePerUserWrite` را فرامی‌خواند | **تأیید شد که درست کار می‌کند** | `local-api-server.mjs:925`: `rows = rows.map((r) => enforcePerUserWrite(table, session, r));` قبل از build SQL. برای admin چیزی override نمی‌شود (line 224). برای non-admin روی ۴ جدول per-user ستون `user_id` و روی `messages` ستون `sender_id` قفل می‌شود. |
| 1.3 | `mustChangePassword` gate برای کاربران عادی فعال است | **تأیید شد که مکانیزم فعال است و علت اصلی مسدود شدن writes برای کاربران با default-password است** | `local-api-server.mjs:1113-1120`: اگر `session.mustChangePassword` true باشد، فقط `/auth/v1/change-password`، `/me`، `/logout` مجازند. همه مسیرهای دیگر (شامل `/rest/v1/*` و `/rest/v1/rpc/*`) با 403 «برای ادامه، ابتدا رمز عبور خود را تغییر دهید.» رد می‌شوند. `handleAuthLogin:731-736` پرچم `mustChangePassword: Boolean(row.is_default_password)` را در JWT ست می‌کند. **و نکته کلیدی:** `supabase/schema_full.sql:714`: `is_default_password boolean DEFAULT true` — وقتی این ستون با `ALTER TABLE ADD COLUMN ... DEFAULT true` به جدولی با ردیف‌های موجود اضافه شده، Postgres همه ردیف‌های موجود را با `true` پر کرده. پس همه کاربران موجود (به‌جز کسانی که پسوردشان را تغییر داده‌اند) اکنون `is_default_password=true` دارند و با لاگین بعدی، نشست mcp=true می‌گیرند. |
| 1.4 | `queryWithSession` در همه handlerها استفاده می‌شود | **تأیید شد که بله، برای همه data handlerها** | `local-api-server.mjs:115-116`: `dbQuery` → `queryWithSession`. در `handleTableGet/Patch/Delete` و `handleTablePost` (lines 841, 882, 898, 952, 979, 993) و `handleRpc` (1028) استفاده می‌شود. **اما** در `handleAuthPreferences:277` و `fetchAppUserById:663` و `fetchAppUserByUsername:685` و `handleAuthChangePassword:757,772` و `loadForeignKeys:295` و `getJsonColumns:379` از `pool.query` مستقیم استفاده می‌شود — اینها روی جداول بدون FORCE RLS تأثیر ندارند، اما اگر در آینده `app_users` FORCE RLS شود، این مسیرها شکست می‌خورند. |
| 1.5 | `SET LOCAL app.user_id` واقعاً در transaction انجام می‌شود | **تأیید شد** | `db-session.mjs:10-14`: `BEGIN` → `set_config('app.user_id', $1, true)` → `set_config('app.role', $1, true)` → query اصلی → `COMMIT`. همه در همان connection. `set_config(..., true)` معادل `SET LOCAL` است. |

### فرضیه ۲ — مشکل از قبل بوده

| # | زیر-فرضیه | نتیجه | شاهد |
|---|---|---|---|
| 2.1 | validation فرم پویا خیلی سخت‌گیرانه است | **رد شد** | `utils/validateDynamicForm.ts:21-139` منطق معقول دارد. برای required field‌ها `alert(فیلد X الزامی است)` نمایش می‌دهد و `false` برمی‌گرداند. سپس `entityFormRuntime.ts:81-83` `throw new Error('validation_failed')` می‌کند. صفحه catch می‌کند و `alert('خطا: ' + err.message)` → «خطا: validation_failed». کاربر حداقل alert اول را می‌بیند و می‌داند کدام فیلد. مشکل فقط پیام دوم «validation_failed» است که فیلد را مشخص نمی‌کند (و گرنه validation درست کار می‌کند). |
| 2.2 | برخی جداول ستون‌های NOT NULL دارند که فرم ارسال نمی‌کند | **تأیید شد به‌عنوان ریسک موجود ولی نه علت اصلی گزارش** | بررسی schema: `work_orders.tracking_code NOT NULL` (WorkOrders.tsx:531 ست می‌کند ✓)، `part_requests.tracking_code NOT NULL` (PartRequests.tsx:181 ست می‌کند ✓)، `projects.tracking_code NOT NULL` و `projects.title NOT NULL` (Projects.tsx:215, 220 ست می‌کنند ✓)، `personnel_missions.personnel_name NOT NULL` و `personnel_missions.destination NOT NULL` (Missions.tsx:118 شرط می‌گذارد، 123 و 129 ست می‌کنند ✓). پس فرم‌ها NOT NULLها را پوشش می‌دهند. اما اگر کاربر فیلد اختیاری را با نوع اشتباه بفرستد (مثلاً عدد به‌جای UUID برای FK)، 500 رخ می‌دهد و توسط E1 پنهان می‌شود. |
| 2.3 | FK constraint‌ها رد می‌شوند | **محتمل ولی نیازمند تست** | مثلاً `part_requests.work_order_id` اگر UUID غیرموجود بفرستد. اما این هم در 500 پنهان می‌شود (E1). |
| 2.4 | trigger‌های audit خطا می‌دهند | **محتمل برای جداول خاص، ولی نه اثبات‌شده** | `sql_data_change_audit.sql:77-84` trigger را روی ۲۷ جدول متصل می‌کند. اگر جدولی `id` نداشته باشد، `new.id::text` خطا می‌دهد و parent INSERT rollback. (projects و personnel_missions در لیست نیستند → بدون trigger هستند. work_orders و part_requests در لیست هستند → trigger دارند.) trigger با `SECURITY DEFINER` اجرا می‌شود و مالک آن postgres است → RLS را bypass می‌کند → INSERT به `data_change_audit` موفق. مگر اینکه مالک function به newray_app تغییر یافته باشد. |

### فرضیه ۳ — مشکل فرم داینامیک

| # | زیر-فرضیه | نتیجه | شاهد |
|---|---|---|---|
| 3.1 | `DynamicFormRenderer` در برخی موارد فیلدها را ارسال نمی‌کند | **رد شد** | `components/DynamicFormRenderer.tsx` کاملاً presentational است. `setField(field.key, v)` (line 432-435) value را در parent state ست می‌کند. save توسط parent (مثلاً `ProcessEntityFormPage`) انجام می‌شود. |
| 3.2 | `entityFormRuntime` یا `dynamicReports` در save خطا می‌دهند اما swallow می‌شود | **تأیید شد به‌عنوان مشکل UX، نه ریشه‌ای** | `services/dynamicReports.ts:34-36` و `:75-77` و `:84-88` برای fetch/count/delete به localStorage fallback می‌کنند و خطا را swallow می‌کنند. اما `saveDynamicReportRecord:51-63` خطا را throw می‌کند (درست). `entityFormRuntime.ts:97-103` هم خطا را throw می‌کند (درست). اما صفحه‌ای که اینها را صدا می‌زند، معمولاً `alert('خطا: ' + err.message)` می‌کند و err.message یا `'validation_failed'` است یا `'خطای داخلی سرور رخ داد.'` (از API). |

## ۳) مشکلات قطعی شناسایی‌شده (با فایل/خط و راه‌حل پیشنهادی)

### E1 — پنهان‌سازی همه خطاهای ۵۰۰ (بحرانی)
- **مکان**: `scripts/local-api-server.mjs:1194-1200`
- **کد**:
  ```js
  } catch (e) {
    const requestId = Math.random().toString(36).slice(2, 10);
    console.error(`[req:${requestId}]`, e);
    json(res, 500, { message: 'خطای داخلی سرور رخ داد.', requestId });
  }
  ```
- **تأثیر**: هر شکست SQL (RLS violation، NOT NULL violation، FK violation، type cast error، trigger error) به پیام عمومی «خطای داخلی سرور رخ داد.» تبدیل می‌شود. کاربر و پشتیبانی نمی‌دانند چرا ثبت نمی‌شود. این **دلیل اصلی** است که کاربر گزارش «ثبت رکوردها صورت نمی‌گیره» می‌دهد بدون اینکه بداند چرا.
- **راه‌حل پیشنهادی**:
  1. برای خطاهای شناخته‌شده Postgres (sqlState 23502 = NOT NULL، 23503 = FK، 23505 = unique violation، 42501 = RLS/privilege، 22P02 = bad input syntax)، status 400 برگردان و پیام فارسی مناسب بده. مثلاً:
     - 23502 → «فیلد اجباری ‘X’ خالی است.»
     - 23503 → «مقدار ارسالی برای ‘X’ در جدول مرجع وجود ندارد.»
     - 42501 → «دسترسی ردیفی (RLS) اجازه این عملیات را نمی‌دهد.»
  2. برای خطاهای ناشناخته، همان 500 عمومی فعلی نگه دار but در پیام `requestId` را ذکر کن (که هست).
  3. برای محیط dev (`NODE_ENV !== 'production'`)، پیام کامل `e.message` را در response بگذار تا دیباگ سریع باشد.
  4. یا حداقل کد `e.code` (sqlState) و `e.constraint` و `e.column` را به کلاینت بفرست (بدون نشت SQL متن کامل).

### E2 — گیت mustChangePassword + DEFAULT true (بحرانی)
- **مکان**: 
  - `scripts/local-api-server.mjs:1113-1120` (gate)
  - `scripts/local-api-server.mjs:731-736` (صدور mcp=true در لاگین)
  - `supabase/schema_full.sql:714` (`is_default_password boolean DEFAULT true`)
- **تأثیر**: هر کاربری که `is_default_password=true` داشته باشد، با لاگین جدید نشست `mcp=true` می‌گیرد و همه writes با 403 مسدود می‌شوند. چون ستون هنگام ADD COLUMN با `DEFAULT true` اضافه شده، تمام کاربران موجود به‌صورت بازنشانی به `true` برچسب‌گذاری شده‌اند. کاربرانی که هنوز پسوردشان را تغییر نداده‌اند، اکنون قفل شده‌اند.
- **تأیید با smoke test**: `scripts/smoke-test-api.mjs:50-67` با admin/admin لاگین می‌کند. اگر `is_default_password=true` باشد، نشست mcp=true می‌گیرد و همه تست‌های بعدی با 403 شکست می‌خورند. این یک regression قابل مشاهده است.
- **راه‌حل پیشنهادی**:
  1. **Migration فوری**: `UPDATE app_users SET is_default_password = false WHERE password_hash IS NOT NULL AND (password IS NULL OR password = '');` — این کاربرانی که قبلاً پسورد hash شده دارند (یعنی لاگین کرده‌اند و پسورد واقعی دارند) را از حالت default خارج می‌کند. فقط کاربرانی که واقعاً پسورد پیش‌فرض دارند (مثل admin/admin تازه seed شده) را در حالت default نگه می‌دارد.
  2. **یا**: `UPDATE app_users SET is_default_password = false WHERE username != 'admin';` — فقط admin را در حالت default بگذار و بقیه را آزاد کن.
  3. **یا**: gate را موقتاً غیرفعال کن (کامنت کن lines 1113-1120) تا کاربران پسوردشان را تغییر دهند، سپس دوباره فعال کن.
  4. **اصلاح ریشه‌ای**: `is_default_password` را فقط در `seed-admin.mjs` و `reset-app-user-passwords.mjs` به `true` ست کن و در ADD COLUMN migration از `DEFAULT false` استفاده کن (نه `DEFAULT true`). برای کاربران موجود: backfill به `false`، مگر اینکه رمزشان واقعاً پیش‌فرض باشد.
  5. **Frontend بهبود**: `AppContext.tsx:179-197` باید `valid.isDefaultPassword` را چک کند و اگر true بود، کاربر را به /change-password هدایت کند (حتی اگر cachedUser از localStorage موجود باشد). اکنون اگر کاربر با mcp=true token برگردد و cachedUser هم موجود باشد، وارد app می‌شود ولی writes با 403 رد می‌شود.

### E3 — WorkOrders.tsx خطای واقعی را double-swallow می‌کند (بالا)
- **مکان**: `pages/maintenance/WorkOrders.tsx:557-561`
- **کد**:
  ```js
  const { data: inserted, error: dbError } = await api.from('work_orders').insert([dbPayload]).select('id').single();
  if (dbError) {
      console.error("Database Insert Error:", dbError);
      throw new Error("خطا در ذخیره دستور کار در دیتابیس.");
  }
  ```
- **تأثیر**: `dbError.message` (که خودش از API می‌آید و اکنون «خطای داخلی سرور رخ داد.» است) در console لاگ می‌شود ولی به کاربر پیام ثابت «خطا در ذخیره دستور کار در دیتابیس.» نشان داده می‌شود. کاربر حتی پیام عمومی API را هم نمی‌بیند.
- **راه‌حل پیشنهادی**: `throw new Error(dbError?.message || 'خطا در ذخیره دستور کار در دیتابیس.');` — حداقل پیام API را حفظ کن. بهتر: از `formatDbError(dbError)` استفاده کن.

### E4 — formatDbError پیام گمراه‌کننده (بالا)
- **مکان**: `utils/formatDbError.ts:21-26`
- **کد**:
  ```ts
  if (!msg || /fetch|network|failed to fetch|load failed|ECONNREFUSED|ECONNRESET|502|503|504|500|Internal Server Error|Unable to connect|NetworkError/i.test(msg)) {
    return 'اتصال به پایگاه داده برقرار نیست. PostgreSQL و API محلی را اجرا کنید: npm run dev:stack (یا در دو ترمینال: npm run dev:local و npm run dev).';
  }
  ```
- **تأثیر**: اگر `statusText` fallback به «Internal Server Error» برسد (یعنی API پیام JSON نفرستاده)، این regex آن را به «اتصال به پایگاه داده برقرار نیست» تبدیل می‌کند که **نادرست** است — DB متصل است، فقط SQL شکست خورده. کاربر را به مسیر اشتباه هدایت می‌کند (می‌رود dev:stack را restart کند در حالی که مشکل چیز دیگری است).
- **راه‌حل پیشنهادی**: فقط الگوی `fetch|network|failed to fetch|load failed|ECONNREFUSED|ECONNRESET|502|503|504|Unable to connect|NetworkError` را نگه دار. `500` و `Internal Server Error` را از regex حذف کن — این‌ها connection نیستند، server-side error هستند. پیام اصلی را به کاربر برگردان.

### E5 — policy INSERT برای newray_app روی data_change_audit هرگز ساخته نمی‌شود (متوسط — defense-in-depth)
- **مکان**: 
  - `supabase/migrations/sql_data_change_audit.sql:32-36` (policy اصلی با `TO anon, authenticated`)
  - `supabase/migrations/supabase_migration_zz_security_hardening_final.sql:178-180` (`CREATE POLICY IF NOT EXISTS ... TO newray_app`)
- **تأیید**: `supabase/schema_full.sql:5384` نشان می‌دهد policy فعلی `TO anon, authenticated` است (نه `TO newray_app`). چون `IF NOT EXISTS` در Postgres اگر policy هم‌نام وجود داشته باشد هیچ‌کاری نمی‌کند، policy جدید ساخته نشده.
- **تأثیر فعلی**: trigger `audit_data_change()` با `SECURITY DEFINER` و مالک postgres اجرا می‌شود → RLS را bypass می‌کند → INSERT به `data_change_audit` موفق. پس **مشکل ثبت رکوردها نیست**. اما اگر مالک function به newray_app تغییر یابد، یا اگر کاربر مستقیماً POST `/rest/v1/data_change_audit` بزند (که در `ALLOWED_TABLES` هست و در `ADMIN_WRITE_TABLES` نیست)، INSERT با 42501 (RLS) رد می‌شود و در 500 پنهان می‌شود (E1).
- **راه‌حل پیشنهادی**: در migration، به‌جای `CREATE POLICY IF NOT EXISTS`، `DROP POLICY IF EXISTS data_change_audit_insert_open` را قبلش بزن و دوباره بساز:
  ```sql
  DROP POLICY IF EXISTS data_change_audit_insert_open ON public.data_change_audit;
  DROP POLICY IF EXISTS data_change_audit_select_open ON public.data_change_audit;
  CREATE POLICY data_change_audit_insert_open ON public.data_change_audit
    FOR INSERT TO newray_app WITH CHECK (true);
  ```

### E6 — ناسازگاری app_is_admin() با app_current_user_is_admin() (کم)
- **مکان**: 
  - `supabase/migrations/supabase_migration_rls_per_user.sql:22-31` (`app_is_admin()` — شامل 'مدیر سیستم' نیست)
  - `supabase/migrations/supabase_migration_zz_security_hardening_final.sql:52-58` (`app_current_user_is_admin()` — شامل 'مدیر سیستم' است)
- **تأثیر**: policy `messages_participant` از `app_is_admin()` استفاده می‌کند. اگر admin با role='مدیر سیستم' بخواهد پیام بفرستد، policy `WITH CHECK` رد می‌کند (چون app_is_admin false برمی‌گرداند) و INSERT با RLS violation شکست می‌خورد → در 500 پنهان (E1). برعکس، برای ۴ جدول per-user که از `app_current_user_is_admin()` استفاده می‌کنند، admin با role فارسی مشکلی ندارد.
- **تأیید نقش فارسی در JS**: `utils/userRoles.ts:2` و `scripts/lib/admin-role.mjs:2` هر دو شامل 'مدیر سیستم' هستند. پس ناسازگاری فقط در SQL functions است.
- **راه‌حل پیشنهادی**: `app_is_admin()` را به شکل `app_current_user_is_admin()` بازنویسی کن:
  ```sql
  CREATE OR REPLACE FUNCTION public.app_is_admin()
  RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
    SELECT public.app_current_user_is_admin();
  $$;
  ```
  یا حداقل 'مدیر سیستم' را به IN list اضافه کن.

## ۴) مشکلات احتمالی (نیازمند تست تجربی)

1. **Audit trigger روی جدول بدون `id`**: لیست ۲۷ جدولی که trigger دارند (`sql_data_change_audit.sql:77-84`) را با `\d <table>` در psql بررسی کن که همگی ستون `id` داشته باشند. اگر جدولی `id` نداشته باشد، trigger در INSERT/UPDATE/DELETE شکست می‌خورد و parent operation rollback می‌شود. (احتمالاً همه دارند چون schema یکدست UUID PK است.)
2. **تطبیق UUID text در policy**: `user_id::text = current_setting('app.user_id', true)` — اگر `set_config` با UUID uppercase فراخوانی شود و `user_id::text` lowercase برگرداند، تطبیق شکست می‌خورد. تست: `SELECT set_config('app.user_id', 'ABC12345-...', true); SELECT current_setting('app.user_id', true);` — باید همان uppercase برگرداند. سپس `SELECT 'abc12345-...'::uuid::text;` — باید lowercase برگرداند. پس اگر session.userId uppercase باشد، mismatch رخ می‌دهد. اما UUID‌های Postgres همیشه lowercase هستن پس مشکل نیست.
3. **اگر `LOCAL_API_JWT_SECRET` ست نشود**: `SESSION.enabled = false`، `SESSION.requireSession = false`. در این حالت `signSession` خطا می‌دهد (line 26). لاگین با `if (SESSION.enabled)` چک می‌شود (line 728) و اگر false باشد، توکن صادر نمی‌شود. فرانت‌اند در `loginWithPassword` (auth.ts:79-81) خطا می‌دهد «سرور نشست امن برنگرداند». پس کاربر اصلاً لاگین نمی‌شود. این حالت اگر سعی کنی بدون JWT secret از API محلی استفاده کنی رخ می‌دهد.
4. **cache staleness در `getJsonColumns`**: `local-api-server.mjs:375-388` یک `Map` cache دارد که در startup پر می‌شود. اگر schema بعداً تغییر کند (ADD COLUMN jsonb)، cache stale می‌شود و INSERT با cast اشتباه شکست می‌خورد. راه‌حل: invalidate cache در schema migration. (احتمالاً در عمل مشکل نیست چون schema ثابت است.)
5. **`fetchNextTrackingCode` fallback رندوم**: `services/trackingCodes.ts:93,96` اگر RPC fail شود، `prefix + Math.floor(Math.random()*9000+1000)` برمی‌گرداند. این ممکن است در concurrent submissions به collision منجر شود. اما tracking_code معمولاً UNIQUE نیست در schema (NO UNIQUE constraint روی work_orders.tracking_code)، پس مشکل نیست.

## ۵) توصیه‌های اصلاحی (با اولویت)

### P0 (بحرانی — همین امروز)
1. **E2 — اجرای migration فوری**: `UPDATE app_users SET is_default_password = false WHERE password_hash IS NOT NULL;` (یا معادل منطقی). این کاربران موجود را از حالت default خارج می‌کند. فقط admin تازه-seed شده با admin/admin باید `true` بماند. **بدون این، همه کاربران موجود قفل می‌شوند.**
2. **E1 — بازگرداندن پیام خطای واقعی به کلاینت**: در `local-api-server.mjs:1194-1200` برای خطاهای شناخته‌شده Postgres (sqlState-based) status 400 و پیام فارسی مناسب برگردان. حداقل `e.code`، `e.constraint`، `e.column` را در response بگذار (بدون نشت SQL).
3. **E3 — اصلاح WorkOrders.tsx:560**: `throw new Error(dbError?.message || 'خطا در ذخیره دستور کار در دیتابیس.');`

### P1 (بالا — این هفته)
4. **E4 — اصلاح formatDbError regex**: `500|Internal Server Error` را از regex حذف کن.
5. **E5 — اصلاح policy data_change_audit**: `DROP POLICY IF EXISTS` قبل از `CREATE POLICY IF NOT EXISTS`.
6. **E6 — هم‌سازی app_is_admin() با app_current_user_is_admin()**.
7. **بهبود AppContext.tsx**: هنگام `validateSession()`، اگر `valid.isDefaultPassword === true`، کاربر را به /change-password هدایت کن (حتی اگر cachedUser موجود باشد). اکنون این چک وجود ندارد.
8. **بهبود entityFormRuntime.ts:82**: به‌جای `throw new Error('validation_failed')`، `throw new Error('اعتبارسنجی فرم ناموفق بود؛ فیلدهای الزامی را بررسی کنید.')` — چون alert قبلاً فیلد را مشخص کرده، پیام دوم فقط تأیید است.

### P2 (متوسط — ماه اول)
9. **افزودن `FORCE ROW LEVEL SECURITY` به جداول حساس دیگر**: `app_users`, `messages`, `system_logs`, `data_change_audit` (طبق توصیه D4 در worklog).
10. **unit test برای RLS**: تست INSERT/SELECT/UPDATE/DELETE به‌عنوان newray_app با session.user_id واقعی برای هر ۴ جدول per-user.
11. **smoke test با کاربر non-admin**: `scripts/smoke-test-api.mjs` فقط با admin/admin تست می‌کند. یک test suite با کاربر عادی اضافه کن که INSERT روی personal_notes و cartable_item_reads را verify کند.
12. **schema_migrations tracking table** (D10) — برای جلوگیری از re-run migration‌ها و drift.

## ۶) پاسخ صریح: آیا اصلاحات دیروز باعث side-effect شده‌اند؟

**بله**، از طریق دو مکانیسم:

1. **گیت `mustChangePassword` (CRIT-5)** در `local-api-server.mjs:1113-1120` اکنون همه writes را برای نشست‌های `mcp=true` مسدود می‌کند. چون `app_users.is_default_password` از ابتدا با `DEFAULT true` تعریف شده (`schema_full.sql:714`)، تمام کاربران موجود هنگام ADD COLUMN به `true` backfill شده‌اند. قبل از دیروز این فقط یک flag اطلاعاتی بود (frontend در Login.tsx آن را چک می‌کرد و اگر true بود، صفحه تغییر رمز نشان می‌داد). دیروز، gate سمت سرور اضافه شد که آن flag را به block تبدیل کرد. **اگر کاربران پسوردشان را تغییر نداده باشند، اکنون قفل هستند.**

2. **پنهان‌سازی پیام خطا (CRIT-7/error masking)** در `local-api-server.mjs:1194-1200` همه خطاهای SQL را به «خطای داخلی سرور رخ داد.» تبدیل می‌کند. این مکانیزم خودش رکورد‌ها را مسدود نمی‌کند، اما **شدت مشکل را به‌شدت افزایش می‌دهد**: اگر RLS، FK، NOT NULL یا هر دلیل دیگری INSERT را رد کند، کاربر پیام عمومی می‌بیند و نمی‌داند چرا. قبل از دیروز، احتمالاً پیام خطای واقعی Postgres به کلاینت می‌رسید (طبق SUPABASE/PostgREST behavior) و کاربر می‌دانست «null value in column X violates not-null constraint» و می‌توانست آن را fix کند.

**اصلاحات دیروز که side-effect نداشته‌اند**:
- `FORCE ROW LEVEL SECURITY` روی ۴ جدول per-user: درست کار می‌کند چون `enforcePerUserWrite` و `queryWithSession` با هم coordinate می‌کنند.
- `perUserScopeSql` / `enforcePerUserWrite` / `stripPerUserColumnFromPatch`: درست پیاده‌سازی شده‌اند.
- `audit_data_change()` trigger refactor: `SECURITY DEFINER` با مالک postgres RLS را bypass می‌کند، trigger کار می‌کند.
- session revoke / logout: با write path ارتباطی ندارد.

**نتیجه نهایی**: مشکل «ثبت رکوردها صورت نمی‌گیره» احتمالاً **ترکیبی از E1 + E2** است. کاربران با `is_default_password=true` (که اکثر کاربران موجود هستند) اکنون gate شده‌اند (E2). وقتی سعی می‌کنند ثبت کنند، 403 می‌گیرند با پیام «برای ادامه، ابتدا رمز عبور خود را تغییر دهید.» — ولی اگر از قبل cachedUser داشته باشند و در app باشند، پیام به‌صورت `alert('خطا: برای ادامه، ابتدا رمز عبور خود را تغییر دهید.')` نشان داده می‌شود. یا اگر خطای دیگری (مثلاً RLS، FK) رخ دهد، پیام «خطای داخلی سرور رخ داد.» می‌بینند (E1) و نمی‌دانند چرا. **P0 #1 (backfill is_default_password) و P0 #2 (بازگرداندن پیام خطا) این مشکل را resolve می‌کنند.**

Stage Summary:
- اصلاحات دیروز (FORCE RLS، per-user scope، mustChangePassword، error masking) از نظر امنیتی درست پیاده شده‌اند، اما **دو side-effect بحرانی** دارند:
  1. gate `mustChangePassword` اکنون تمام writes را برای کاربران با `is_default_password=true` مسدود می‌کند. چون این ستون با `DEFAULT true` به جدول اضافه شده، اکثر کاربران موجود قفل شده‌اند.
  2. error masking باعث می‌شود کاربر پیام واقعی خطا را نبیند و فقط «خطای داخلی سرور» را گزارش دهد.
- ۶ مشکل قطعی شناسایی شد (E1-E6) با شاهد فایل/خط و راه‌حل.
- هیچ کدی نوشته/تغییر داده نشد — فقط تحلیل.
- **توصیه فوری**: اجرای `UPDATE app_users SET is_default_password = false WHERE password_hash IS NOT NULL;` و اصلاح `local-api-server.mjs:1194-1200` برای بازگرداندن sqlState/پیام واقعی.
- فایل‌های کلیدی بررسی‌شده: `local-api-server.mjs` (1231 خط)، `db-session.mjs`، `zz_security_hardening_final.sql`، `sql_data_change_audit.sql`، `rls_per_user.sql`، `newray_app_rls.sql`، `apiClient.ts`، `lib/rayApi/client.ts`، `utils/formatDbError.ts`، `utils/validateDynamicForm.ts`، `services/{dynamicReports,entityFormRuntime,processFormDefinitions,trackingCodes,messaging,cartableReads,auth}.ts`، `pages/{auth/Login,maintenance/WorkOrders,supply/PartRequests,engineering/Projects,hr/Missions,workflow/Notes}.tsx`، `components/{Layout,DynamicFormRenderer}.tsx`، `contexts/AppContext.tsx`، `schema_full.sql`.

---
Task ID: PHASE2-FIX
Agent: coordinator (implementation phase 2)
Task: اصلاحات عمیق‌تر بر اساس بررسی ۵ ساب‌اجنت (D1-D5) — ریشه‌یابی مشکل ثبت رکوردها + بهبود امنیت/کارایی/UX + مستندسازی چالش‌ها

Work Log:
- D2 (ریشه‌یابی): اصلاح E1 — error handling هوشمند در local-api-server (خطاهای Postgres با پیام فارسی مفید)
- D2 (ریشه‌یابی): اصلاح E2 — منطق mustChangePassword هوشمندتر (فقط برای رمز واقعاً پیش‌فرض)
- D2: اصلاح E5 — DROP POLICY IF EXISTS قبل از CREATE در data_change_audit
- D2: migration backfill — is_default_password=false برای کاربران غیر-admin با bcrypt hash
- D3 (امنیت): اصلاح D3-1 — migration جدید zz_exec_read_only_hardening (blocklist, statement_timeout, REVOKE anon)
- D1 (موتور داینامیک): اصلاح D1-3 — حذف select('*') از fetchSelectOptionsFromTable + حذف app_users از SELECT_OPTIONS_TABLES
- D4 (کارایی): حذف splash delay مصنوعی 1.8-2.8s → 500ms
- D4: اصلاح manualChunks در vite.config.ts (باگ /xlsx/، chunks جدید، modulePreload polyfill false)
- D4: توقف useNoteReminders polling در tab مخفی
- مستندسازی: docs/CHALLENGES_AND_KNOWN_ISSUES.md (۳۵ چالش با اولویت P0-P3)
- مستندسازی: .cursor/rules/dynamic-engine-challenges.mdc (rule ویژه موتور داینامیک)
- بروزرسانی DEPLOY_FIXES.md با اصلاحات فاز ۲
- بازسازی NewRay.zip با تمام اصلاحات

Stage Summary:
- مشکل «ثبت رکوردها انجام نمی‌شود» ریشه‌یابی و اصلاح شد (E1 + E2)
- ۸ اصلاح کلیدی اعمال شد (۵ بحرانی + ۳ کارایی)
- ۱۰ rule فعاله در .cursor/rules/ (۹ قبلی + ۱ جدید dynamic-engine-challenges)
- مستندات چالش‌ها برای Cursor آماده شد (۳۵ مورد اولویت‌بندی شده)
- نقشه راه ۵ فازه برای Cursor پیشنهاد شد
- NewRay.zip بازسازی شد (1.7MB، شامل تمام اصلاحات + مستندات + rules)
