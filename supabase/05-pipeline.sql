-- NWTNews: 05-pipeline.sql
-- รันใน Supabase SQL Editor หลังจาก site/setup/01-schema.sql
-- เพิ่มคอลัมน์และตารางที่ระบบข่าวอัตโนมัติ (pipeline/) ใช้ รันซ้ำได้ไม่เสียหาย
-- pipeline เขียนข้อมูลด้วย service_role key ที่เก็บใน GitHub Secrets เท่านั้น ห้ามใส่ key นี้ใน site/config.js

alter table public.articles add column if not exists source_url text;
alter table public.articles add column if not exists source_name text;
alter table public.articles add column if not exists origin text not null default 'editor'; -- 'editor' | 'pipeline'
alter table public.articles add column if not exists hold_reason text;  -- เหตุผลที่ระบบเก็บเป็นร่าง
alter table public.articles add column if not exists source_title text; -- พาดหัวต้นทาง ใช้เทียบกันข่าวซ้ำ
alter table public.articles add column if not exists social_text text;  -- ข้อความสำหรับโพสต์โซเชียล
create unique index if not exists articles_source_url_key on public.articles(source_url) where source_url is not null;

-- บันทึกการโพสต์โซเชียล 1 แถวต่อ 1 บทความต่อ 1 แพลตฟอร์ม กันโพสต์ซ้ำ
create table if not exists public.social_posts (
  id bigint generated always as identity primary key,
  article_id uuid not null references public.articles(id) on delete cascade,
  platform text not null check (platform in ('facebook','instagram','x')),
  status text not null default 'pending' check (status in ('pending','posted','failed')),
  external_id text,
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  posted_at timestamptz,
  unique (article_id, platform)
);

-- บันทึกทุกรอบที่ pipeline ทำงาน
create table if not exists public.pipeline_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running',
  log jsonb not null default '[]'::jsonb
);

-- ทั้งสองตารางเปิด RLS และไม่มี policy ให้ anon/authenticated จึงอ่านเขียนได้เฉพาะ service_role
alter table public.social_posts enable row level security;
alter table public.pipeline_runs enable row level security;

-- ให้บรรณาธิการที่ล็อกอิน /admin/ อ่าน log ได้
drop policy if exists "Editors read social posts" on public.social_posts;
create policy "Editors read social posts" on public.social_posts
for select to authenticated using (public.is_editor(auth.uid()));
drop policy if exists "Editors read pipeline runs" on public.pipeline_runs;
create policy "Editors read pipeline runs" on public.pipeline_runs
for select to authenticated using (public.is_editor(auth.uid()));
grant select on public.social_posts, public.pipeline_runs to authenticated;
