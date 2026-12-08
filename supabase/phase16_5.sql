begin;
create table if not exists public.cc_class_exams(
 assignment_id uuid primary key references public.cc_assignments(id) on delete cascade,
 opens_at timestamptz not null, closes_at timestamptz not null,
 minutes integer not null check(minutes between 1 and 180),
 reward integer not null check(reward between 1 and 10),
 penalty numeric(5,2) not null check(penalty between 0 and 10),
 questions jsonb not null,
 check(closes_at>opens_at and penalty<=reward)
);
create table if not exists public.cc_exam_attempts(
 assignment_id uuid references public.cc_class_exams(assignment_id) on delete cascade,
 class_id uuid not null, student_id uuid not null,
 started_at timestamptz not null, ends_at timestamptz not null,
 answers jsonb not null default '{}'::jsonb, finished boolean not null default false,
 primary key(assignment_id,student_id),
 foreign key(class_id,student_id) references public.cc_class_members(class_id,student_id) on delete cascade
);
alter table public.cc_class_exams enable row level security;
alter table public.cc_exam_attempts enable row level security;
revoke all on public.cc_class_exams,public.cc_exam_attempts from public,anon,authenticated;
create or replace function public.cc_exam_exists(aid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.cc_class_exams e join public.cc_assignments a on a.id=e.assignment_id where a.id=aid and (public.cc_in_class(a.class_id) or public.cc_owns_class(a.class_id)))
$$;
drop policy if exists cc_submission_create on public.cc_submissions;
create policy cc_submission_create on public.cc_submissions for insert to authenticated with check(student_id=auth.uid() and public.cc_in_class(class_id) and not public.cc_exam_exists(assignment_id) and exists(select 1 from public.cc_assignments a where a.id=assignment_id and a.class_id=cc_submissions.class_id and (a.due_at is null or a.due_at>=now())));
create or replace function public.cc_create_exam(cid uuid,exam_title text,topic_label text,start_at timestamptz,end_at timestamptz,duration integer,positive integer,negative numeric,items jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare aid uuid; q jsonb; opt jsonb; n integer;
begin
 if auth.uid() is null or not public.cc_owns_class(cid) then raise exception 'Not authorized'; end if;
 if start_at is null or end_at is null or end_at<=start_at or end_at<=now() or duration is null or duration not between 1 and 180 or positive is null or positive not between 1 and 10 or negative is null or negative<0 or negative>positive or negative<>round(negative,2) then raise exception 'Invalid schedule or marking scheme'; end if;
 if items is null or jsonb_typeof(items)<>'array' or octet_length(items::text)>200000 then raise exception 'Invalid questions'; end if;
 n=jsonb_array_length(items);
 if n not between 1 and 50 then raise exception 'Choose 1 to 50 questions'; end if;
 for q in select value from jsonb_array_elements(items) loop
 if jsonb_typeof(q)<>'object' or jsonb_typeof(q->'prompt') is distinct from 'string' or char_length(btrim(q->>'prompt')) not between 1 and 2000 or jsonb_typeof(q->'options') is distinct from 'array' or (q->>'correct') is null or (q->>'correct') !~ '^[0-3]$' then raise exception 'Invalid question or answer key'; end if;
 if jsonb_array_length(q->'options')<>4 then raise exception 'Exactly four options required'; end if;
 for opt in select value from jsonb_array_elements(q->'options') loop
 if jsonb_typeof(opt)<>'string' or char_length(btrim(opt#>>'{}')) not between 1 and 500 then raise exception 'Invalid option'; end if;
 end loop;
 end loop;
 insert into public.cc_assignments(class_id,title,instructions,due_at,max_marks,topic) values(cid,btrim(exam_title),'Timed objective examination. Open Integrated examinations to attempt.',end_at,n*positive,nullif(btrim(topic_label),'')) returning id into aid;
 insert into public.cc_class_exams values(aid,start_at,end_at,duration,positive,negative,items);
 return aid;
end $$;
create or replace function public.cc_exam_list(cid uuid) returns table(assignment_id uuid,opens_at timestamptz,closes_at timestamptz,minutes integer,reward integer,penalty numeric,question_count integer,started_at timestamptz,ends_at timestamptz,finished boolean) language sql stable security definer set search_path='' as $$
 select e.assignment_id,e.opens_at,e.closes_at,e.minutes,e.reward,e.penalty,jsonb_array_length(e.questions),t.started_at,t.ends_at,coalesce(t.finished,false)
 from public.cc_class_exams e join public.cc_assignments a on a.id=e.assignment_id left join public.cc_exam_attempts t on t.assignment_id=e.assignment_id and t.student_id=auth.uid()
 where a.class_id=cid and (public.cc_owns_class(cid) or public.cc_in_class(cid))
$$;
create or replace function public.cc_exam_start(aid uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.cc_class_exams%rowtype; t public.cc_exam_attempts%rowtype; cid uuid; clean jsonb;
begin
 select * into e from public.cc_class_exams where assignment_id=aid;
 select class_id into cid from public.cc_assignments where id=aid;
 if e.assignment_id is null or auth.uid() is null or not public.cc_in_class(cid) then raise exception 'Not authorized'; end if;
 select * into t from public.cc_exam_attempts where assignment_id=aid and student_id=auth.uid() for update;
 if t.assignment_id is null then
 if clock_timestamp()<e.opens_at or clock_timestamp()>=e.closes_at then raise exception 'Exam is not open'; end if;
 insert into public.cc_exam_attempts(assignment_id,class_id,student_id,started_at,ends_at) values(aid,cid,auth.uid(),clock_timestamp(),least(e.closes_at,clock_timestamp()+make_interval(mins=>e.minutes))) on conflict do nothing;
 select * into t from public.cc_exam_attempts where assignment_id=aid and student_id=auth.uid() for update;
 end if;
 if t.finished then raise exception 'Already submitted'; end if;
 select jsonb_agg(jsonb_build_object('prompt',q.value->'prompt','options',q.value->'options') order by q.ordinality) into clean from jsonb_array_elements(e.questions) with ordinality q;
 return jsonb_build_object('questions',case when clock_timestamp()<t.ends_at then clean else '[]'::jsonb end,'answers',t.answers,'ends_at',t.ends_at,'server_now',clock_timestamp());
end $$;
create or replace function public.cc_exam_save(aid uuid,idx integer,choice integer) returns void language plpgsql security definer set search_path='' as $$
declare t public.cc_exam_attempts%rowtype; n integer;
begin
 select * into t from public.cc_exam_attempts where assignment_id=aid and student_id=auth.uid() for update;
 if t.assignment_id is null or not public.cc_in_class(t.class_id) or t.finished or clock_timestamp()>=t.ends_at then raise exception 'Attempt closed'; end if;
 select jsonb_array_length(questions) into n from public.cc_class_exams where assignment_id=aid;
 if idx is null or idx<0 or idx>=n or (choice is not null and choice not between 0 and 3) then raise exception 'Invalid answer'; end if;
 update public.cc_exam_attempts set answers=case when choice is null then answers-idx::text else jsonb_set(answers,array[idx::text],to_jsonb(choice),true) end where assignment_id=aid and student_id=auth.uid();
end $$;
create or replace function public.cc_exam_finish(aid uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.cc_exam_attempts%rowtype; e public.cc_class_exams%rowtype; i integer; n integer; right_n integer:=0; wrong_n integer:=0; raw numeric; score numeric; note text;
begin
 select * into t from public.cc_exam_attempts where assignment_id=aid and student_id=auth.uid() for update;
 if t.assignment_id is null or not public.cc_in_class(t.class_id) then raise exception 'Not authorized'; end if;
 if t.finished then return jsonb_build_object('submitted',true); end if;
 select * into e from public.cc_class_exams where assignment_id=aid;
 n=jsonb_array_length(e.questions);
 for i in 0..n-1 loop
 if t.answers ? i::text then
 if t.answers->>i::text=e.questions->i->>'correct' then right_n=right_n+1; else wrong_n=wrong_n+1; end if;
 end if;
 end loop;
 raw=right_n*e.reward-wrong_n*e.penalty;score=greatest(0,raw);
 note=format('Automatically graded: %s correct, %s incorrect, %s unanswered. Raw score %s; report score %s (minimum zero).',right_n,wrong_n,n-right_n-wrong_n,raw,score);
 insert into public.cc_submissions(assignment_id,class_id,student_id,answer) values(aid,t.class_id,auth.uid(),'Objective examination submitted. Result awaiting publication.');
 insert into public.cc_grades(assignment_id,student_id,marks,feedback,published) values(aid,auth.uid(),score,note,false);
 update public.cc_exam_attempts set finished=true where assignment_id=aid and student_id=auth.uid();
 return jsonb_build_object('submitted',true);
end $$;
-- Maximum must stay consistent with the immutable objective marking scheme.
create or replace function public.cc_exam_max_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.max_marks is distinct from old.max_marks and exists(select 1 from public.cc_class_exams where assignment_id=old.id) then raise exception 'Exam maximum is fixed by its marking scheme'; end if;
 return new;
end $$;
drop trigger if exists cc_exam_max_guard on public.cc_assignments;
create trigger cc_exam_max_guard before update of max_marks on public.cc_assignments for each row execute function public.cc_exam_max_guard();
revoke all on function public.cc_exam_max_guard() from public,anon,authenticated;
revoke all on function public.cc_exam_exists(uuid),public.cc_create_exam(uuid,text,text,timestamptz,timestamptz,integer,integer,numeric,jsonb),public.cc_exam_list(uuid),public.cc_exam_start(uuid),public.cc_exam_save(uuid,integer,integer),public.cc_exam_finish(uuid) from public,anon,authenticated;
grant execute on function public.cc_exam_exists(uuid),public.cc_create_exam(uuid,text,text,timestamptz,timestamptz,integer,integer,numeric,jsonb),public.cc_exam_list(uuid),public.cc_exam_start(uuid),public.cc_exam_save(uuid,integer,integer),public.cc_exam_finish(uuid) to authenticated;
-- Protect academic records and one-attempt restriction from membership deletion.
create or replace function public.cc_exam_member_guard() returns trigger language plpgsql security definer set search_path='' as $cc_guard$
begin
 if exists(select 1 from public.cc_exam_attempts t where t.class_id=old.class_id and t.student_id=old.student_id) and exists(select 1 from auth.users u where u.id=old.student_id) and exists(select 1 from public.cc_classrooms c where c.id=old.class_id) then raise exception 'Membership with an exam attempt cannot be removed in Classroom Studio; contact the administrator'; end if;
 return old;
end $cc_guard$;
drop trigger if exists cc_exam_member_guard on public.cc_class_members;
create trigger cc_exam_member_guard before delete on public.cc_class_members for each row execute function public.cc_exam_member_guard();
revoke all on function public.cc_exam_member_guard() from public,anon,authenticated;
commit;