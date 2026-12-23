-- تحديث ذاكرة الأعمدة عند واجهة القاعدة بعد إضافة blocked
notify pgrst, 'reload schema';
