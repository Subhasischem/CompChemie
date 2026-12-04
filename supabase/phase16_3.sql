begin;
-- Keep legacy duplicate classrooms intact. Serialize name changes per owner.
create or replace function public.cc_class_name_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.title := btrim(new.title);
 if char_length(new.title)=0 then raise exception 'Classroom name is required'; end if;
 if tg_op='UPDATE' then
   if new.teacher_id=old.teacher_id and lower(new.title)=lower(btrim(old.title)) then return new; end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.teacher_id::text,163));
 if exists(select 1 from public.cc_classrooms c where c.teacher_id=new.teacher_id and lower(btrim(c.title))=lower(new.title) and c.id<>new.id) then
 raise exception 'A classroom with this name already exists. Choose a different name.' using errcode='23505';
 end if;
 return new;
end $$;
drop trigger if exists cc_unique_class_name on public.cc_classrooms;
create trigger cc_unique_class_name before insert or update of title,teacher_id on public.cc_classrooms for each row execute function public.cc_class_name_guard();
revoke all on function public.cc_class_name_guard() from public,anon,authenticated;
create or replace function public.cc_rename_class(cid uuid,new_title text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.cc_owns_class(cid) then raise exception 'Not authorized'; end if;
 if new_title is null or char_length(btrim(new_title)) not between 1 and 80 then raise exception 'Name must be 1 to 80 characters'; end if;
 update public.cc_classrooms set title=btrim(new_title) where id=cid and teacher_id=auth.uid();
 if not found then raise exception 'Classroom not found'; end if;
end $$;
create or replace function public.cc_delete_empty_class(cid uuid,confirmation text) returns void
language plpgsql security definer set search_path='' as $$
declare c public.cc_classrooms%rowtype;
begin
 select * into c from public.cc_classrooms where id=cid and teacher_id=auth.uid() for update;
 if c.id is null or auth.uid() is null then raise exception 'Not authorized'; end if;
 if confirmation is distinct from c.title then raise exception 'Type the exact classroom name to confirm'; end if;
 if exists(select 1 from public.cc_class_members m where m.class_id=cid) or exists(select 1 from public.cc_assignments a where a.class_id=cid) then raise exception 'Only empty classrooms can be deleted. Existing learning records are protected'; end if;
 delete from public.cc_classrooms where id=cid and teacher_id=auth.uid();
end $$;
-- Hold parent row lock before enrolment to prevent racing empty-class deletion.
create or replace function public.cc_join_class(code uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; owner_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select id,teacher_id into cid,owner_id from public.cc_classrooms where join_code=code for key share;
 if cid is null or owner_id=auth.uid() then raise exception 'Invalid classroom invitation'; end if;
 insert into public.cc_class_members(class_id,student_id) values(cid,auth.uid()) on conflict do nothing;
 return cid;
end $$;
-- Counts respect owner permissions; students do not receive roster totals.
create or replace function public.cc_class_management() returns table(class_id uuid,member_count bigint,assignment_count bigint)
language sql stable security definer set search_path='' as $$
 select c.id,(select count(*) from public.cc_class_members m where m.class_id=c.id),(select count(*) from public.cc_assignments a where a.class_id=c.id)
 from public.cc_classrooms c where c.teacher_id=auth.uid()
$$;
revoke all on function public.cc_rename_class(uuid,text),public.cc_delete_empty_class(uuid,text),public.cc_class_management(),public.cc_join_class(uuid) from public,anon,authenticated;
grant execute on function public.cc_rename_class(uuid,text),public.cc_delete_empty_class(uuid,text),public.cc_class_management(),public.cc_join_class(uuid) to authenticated;
-- Optional topic labels for assignment analytics, without changing old assignments.
alter table public.cc_assignments add column if not exists topic text check(char_length(topic)<=100);
grant insert(topic) on public.cc_assignments to authenticated;
create or replace function public.cc_set_assignment_topic(aid uuid,label text) returns void language plpgsql security definer set search_path='' as $$
begin
 if label is null or char_length(btrim(label))>100 then raise exception 'Topic must be at most 100 characters'; end if;
 update public.cc_assignments a set topic=nullif(btrim(label),'') where a.id=aid and public.cc_owns_class(a.class_id);
 if not found then raise exception 'Not authorized'; end if;
end $$;
revoke all on function public.cc_set_assignment_topic(uuid,text) from public,anon,authenticated;
grant execute on function public.cc_set_assignment_topic(uuid,text) to authenticated;
commit;