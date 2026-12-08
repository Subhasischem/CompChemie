begin;
create table if not exists public.cc_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check (char_length(display_name)<=80),
 school_class text not null default '' check (school_class in ('','6','7','8','9','10','11','12')),
 board text not null default '' check (board in ('','WBBSE','CBSE','ICSE/ISC','Other')),
 target_exam text not null default '' check (char_length(target_exam)<=80)
);
create table if not exists public.cc_learning_backup (
 user_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=5000000),
 updated_at timestamptz not null default now()
);
alter table public.cc_profiles enable row level security;
alter table public.cc_learning_backup enable row level security;
revoke all on public.cc_profiles, public.cc_learning_backup from anon, authenticated;
grant select,insert,update,delete on public.cc_profiles, public.cc_learning_backup to authenticated;
drop policy if exists cc_own_profile on public.cc_profiles;
create policy cc_own_profile on public.cc_profiles for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
drop policy if exists cc_own_backup on public.cc_learning_backup;
create policy cc_own_backup on public.cc_learning_backup for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
