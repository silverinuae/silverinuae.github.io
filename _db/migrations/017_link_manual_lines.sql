-- ربط بنود فاتورتين يدويتين (مكتوبة باليد) بمنتجاتها عشان تنخصم من المخزون — بموافقة المالك (12 ديسمبر)
-- SLV-261211-ZN6A: «عرض العود الفاخر …» ← العرض b-oud
-- SLV-261211-7BFS: «عود دهن العود المعتق» ← المنتج oud-dahn
-- يلمس بس البنود اللي نصها يطابق المتوقع، ويخصم المخزون مرة وحدة لو الفاتورة نشطة. تشغيله مرة ثانية ما يغيّر شي.
do $$
declare o orders; ln jsonb; nl jsonb; v_inv jsonb; v_items jsonb; k text; q numeric; changed boolean;
begin
  for o in select * from orders where order_no in ('SLV-261211-ZN6A', 'SLV-261211-7BFS') and kind = 'manual' for update loop
    v_inv := '[]'; v_items := '[]'; changed := false;
    for ln in select * from jsonb_array_elements(coalesce(o.pricing->'inv', '[]')) loop
      nl := ln;
      if nullif(ln->>'pid', '') is null then
        k := translate(regexp_replace(coalesce(ln->>'d', ''), '[ً-ٰٟـ[:space:][:punct:]+]', '', 'g'), 'أإآٱىة', 'ااااي' || 'ه');
        if o.order_no = 'SLV-261211-ZN6A' and position('عرضالعودالفاخر' in k) > 0 then
          nl := ln || '{"pid":"b-oud","b":true}'; changed := true;
        elsif o.order_no = 'SLV-261211-7BFS' and k = 'عوددهنالعودالمعتق' then
          nl := ln || '{"pid":"oud-dahn"}'; changed := true;
        end if;
      end if;
      v_inv := v_inv || jsonb_build_array(nl);
      q := coalesce(nullif(nl->>'q', '')::numeric, 0);
      if nullif(nl->>'pid', '') is not null and q > 0 and q = trunc(q) then
        v_items := v_items || jsonb_build_array(jsonb_build_object('id', nl->>'pid', 'opt', coalesce(nl->>'opt', ''), 'qty', q::int,
                   'bundle', coalesce((nl->>'b')::boolean, false)));
      end if;
    end loop;
    if not changed then raise notice '017: % nothing to link', o.order_no; continue; end if;
    if o.stock_out then perform stock_move(o.id, 'invoice_edit', 1, 0); end if;
    update orders set pricing = jsonb_set(pricing, '{inv}', v_inv), items = v_items, stock_out = false, updated_at = now() where id = o.id returning * into o;
    if inv_active(o.status) and jsonb_array_length(v_items) > 0 then
      perform stock_move(o.id, 'manual_invoice', -1, 0);
      update orders set stock_out = true where id = o.id returning * into o;
    end if;
    update invoices set snapshot = invoice_snapshot(o) where order_id = o.id;
    perform log_audit('invoice.link_lines', 'order', o.id::text, null, jsonb_build_object('order_no', o.order_no, 'items', v_items));
    raise notice '017: % linked %', o.order_no, v_items;
  end loop;
end $$;
