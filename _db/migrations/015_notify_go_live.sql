-- 015: تشغيل إيميلات الإشعارات — الإشعارات القديمة (من فترة التجربة) ما تنرسل، ونرسل إيميل تجربة واحد
update notify_queue set status = 'sent', sent_at = now(), last_error = 'skipped_before_launch' where status = 'pending';
insert into notify_queue(kind, ref, payload) values ('system', 'email-test', jsonb_build_object('title', '✅ إشعارات متجر سيلفرين اشتغلت',
  'msg', 'هذا إيميل تجربة. من الحين بيوصلك إيميل هنا مع كل طلب جديد، وكل شكوى أو طلب استرجاع، ولما صنف يقرب يخلص من المخزون، وللسلات المتروكة.'));
