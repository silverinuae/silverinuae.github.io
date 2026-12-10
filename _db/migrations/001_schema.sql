-- SILVERIN — قاعدة البيانات (المرحلة الأولى)
-- مصدر واحد للمنتجات والمخزون والطلبات والعملاء والصلاحيات وسجل النشاط

-- gen_random_uuid() مدمجة في Postgres 13+

-- ===== الصلاحيات =====
create table roles (
  id text primary key,               -- owner, manager, sales, fulfillment, inventory, marketing, support, content
  name_ar text not null, name_en text not null
);
create table permissions (
  id text primary key,               -- orders.view, prices.edit, ...
  name_ar text not null
);
create table role_permissions (
  role_id text references roles(id) on delete cascade,
  perm_id text references permissions(id) on delete cascade,
  primary key (role_id, perm_id)
);
create table staff (
  id uuid primary key,               -- = auth.users.id في Supabase
  name text not null,
  email text unique,
  role_id text not null references roles(id),
  extra_perms text[] not null default '{}',   -- صلاحيات إضافية فردية
  denied_perms text[] not null default '{}',  -- صلاحيات مسحوبة فردياً
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ===== المنتجات والمخزون =====
create table categories (
  id text primary key, name_ar text not null, name_en text not null, sort int not null default 0, active boolean not null default true
);
create table products (
  id text primary key,                -- oud-dahn ...
  slug text unique not null,
  category_id text references categories(id),
  extra_categories text[] not null default '{}',
  name_ar text not null, name_en text not null,
  price numeric(10,2) not null check (price >= 0),
  compare_at_price numeric(10,2),     -- السعر قبل الخصم (اختياري)
  cost numeric(10,2),                 -- التكلفة (للمدير فقط)
  active boolean not null default true,
  featured boolean not null default false,
  sort int not null default 0,
  content jsonb not null default '{}',  -- الوصف والنصوص والصور وSEO (عربي/إنجليزي)
  updated_at timestamptz not null default now()
);
create table product_options (        -- الروائح / الأوزان
  product_id text references products(id) on delete cascade,
  key text not null,                  -- Blossom / half / kilo
  name_ar text not null, name_en text not null,
  price numeric(10,2),                -- لو للخيار سعر مختلف (اللبان)
  active boolean not null default true,
  sort int not null default 0,
  primary key (product_id, key)
);
-- وحدة المخزون (SKU): منتج أو منتج+خيار
create table stock_items (
  sku text primary key,               -- oud-dahn | spray:Blossom | luban:kilo
  product_id text not null references products(id) on delete cascade,
  option_key text,
  on_hand int not null default 0,
  reserved int not null default 0 check (reserved >= 0),
  track boolean not null default false,  -- false = ما نمنع البيع لين تدخل الكميات
  low_threshold int not null default 5,
  updated_at timestamptz not null default now()
);
create table bundles (
  id text primary key, slug text unique not null,
  name_ar text not null, name_en text not null,
  price numeric(10,2) not null check (price >= 0),
  free_shipping boolean not null default false,
  active boolean not null default true,
  content jsonb not null default '{}'
);
create table bundle_items (            -- مكوّنات العرض (لخصم المخزون من المكوّنات بدون تكرار)
  bundle_id text references bundles(id) on delete cascade,
  product_id text references products(id),
  qty int not null default 1 check (qty > 0),
  primary key (bundle_id, product_id)
);
create table stock_ledger (
  id bigserial primary key,
  sku text not null references stock_items(sku),
  field text not null check (field in ('on_hand','reserved')),
  delta int not null,
  reason text not null,               -- order_reserve | order_confirm | order_cancel | order_return | manual
  order_id uuid,
  staff_id uuid,
  note text,
  created_at timestamptz not null default now()
);

-- ===== العملاء =====
create table customers (
  id uuid primary key default gen_random_uuid(),
  phone text unique not null,          -- بصيغة 9715xxxxxxxx
  name text,
  emirate text,
  marketing_consent boolean not null default false,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);

-- ===== الطلبات =====
create type order_status as enum ('new','pending','confirmed','preparing','ready','shipped','delivered','cancelled','returned');
create table orders (
  id uuid primary key default gen_random_uuid(),
  order_no text unique not null,
  idempotency_key text unique,
  status order_status not null default 'pending',
  source text not null default 'website',        -- website | whatsapp | manual
  customer_id uuid references customers(id),
  customer_name text not null,
  phone text not null,
  emirate text not null,
  address text not null,
  payment_method text not null,                   -- cod | bank | link
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','refunded')),
  items jsonb not null,                           -- [{id, opt, qty, bundle}]
  pricing jsonb not null,                         -- نتيجة محرك الأسعار على الخادم
  subtotal numeric(10,2) not null,
  discount numeric(10,2) not null default 0,
  shipping numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  code text,
  gift jsonb,
  utm jsonb,
  lang text not null default 'ar',
  customer_note text,
  staff_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_status_idx on orders(status, created_at desc);
create index orders_phone_idx on orders(phone);
-- كل أثر (حجز/خصم/إرجاع مخزون، حدث إعلاني...) يتنفذ مرة وحدة بس للطلب
create table order_events (
  id bigserial primary key,
  order_id uuid not null references orders(id) on delete cascade,
  kind text not null,                  -- status | effect
  name text not null,                  -- confirmed | effect:stock_deduct ...
  from_status order_status, to_status order_status,
  staff_id uuid, note text,
  created_at timestamptz not null default now()
);
create unique index order_effect_once on order_events(order_id, name) where kind = 'effect';

-- ===== الإعدادات وسجل النشاط =====
create table settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table audit_log (
  id bigserial primary key,
  staff_id uuid, action text not null, entity text not null, entity_id text,
  before jsonb, after jsonb,
  at timestamptz not null default now()
);
create index audit_at_idx on audit_log(at desc);
