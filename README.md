# NWTNews

เว็บข่าวต่างประเทศ NWT WORLD (static HTML + Supabase) และระบบข่าวอัตโนมัติ

| โฟลเดอร์ | คืออะไร |
|---|---|
| `site/` | ตัวเว็บ (จาก Netlify deploy zip เดิม) Netlify เผยแพร่โฟลเดอร์นี้ตาม `netlify.toml` |
| `supabase/05-pipeline.sql` | ตาราง/คอลัมน์เพิ่มสำหรับระบบอัตโนมัติ |
| `pipeline/` | ดึง RSS → Claude Haiku 5.5 เขียนใหม่เป็นไทย → การ์ดภาพ → Supabase → FB/IG/X |
| `.github/workflows/news-pipeline.yml` | ตั้งเวลารันวันละ 2 รอบ (07:00 และ 17:00 เวลาไทย) |

## ตั้งค่าครั้งแรก

1. **Supabase**: SQL Editor รัน `site/setup/01-schema.sql` → สร้างบัญชีใน Authentication → แก้อีเมลแล้วรัน `site/setup/03-promote-admin.sql` → รัน `supabase/05-pipeline.sql`
2. **เว็บ**: ใส่ Project URL และ anon/publishable key ใน `site/config.js` (ห้ามใส่ service_role key)
3. **Netlify**: Project configuration → Developer settings → Continuous deployment → Repository → Link repository → เลือก repo นี้ branch `main` (ระบบอ่าน `netlify.toml` เอง) แล้วเปลี่ยนชื่อที่ Project overview → Customize → Manage project name and cover image → `nwtnews`
4. **GitHub → Settings → Secrets and variables → Actions**
   - Secrets: `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - โซเชียล (ใส่เฉพาะที่ต้องการ): `FB_PAGE_ID`, `FB_PAGE_TOKEN`, `IG_USER_ID`, `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`
   - Variables (ไม่บังคับ): `SITE_URL` (เช่น `https://nwtnews.netlify.app`), `DAILY_LIMIT` (ค่าเริ่มต้น 10), `PER_RUN_LIMIT` (5), `MODEL` (`claude-haiku-5-5`)
5. ทดสอบ: Actions → News pipeline → Run workflow → ติ๊ก dry run แล้วดาวน์โหลดผลใน Artifacts

## ปุ่มหยุด (kill switch)

- **ถอดข่าวทีละเรื่อง**: เข้า `/admin/` แก้บทความแล้วบันทึกเป็นฉบับร่าง ข่าวที่เป็นร่างจะไม่ถูกโพสต์โซเชียลในรอบถัดไป
- **หยุดทั้งระบบ**: ตั้ง Variable `PIPELINE_ENABLED` = `false`
- **หยุดเฉพาะโซเชียล**: ตั้ง Variable `SOCIAL_ENABLED` = `false`

ข่าวเกี่ยวกับการเสียชีวิต หรือมีข้อมูลที่ยังไม่ยืนยัน ระบบจะเก็บเป็นร่าง (`hold_reason`) ให้ตรวจใน `/admin/` ก่อน
ทุกรอบบันทึกไว้ในตาราง `pipeline_runs` และการโพสต์โซเชียลใน `social_posts` (หนึ่งบทความโพสต์ได้ครั้งเดียวต่อแพลตฟอร์ม)
