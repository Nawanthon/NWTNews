-- NWT WORLD: ลบบทความตัวอย่าง (AI ช่วยร่าง) ออกจากฐานข้อมูล
-- ลบเฉพาะแถวที่ is_seed = TRUE เท่านั้น บทความที่บรรณาธิการเขียนเอง (is_seed = FALSE) จะไม่ถูกแตะ
-- ถ้าเพิ่งตั้ง Supabase ใหม่และยังไม่เคยรัน seed เดิม คำสั่งนี้จะไม่ลบอะไรเลย
DELETE FROM public.articles WHERE is_seed = TRUE;
