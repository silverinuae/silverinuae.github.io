-- 010: الشكاوى وطلبات الاسترجاع والاستبدال (رقم مرجعي + متابعة الحالة + إدارة من اللوحة)
create table if not exists tickets (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null,
  kind text not null check (kind in ('complaint','return','exchange','inquiry')),
  status text not null default 'new' check (status in ('new','in_review','awaiting_customer','resolved','rejected')),
  name text not null, phone text not null, email text, order_no text,
  message text not null, lang text not null default 'ar',
  staff_note text, customer_note text,
  ip_hash text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), resolved_at timestamptz
);
create index if not exists tickets_created on tickets(created_at desc);
alter table tickets enable row level security;
drop policy if exists staff_read_tickets on tickets;
create policy staff_read_tickets on tickets for select using (has_perm('orders.view'));
revoke all on tickets from public, anon, authenticated;
grant select on tickets to authenticated;

create or replace function gen_ticket_ref(p_kind text) returns text language plpgsql as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; s text := ''; i int;
begin
  for i in 1..5 loop s := s || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
  return (case p_kind when 'complaint' then 'CMP' when 'inquiry' then 'INQ' else 'RTN' end) || '-' || to_char(now() at time zone 'Asia/Dubai', 'YYMMDD') || '-' || s;
end $$;

-- يُستدعى من الخادم فقط (service_role)
create or replace function create_ticket(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare r text; tries int := 0; recent int;
begin
  select count(*) into recent from tickets where ip_hash = p->>'ip_hash' and created_at > now() - interval '1 hour';
  if recent >= 5 then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  loop
    r := gen_ticket_ref(p->>'kind'); tries := tries + 1;
    exit when not exists (select 1 from tickets where ref = r) or tries > 5;
  end loop;
  insert into tickets(ref, kind, name, phone, email, order_no, message, lang, ip_hash)
  values (r, p->>'kind', p->>'name', p->>'phone', nullif(p->>'email',''), nullif(p->>'order_no',''), p->>'message', coalesce(p->>'lang','ar'), p->>'ip_hash');
  return jsonb_build_object('ok', true, 'ref', r);
end $$;

-- متابعة الحالة: لازم الرقم المرجعي + رقم الجوال نفسه (عشان ما حد يشوف شكوى غيره)
create or replace function ticket_status(p_ref text, p_phone text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'ref', ref, 'kind', kind, 'status', status, 'note', customer_note, 'created_at', created_at, 'updated_at', updated_at)
    from tickets where ref = upper(trim(p_ref)) and phone = p_phone), jsonb_build_object('ok', false, 'error', 'not_found'));
$$;

create or replace function set_ticket_status(p_id uuid, p_status text, p_staff_note text, p_customer_note text) returns void language plpgsql security definer set search_path = public as $$
declare b tickets;
begin
  perform require_perm('orders.update');
  if p_status not in ('new','in_review','awaiting_customer','resolved','rejected') then raise exception 'bad_status' using errcode = 'P0001'; end if;
  select * into b from tickets where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  update tickets set status = p_status, staff_note = coalesce(p_staff_note, staff_note), customer_note = coalesce(p_customer_note, customer_note),
    updated_at = now(), resolved_at = case when p_status in ('resolved','rejected') then now() else null end where id = p_id;
  perform log_audit('ticket.status', 'ticket', p_id::text, jsonb_build_object('status', b.status), jsonb_build_object('status', p_status));
end $$;

revoke execute on function create_ticket(jsonb), ticket_status(text, text), gen_ticket_ref(text) from public, anon, authenticated;
grant execute on function create_ticket(jsonb), ticket_status(text, text) to service_role;
revoke execute on function set_ticket_status(uuid, text, text, text) from public, anon;
grant execute on function set_ticket_status(uuid, text, text, text) to authenticated;

-- متابعة حالة الطلب من الموقع: رقم الطلب + نفس رقم الجوال (بدون أي بيانات شخصية في الرد)
create or replace function order_public_status(p_no text, p_phone text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'order_no', order_no, 'status', status, 'updated_at', updated_at)
    from orders where order_no = upper(trim(p_no)) and phone = p_phone and not is_test), jsonb_build_object('ok', false, 'error', 'not_found'));
$$;
revoke execute on function order_public_status(text, text) from public, anon, authenticated;
grant execute on function order_public_status(text, text) to service_role;
