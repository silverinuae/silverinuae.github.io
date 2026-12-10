-- ===== الصلاحيات على مستوى Postgres (Supabase: anon / authenticated / service_role) =====
-- القاعدة: لا شيء مفتوح إلا اللي محدد هنا بالاسم.

-- 1) الدوال: نقفل الكل ثم نفتح دوال اللوحة للموظفين المسجلين فقط (وكل دالة تتحقق من الصلاحية بنفسها)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function has_perm(text) to authenticated;
grant execute on function set_order_status(uuid, order_status, text) to authenticated;
grant execute on function adjust_stock(text, int, text) to authenticated;
grant execute on function update_product(text, jsonb) to authenticated;
grant execute on function dashboard(timestamptz, timestamptz) to authenticated;
-- إنشاء الطلب: الخادم فقط
grant execute on function create_order(jsonb) to service_role;
grant usage on schema public to authenticated, service_role;

-- 2) الجداول: الزائر ما يقرأ شي. الموظف يقرأ حسب سياسات RLS. ما فيه كتابة مباشرة لأحد.
revoke all on all tables in schema public from public, anon, authenticated;
grant select on roles, permissions, role_permissions, staff, categories, product_options,
  stock_items, bundles, bundle_items, stock_ledger, customers, orders, order_events,
  settings, audit_log to authenticated;
-- المنتجات: كل الأعمدة ما عدا التكلفة (التكلفة من products_admin لمن عنده finance.view)
grant select (id, slug, category_id, extra_categories, name_ar, name_en, price, compare_at_price,
  active, featured, sort, content, updated_at) on products to authenticated;
grant select on products_admin to authenticated;

-- 3) أي جدول أو دالة تنضاف مستقبلاً تبدأ مقفولة
alter default privileges in schema public revoke all on tables from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
