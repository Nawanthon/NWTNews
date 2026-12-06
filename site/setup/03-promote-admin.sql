-- NWT WORLD: 03-promote-admin.sql
-- AFTER creating a user in Supabase > Authentication > Users,
-- replace the email below with YOUR actual Admin email, then run in SQL Editor.
-- Only a privileged database owner can insert into editors.
do $$
declare owner_user_id uuid;
begin
  select id into owner_user_id from auth.users
  where lower(email) = lower('CHANGE_TO_YOUR_EMAIL@example.com') limit 1;
  if owner_user_id is null then
    raise exception 'No Auth user found for that email. Create the user first and update the email in this script.';
  end if;
  insert into public.editors (user_id) values (owner_user_id)
  on conflict (user_id) do nothing;
end $$;
