begin;
-- Teacher status is provisioned by the project administrator only.
create table if not exists public.cc_teachers(user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.cc_classrooms(id uuid primary key default gen_random_uuid(), teacher_id uuid not null references public.cc_teachers(user_id) on delete cascade, title text not null check(char_length(title) between 1 and 80), join_code uuid not null unique default gen_random_uuid(), created_at timestamptz not null default now());
create table if not exists public.cc_class_members(class_id uuid references public.cc_classrooms(id) on delete cascade, student_id uuid references auth.users(id) on delete cascade, joined_at timestamptz not null default now(), primary key(class_id,student_id));
create table if not exists public.cc_assignments(id uuid primary key default gen_random_uuid(), class_id uuid not null references public.cc_classrooms(id) on delete cascade, title text not null check(char_length(title) between 1 and 100), instructions text not null check(char_length(instructions) between 1 and 3000), due_at timestamptz, created_at timestamptz not null default now(), unique(id,class_id));
create table if not exists public.cc_submissions(assignment_id uuid not null, class_id uuid not null, student_id uuid not null, answer text not null check(char_length(answer) between 1 and 5000), submitted_at timestamptz not null default now(), primary key(assignment_id,student_id), foreign key(assignment_id,class_id) references public.cc_assignments(id,class_id) on delete cascade, foreign key(class_id,student_id) references public.cc_class_members(class_id,student_id) on delete cascade);
alter table public.cc_teachers enable row level security;
alter table public.cc_classrooms enable row level security;
alter table public.cc_class_members enable row level security;
alter table public.cc_assignments enable row level security;
alter table public.cc_submissions enable row level security;
revoke all on public.cc_teachers,public.cc_classrooms,public.cc_class_members,public.cc_assignments,public.cc_submissions from anon,authenticated;
grant select on public.cc_teachers,public.cc_classrooms,public.cc_class_members,public.cc_assignments,public.cc_submissions to authenticated;
grant insert on public.cc_classrooms,public.cc_assignments,public.cc_submissions to authenticated;
grant delete on public.cc_class_members to authenticated;
-- SECURITY DEFINER helpers avoid recursive policies. No arbitrary user-id parameter.
create or replace function public.cc_owns_class(cid uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.cc_classrooms c where c.id=cid and c.teacher_id=auth.uid()) $$;
create or replace function public.cc_in_class(cid uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.cc_class_members m where m.class_id=cid and m.student_id=auth.uid()) $$;
create or replace function public.cc_join_class(code uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; owner_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select id,teacher_id into cid,owner_id from public.cc_classrooms where join_code=code;
 if cid is null or owner_id=auth.uid() then raise exception 'Invalid classroom invitation'; end if;
 insert into public.cc_class_members(class_id,student_id) values(cid,auth.uid()) on conflict do nothing;
 return cid;
end $$;
revoke all on function public.cc_owns_class(uuid),public.cc_in_class(uuid),public.cc_join_class(uuid) from public,anon;
grant execute on function public.cc_owns_class(uuid),public.cc_in_class(uuid),public.cc_join_class(uuid) to authenticated;
-- Do not expose invitations to members: grant only safe columns and use owner-only RPC.
revoke select on public.cc_classrooms from authenticated;
grant select(id,teacher_id,title,created_at) on public.cc_classrooms to authenticated;
create or replace function public.cc_class_invite(cid uuid) returns uuid language sql stable security definer set search_path='' as $$ select join_code from public.cc_classrooms where id=cid and teacher_id=auth.uid() $$;
revoke all on function public.cc_class_invite(uuid) from public,anon;
grant execute on function public.cc_class_invite(uuid) to authenticated;
drop policy if exists cc_teacher_self on public.cc_teachers;
create policy cc_teacher_self on public.cc_teachers for select to authenticated using(user_id=auth.uid());
drop policy if exists cc_class_read on public.cc_classrooms;
create policy cc_class_read on public.cc_classrooms for select to authenticated using(teacher_id=auth.uid() or public.cc_in_class(id));
drop policy if exists cc_class_create on public.cc_classrooms;
create policy cc_class_create on public.cc_classrooms for insert to authenticated with check(teacher_id=auth.uid() and exists(select 1 from public.cc_teachers t where t.user_id=auth.uid()));
drop policy if exists cc_member_read on public.cc_class_members;
create policy cc_member_read on public.cc_class_members for select to authenticated using(student_id=auth.uid() or public.cc_owns_class(class_id));
drop policy if exists cc_member_leave on public.cc_class_members;
create policy cc_member_leave on public.cc_class_members for delete to authenticated using(student_id=auth.uid() or public.cc_owns_class(class_id));
drop policy if exists cc_assignment_read on public.cc_assignments;
create policy cc_assignment_read on public.cc_assignments for select to authenticated using(public.cc_owns_class(class_id) or public.cc_in_class(class_id));
drop policy if exists cc_assignment_create on public.cc_assignments;
create policy cc_assignment_create on public.cc_assignments for insert to authenticated with check(public.cc_owns_class(class_id));
drop policy if exists cc_submission_read on public.cc_submissions;
create policy cc_submission_read on public.cc_submissions for select to authenticated using(student_id=auth.uid() or public.cc_owns_class(class_id));
drop policy if exists cc_submission_create on public.cc_submissions;
create policy cc_submission_create on public.cc_submissions for insert to authenticated with check(student_id=auth.uid() and public.cc_in_class(class_id) and exists(select 1 from public.cc_assignments a where a.id=assignment_id and a.class_id=cc_submissions.class_id and (a.due_at is null or a.due_at>=now())));
commit;