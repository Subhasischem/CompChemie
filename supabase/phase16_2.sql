begin;
-- Existing assignments remain ungraded until their teacher sets a maximum.
alter table public.cc_assignments add column if not exists max_marks integer check(max_marks between 1 and 1000);
create table if not exists public.cc_grades(
 assignment_id uuid not null,
 student_id uuid not null,
 marks numeric(7,2) not null check(marks>=0),
 feedback text not null default '' check(char_length(feedback)<=3000),
 published boolean not null default false,
 updated_at timestamptz not null default now(),
 primary key(assignment_id,student_id),
 foreign key(assignment_id,student_id) references public.cc_submissions(assignment_id,student_id) on delete cascade
);
alter table public.cc_grades enable row level security;
revoke all on public.cc_grades from public,anon,authenticated;
grant select on public.cc_grades to authenticated;
drop policy if exists cc_grades_read on public.cc_grades;
create policy cc_grades_read on public.cc_grades for select to authenticated using(
 exists(select 1 from public.cc_assignments a where a.id=assignment_id and public.cc_owns_class(a.class_id))
 or (student_id=auth.uid() and published)
);
-- All grading writes go through owner-checked functions, not direct table grants.
create or replace function public.cc_set_max_marks(aid uuid, maximum integer) returns void
language plpgsql security definer set search_path='' as $$
declare a public.cc_assignments%rowtype;
begin
 select * into a from public.cc_assignments where id=aid for update;
 if a.id is null or auth.uid() is null or not public.cc_owns_class(a.class_id) then raise exception 'Not authorized'; end if;
 if maximum is null or maximum<1 or maximum>1000 then raise exception 'Maximum must be 1 to 1000'; end if;
 if exists(select 1 from public.cc_grades g where g.assignment_id=aid) and a.max_marks is distinct from maximum then raise exception 'Maximum marks cannot change after grading begins'; end if;
 update public.cc_assignments set max_marks=maximum where id=aid;
end $$;
create or replace function public.cc_save_grade(aid uuid,sid uuid,score numeric,comments text,release boolean) returns void
language plpgsql security definer set search_path='' as $$
declare a public.cc_assignments%rowtype; old_published boolean;
begin
 select * into a from public.cc_assignments where id=aid for update;
 if a.id is null or auth.uid() is null or not public.cc_owns_class(a.class_id) then raise exception 'Not authorized'; end if;
 if a.max_marks is null or score is null or score<0 or score>a.max_marks or score<>round(score,2) then raise exception 'Marks must be between zero and maximum, with at most two decimals'; end if;
 if comments is null or char_length(comments)>3000 or release is null then raise exception 'Invalid feedback or publication choice'; end if;
 if not exists(select 1 from public.cc_submissions s where s.assignment_id=aid and s.student_id=sid and s.class_id=a.class_id) then raise exception 'Submission not found'; end if;
 select published into old_published from public.cc_grades where assignment_id=aid and student_id=sid;
 if coalesce(old_published,false) and not release then raise exception 'Published results cannot be hidden; publish a correction instead'; end if;
 insert into public.cc_grades(assignment_id,student_id,marks,feedback,published,updated_at)
 values(aid,sid,score,comments,release,now())
 on conflict(assignment_id,student_id) do update set marks=excluded.marks,feedback=excluded.feedback,published=excluded.published,updated_at=excluded.updated_at;
end $$;
revoke all on function public.cc_set_max_marks(uuid,integer),public.cc_save_grade(uuid,uuid,numeric,text,boolean) from public,anon,authenticated;
grant execute on function public.cc_set_max_marks(uuid,integer),public.cc_save_grade(uuid,uuid,numeric,text,boolean) to authenticated;
-- Existing inserts remain compatible. Restrict timestamp spoofing and client-chosen IDs.
revoke insert on public.cc_assignments,public.cc_submissions from authenticated;
grant insert(class_id,title,instructions,due_at,max_marks) on public.cc_assignments to authenticated;
grant insert(assignment_id,class_id,student_id,answer) on public.cc_submissions to authenticated;
commit;