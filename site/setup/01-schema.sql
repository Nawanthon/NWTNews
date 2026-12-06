-- NWT WORLD: 01-schema.sql
-- Run this in a NEW Supabase project in SQL Editor.
-- NEVER add a service-role/secret key to frontend config.js.
create extension if not exists pgcrypto;

create table if not exists public.editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  kicker text not null default '',
  body text not null default '',
  category text not null default 'อื่น ๆ',
  region text not null default 'โลก',
  author text not null default 'NWT WORLD',
  cover_url text,
  cover_alt text,
  status text not null default 'draft' check (status in ('draft','published')),
  sources jsonb not null default '[]'::jsonb,
  read_time integer not null default 5 check (read_time between 1 and 60),
  feature boolean not null default false,
  is_seed boolean not null default false,
  palette text not null default 'ocean',
  tone text not null default 'ANALYSIS',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists articles_status_published_idx on public.articles(status,published_at desc);

-- Privilege check: set security definer and a fixed search_path.
create or replace function public.is_editor(subject_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select subject_user_id is not null
     and exists (select 1 from public.editors e where e.user_id = subject_user_id);
$$;
revoke all on function public.is_editor(uuid) from public;
grant execute on function public.is_editor(uuid) to authenticated;

create or replace function public.set_article_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now();return new;end;$$;
drop trigger if exists trigger_articles_updated on public.articles;
create trigger trigger_articles_updated before update on public.articles
for each row execute procedure public.set_article_updated_at();

alter table public.editors enable row level security;
alter table public.articles enable row level security;

-- RLS: editors can only read their own authorization row. Nobody can self-appoint.
drop policy if exists "Read own editor status" on public.editors;
create policy "Read own editor status" on public.editors
for select to authenticated using (auth.uid() = user_id);

-- Public readers can only see published stories; authorized editors can see drafts.
drop policy if exists "Read published articles" on public.articles;
create policy "Read published articles" on public.articles
for select to anon,authenticated
using (status = 'published' or public.is_editor(auth.uid()));

drop policy if exists "Editors insert articles" on public.articles;
create policy "Editors insert articles" on public.articles
for insert to authenticated with check (public.is_editor(auth.uid()));

drop policy if exists "Editors update articles" on public.articles;
create policy "Editors update articles" on public.articles
for update to authenticated using (public.is_editor(auth.uid()))
with check (public.is_editor(auth.uid()));

drop policy if exists "Editors delete articles" on public.articles;
create policy "Editors delete articles" on public.articles
for delete to authenticated using (public.is_editor(auth.uid()));

-- Enable the intended public reads and authenticated writes; RLS does the enforcement.
grant select on public.articles to anon,authenticated;
grant insert,update,delete on public.articles to authenticated;
grant select on public.editors to authenticated;

-- Editorial cover photos are public; upload is restricted by RLS.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('news-covers','news-covers',true,5242880,ARRAY['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = excluded.public,file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "NWT editor upload covers" on storage.objects;
create policy "NWT editor upload covers" on storage.objects
for insert to authenticated
with check (bucket_id = 'news-covers' and public.is_editor(auth.uid()));

drop policy if exists "NWT editor update covers" on storage.objects;
create policy "NWT editor update covers" on storage.objects
for update to authenticated using (bucket_id = 'news-covers' and public.is_editor(auth.uid()))
with check (bucket_id = 'news-covers' and public.is_editor(auth.uid()));

drop policy if exists "NWT editor delete covers" on storage.objects;
create policy "NWT editor delete covers" on storage.objects
for delete to authenticated
using (bucket_id = 'news-covers' and public.is_editor(auth.uid()));

-- Optional attribution fields, safe when rerun in an existing project.
alter table public.articles add column if not exists image_credit text;
alter table public.articles add column if not exists image_source text;
alter table public.articles add column if not exists image_license text;
alter table public.articles add column if not exists image_license_url text;
alter table public.articles add column if not exists image_caption text;
