insert into permissions(id, name_ar) values
 ('orders.view','عرض الطلبات'),('orders.update','تحديث حالة الطلبات'),('orders.export','تصدير الطلبات'),
 ('products.view','عرض المنتجات'),('products.edit','تعديل المنتجات والمحتوى'),('prices.edit','تعديل الأسعار'),
 ('inventory.view','عرض المخزون'),('inventory.adjust','تعديل المخزون'),
 ('customers.view','عرض العملاء'),('finance.view','البيانات المالية والتكاليف'),
 ('promotions.edit','إدارة العروض والأكواد'),('content.edit','إدارة محتوى الموقع'),
 ('staff.manage','إدارة الموظفين والصلاحيات'),('audit.view','سجل النشاط'),('settings.manage','الإعدادات');
insert into roles(id, name_ar, name_en) values
 ('owner','مالك الموقع','Owner'),('manager','مدير عام','General manager'),('sales','مسؤول المبيعات','Sales'),
 ('fulfillment','مسؤول تجهيز الطلبات','Fulfillment'),('inventory','مسؤول المخزون','Inventory'),
 ('marketing','مسؤول التسويق','Marketing'),('support','خدمة العملاء','Customer service'),('content','مسؤول المحتوى','Content');
insert into role_permissions(role_id, perm_id)
select r, p from (values
 ('manager','orders.view'),('manager','orders.update'),('manager','orders.export'),('manager','products.view'),('manager','products.edit'),('manager','prices.edit'),
 ('manager','inventory.view'),('manager','inventory.adjust'),('manager','customers.view'),('manager','finance.view'),('manager','promotions.edit'),('manager','content.edit'),('manager','audit.view'),
 ('sales','orders.view'),('sales','orders.update'),('sales','customers.view'),('sales','products.view'),
 ('fulfillment','orders.view'),('fulfillment','orders.update'),('fulfillment','products.view'),('fulfillment','inventory.view'),
 ('inventory','inventory.view'),('inventory','inventory.adjust'),('inventory','products.view'),
 ('marketing','products.view'),('marketing','promotions.edit'),('marketing','content.edit'),
 ('support','orders.view'),('support','customers.view'),('support','products.view'),
 ('content','products.view'),('content','products.edit'),('content','content.edit')
) v(r, p);
insert into settings(key, value) values ('inventory', '{"restock_on_return": true}'),
 ('abandoned_cart', '{"enabled": false, "delays_hours": [1, 24, 48], "max_reminders": 3}');
