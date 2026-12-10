-- ===== لوحة الإدارة: التحقق الثنائي إلزامي + إدارة الموظفين + التصدير + الملاحظات والدفع =====

-- 1) الصلاحيات ما تشتغل إلا بعد التحقق الثنائي (aal2): لو انسرقت كلمة السر لوحدها ما تفتح شي
create or replace function has_perm(p text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt()->>'aal', '') = 'aal2' and exists (
    select 1 from staff s
    where s.id = auth.uid() and s.active
      and not (p = any(s.denied_perms))
      and (s.role_id = 'owner'
           or p = any(s.extra_perms)
           or exists (select 1 from role_permissions rp where rp.role_id = s.role_id and rp.perm_id = p))
  );
$$;

-- 2) من أنا؟ (اللوحة تعرض الأقسام حسب صلاحياتي — والقاعدة تتحقق بنفسها في كل عملية)
create or replace function my_access() returns jsonb language sql stable security definer set search_path = public as $$
  select case when s.id is null then jsonb_build_object('staff', false)
  else jsonb_build_object(
    'staff', true, 'active', s.active, 'name', s.name, 'role', s.role_id,
    'role_name', (select jsonb_build_object('ar', r.name_ar, 'en', r.name_en) from roles r where r.id = s.role_id),
    'mfa', coalesce(auth.jwt()->>'aal', '') = 'aal2',
    'perms', case when s.active and coalesce(auth.jwt()->>'aal', '') = 'aal2' then
      (select coalesce(jsonb_agg(p.id order by p.id), '[]') from permissions p where has_perm(p.id)) else '[]'::jsonb end)
  end
  from (select auth.uid() uid) me left join staff s on s.id = me.uid;
$$;

-- 3) إدارة الموظفين (إنشاء حساب الدخول نفسه يتم من الخادم؛ هنا الربط بالدور والصلاحيات)
create or replace function upsert_staff(p_id uuid, p_name text, p_email text, p_role text, p_active boolean default true,
                                        p_extra text[] default '{}', p_denied text[] default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare b staff; a staff; owners int; me_owner boolean;
begin
  perform require_perm('staff.manage');
  me_owner := exists (select 1 from staff where id = auth.uid() and role_id = 'owner' and active);
  if p_role = 'owner' and not me_owner then raise exception 'only_owner_can_grant_owner' using errcode = 'P0001'; end if;
  if not exists (select 1 from roles where id = p_role) then raise exception 'bad_role' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(p_extra || p_denied) x where x not in (select id from permissions)) then raise exception 'bad_perm' using errcode = 'P0001'; end if;
  select * into b from staff where id = p_id for update;
  if found and b.role_id = 'owner' and not me_owner then raise exception 'only_owner_can_edit_owner' using errcode = 'P0001'; end if;
  insert into staff(id, name, email, role_id, active, extra_perms, denied_perms)
    values (p_id, trim(p_name), lower(trim(p_email)), p_role, p_active, p_extra, p_denied)
  on conflict (id) do update set name = excluded.name, email = coalesce(excluded.email, staff.email), role_id = excluded.role_id,
    active = excluded.active, extra_perms = excluded.extra_perms, denied_perms = excluded.denied_perms
  returning * into a;
  select count(*) into owners from staff where role_id = 'owner' and active;
  if owners = 0 then raise exception 'last_owner' using errcode = 'P0001'; end if;   -- لازم يبقى مالك واحد على الأقل
  perform log_audit(case when b.id is null then 'staff.create' else 'staff.update' end, 'staff', p_id::text, to_jsonb(b), to_jsonb(a));
  return to_jsonb(a);
end $$;

-- 4) تصدير الطلبات (صلاحية مستقلة + يتسجل في السجل)
create or replace function export_orders(p_from timestamptz, p_to timestamptz) returns setof orders
language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('orders.export');
  perform log_audit('orders.export', 'order', null, null, jsonb_build_object('from', p_from, 'to', p_to));
  return query select * from orders where created_at >= p_from and created_at < p_to order by created_at;
end $$;

-- 5) ملاحظة داخلية على الطلب
create or replace function add_order_note(p_order uuid, p_note text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('orders.update');
  if coalesce(trim(p_note), '') = '' then raise exception 'note_required' using errcode = 'P0001'; end if;
  if not exists (select 1 from orders where id = p_order) then raise exception 'not_found'; end if;
  insert into order_events(order_id, kind, name, staff_id, note) values (p_order, 'note', 'note', auth.uid(), left(trim(p_note), 1000));
  perform log_audit('order.note', 'order', p_order::text, null, jsonb_build_object('note', left(trim(p_note), 200)));
end $$;

-- 6) حالة الدفع
create or replace function set_payment_status(p_order uuid, p_status text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform require_perm('orders.update');
  if p_status not in ('unpaid','paid','refunded') then raise exception 'bad_payment_status' using errcode = 'P0001'; end if;
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  if o.payment_status = p_status then return jsonb_build_object('payment_status', p_status, 'unchanged', true); end if;
  update orders set payment_status = p_status, updated_at = now() where id = p_order;
  insert into order_events(order_id, kind, name, staff_id) values (p_order, 'payment', 'payment:' || p_status, auth.uid());
  perform log_audit('order.payment', 'order', p_order::text, jsonb_build_object('payment_status', o.payment_status), jsonb_build_object('payment_status', p_status));
  return jsonb_build_object('payment_status', p_status);
end $$;

-- 7) حد التنبيه للمخزون
create or replace function set_low_threshold(p_sku text, p_n int) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('inventory.adjust');
  if p_n < 0 then raise exception 'bad_value' using errcode = 'P0001'; end if;
  update stock_items set low_threshold = p_n, updated_at = now() where sku = p_sku;
  if not found then raise exception 'not_found'; end if;
  perform log_audit('stock.threshold', 'stock', p_sku, null, jsonb_build_object('low_threshold', p_n));
end $$;

-- الصلاحيات على الدوال الجديدة (للموظف المسجل فقط، وكل دالة تتحقق بنفسها)
revoke execute on function my_access(), upsert_staff(uuid,text,text,text,boolean,text[],text[]), export_orders(timestamptz,timestamptz),
  add_order_note(uuid,text), set_payment_status(uuid,text), set_low_threshold(text,int) from public, anon;
grant execute on function my_access(), upsert_staff(uuid,text,text,text,boolean,text[],text[]), export_orders(timestamptz,timestamptz),
  add_order_note(uuid,text), set_payment_status(uuid,text), set_low_threshold(text,int), allowed_next(order_status) to authenticated;
-- الخادم يحتاج يربط الموظف الجديد بعد إنشاء حسابه
grant execute on function has_perm(text) to authenticated;

-- 8) تسجيل إعادة تعيين كلمة السر/التحقق الثنائي (العملية نفسها يسويها الخادم)
create or replace function log_staff_reset(p_id uuid, p_password boolean, p_mfa boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_perm('staff.manage');
  perform log_audit('staff.reset', 'staff', p_id::text, null, jsonb_build_object('password', p_password, 'mfa', p_mfa));
end $$;
revoke execute on function log_staff_reset(uuid,boolean,boolean) from public, anon;
grant execute on function log_staff_reset(uuid,boolean,boolean) to authenticated;
