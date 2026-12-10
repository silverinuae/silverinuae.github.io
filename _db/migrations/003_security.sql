-- ===== أمان: كل الجداول مقفلة، والقراءة/الكتابة حسب الصلاحية من جهة القاعدة =====
alter table roles enable row level security;
alter table permissions enable row level security;
alter table role_permissions enable row level security;
alter table staff enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table product_options enable row level security;
alter table stock_items enable row level security;
alter table bundles enable row level security;
alter table bundle_items enable row level security;
alter table stock_ledger enable row level security;
alter table customers enable row level security;
alter table orders enable row level security;
alter table order_events enable row level security;
alter table settings enable row level security;
alter table audit_log enable row level security;

-- الكتالوج: قراءة للموظفين فقط (الموقع العام ما يقرأ القاعدة مباشرة؛ يقرأ من الصفحات المبنية والخادم)
create policy staff_read_catalog on products for select using (has_perm('products.view'));
create policy staff_read_options on product_options for select using (has_perm('products.view'));
create policy staff_read_cats on categories for select using (has_perm('products.view'));
create policy staff_read_bundles on bundles for select using (has_perm('products.view'));
create policy staff_read_bundle_items on bundle_items for select using (has_perm('products.view'));
create policy staff_read_stock on stock_items for select using (has_perm('inventory.view'));
create policy staff_read_ledger on stock_ledger for select using (has_perm('inventory.view'));
create policy staff_read_orders on orders for select using (has_perm('orders.view'));
create policy staff_read_order_events on order_events for select using (has_perm('orders.view'));
create policy staff_read_customers on customers for select using (has_perm('customers.view'));
create policy staff_read_audit on audit_log for select using (has_perm('audit.view'));
create policy staff_read_settings on settings for select using (has_perm('settings.manage'));
create policy staff_read_self on staff for select using (id = auth.uid() or has_perm('staff.manage'));
create policy staff_read_roles on roles for select using (auth.uid() is not null);
create policy staff_read_perms on permissions for select using (auth.uid() is not null);
create policy staff_read_role_perms on role_permissions for select using (auth.uid() is not null);
-- لا توجد سياسات insert/update/delete: كل التعديلات عبر الدوال المحمية أعلاه فقط

-- التكلفة ما تنقرأ إلا لمن عنده finance.view
-- العرض يشتغل بصلاحية المالك (عشان عمود التكلفة مقفول على الموظفين) ويفلتر بالصلاحية بنفسه
create or replace view products_admin as
  select id, slug, category_id, extra_categories, name_ar, name_en, price, compare_at_price,
         case when has_perm('finance.view') then cost end as cost, active, featured, sort, content, updated_at
  from products where has_perm('products.view');

-- إنشاء الطلب للخادم فقط
revoke execute on function create_order(jsonb) from public;
