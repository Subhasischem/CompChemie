-- Apply after teacher-application.sql. Account type never grants membership.
create table public.cc_student_accounts(user_id uuid primary key references auth.users(id) on delete cascade);
create table public.cc_teacher_accounts(user_id uuid primary key references auth.users(id) on delete cascade);
create table public.cc_teacher_cvs(
 user_id uuid primary key references public.cc_teacher_applications(user_id) on delete cascade,
 pdf bytea not null check(octet_length(pdf) between 12 and 2097152
 and substring(pdf from 1 for 5)=convert_to('%PDF-','UTF8')
 and position(convert_to('%%EOF','UTF8') in substring(pdf from greatest(1,octet_length(pdf)-1023)))>0)
);
alter table public.cc_student_accounts enable row level security;
alter table public.cc_teacher_accounts enable row level security;
alter table public.cc_teacher_cvs enable row level security;
revoke all on public.cc_student_accounts,public.cc_teacher_accounts,public.cc_teacher_cvs from public,anon,authenticated;

insert into public.cc_teacher_accounts select user_id from public.cc_teacher_applications
 union select user_id from public.cc_memberships where paid_track='teacher';
insert into public.cc_student_accounts select user_id from public.cc_memberships where paid_track is not null and paid_track<>'teacher';

-- A registration preference can only select a portal. No role changes via metadata updates.
create function public.cc_register_portal() returns trigger language plpgsql security definer set search_path='' as $$
begin
 case new.raw_user_meta_data->>'cc_portal'
 when 'teacher' then insert into public.cc_teacher_accounts values(new.id);
 when 'student' then insert into public.cc_student_accounts values(new.id);
 else null;
 end case;
 return new;
end $$;
revoke all on function public.cc_register_portal() from public,anon,authenticated;
create trigger cc_register_portal after insert on auth.users for each row execute function public.cc_register_portal();

create function public.cc_account_portal(p_choose text default null) returns text language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or public.cc_membership_status()='unverified' then raise insufficient_privilege;end if;
 if public.cc_membership_admin() then return 'admin';end if;
 perform 1 from auth.users where id=uid for update;
 if not found then raise insufficient_privilege;end if;
 if exists(select from public.cc_teacher_accounts where user_id=uid) then return 'teacher';end if;
 if exists(select from public.cc_student_accounts where user_id=uid) then return 'student';end if;
 if p_choose='teacher' then insert into public.cc_teacher_accounts values(uid);
 elsif p_choose='student' then insert into public.cc_student_accounts values(uid);
 else return 'choose';end if;
 return p_choose;
end $$;
revoke all on function public.cc_account_portal(text) from public,anon;
grant execute on function public.cc_account_portal(text) to authenticated;

create function public.cc_check_paid_portal() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.paid_track is null then return new;end if;
 perform 1 from auth.users where id=new.user_id for update;
 if new.paid_track='teacher' then
  if not exists(select from public.cc_teacher_accounts where user_id=new.user_id)
   or not exists(select from public.cc_teacher_cvs where user_id=new.user_id)
   then raise exception 'Teacher account and CV required';end if;
 else
  if exists(select from public.cc_teacher_accounts where user_id=new.user_id) then raise exception 'Student account required';end if;
  insert into public.cc_student_accounts values(new.user_id) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function public.cc_check_paid_portal() from public,anon,authenticated;
create trigger cc_check_paid_portal before insert or update of paid_track on public.cc_memberships for each row execute function public.cc_check_paid_portal();

revoke execute on function public.cc_teacher_apply(text,text,integer[],text[],text,text,boolean) from public,anon,authenticated;
create function public.cc_teacher_apply_cv(p_expertise text,p_boards text,p_grades integer[],p_devices text[],p_calling text,p_whatsapp text,p_ready boolean,p_cv text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.cc_account_portal() is distinct from 'teacher' or p_cv is null or length(p_cv)>2796204 then raise insufficient_privilege;end if;
 perform public.cc_teacher_apply(p_expertise,p_boards,p_grades,p_devices,p_calling,p_whatsapp,p_ready);
 insert into public.cc_teacher_cvs values(auth.uid(),decode(p_cv,'base64'))
 on conflict(user_id) do update set pdf=excluded.pdf;
end $$;
create function public.cc_teacher_cv(p_user uuid,p_submitted timestamptz) returns text language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 return (select encode(c.pdf,'base64') from public.cc_teacher_cvs c join public.cc_teacher_applications a using(user_id)
 where c.user_id=p_user and a.submitted_at=p_submitted);
end $$;
revoke all on function public.cc_teacher_apply_cv(text,text,integer[],text[],text,text,boolean,text),public.cc_teacher_cv(uuid,timestamptz) from public,anon;
grant execute on function public.cc_teacher_apply_cv(text,text,integer[],text[],text,text,boolean,text),public.cc_teacher_cv(uuid,timestamptz) to authenticated;
CREATE OR REPLACE FUNCTION public.cc_review_teacher(p_user uuid, p_submitted timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 update public.cc_teacher_applications set reviewed_at=clock_timestamp()
 where user_id=p_user and submitted_at=p_submitted and exists(select from public.cc_teacher_cvs where user_id=p_user);
 if not found then raise exception 'Reload application';end if;
end $function$
;
create function public.cc_teacher_accounts_for_admin(p_ids uuid[]) returns setof uuid language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 return query select user_id from public.cc_teacher_accounts where user_id=any(p_ids);
end $$;
revoke all on function public.cc_teacher_accounts_for_admin(uuid[]) from public,anon;
grant execute on function public.cc_teacher_accounts_for_admin(uuid[]) to authenticated;
