-- Apply once after weekly-subjects.sql. Additive, no reconstruction of past payments.
begin;
create table public.cc_studio_payments (
 id bigint generated always as identity primary key,
 member_id uuid references auth.users(id) on delete set null,
 verified_by uuid references auth.users(id) on delete set null,
 verified_at timestamptz not null default now(),
 reference_digest bytea unique not null,
 track text not null,
 plan text not null check (plan in ('month','year','all','teacher')),
 subject text,
 amount integer not null check (amount in (99,999)),
 renewal boolean not null
);
alter table public.cc_studio_payments enable row level security;
revoke all on public.cc_studio_payments from public,anon,authenticated;
create index cc_studio_payment_date on public.cc_studio_payments(verified_at desc,id desc);
create index cc_studio_payment_member on public.cc_studio_payments(member_id);

-- Record the manual verification and grant access in one transaction. No bank lookup.
create function public.cc_studio_confirm(p_user uuid,p_track text,p_plan text,p_subject text,
 p_expected_expiry timestamptz,p_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare
 prior public.cc_memberships%rowtype;
 ref text:=upper(regexp_replace(p_reference,'[[:space:]]','','g'));
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if ref is null or ref !~ '^[A-Z0-9-]{6,64}$' or p_plan is null or
    p_plan not in ('month','year','all','teacher') then raise exception 'Invalid reference or plan'; end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.expires_at is distinct from p_expected_expiry then raise exception 'Refresh membership'; end if;
 if p_plan='teacher' then
  if p_track is distinct from 'teacher' or p_subject is not null then raise exception 'Invalid teacher plan'; end if;
  perform public.cc_confirm_teacher(p_user,true);
 else
  perform public.cc_confirm_student_plan(p_user,p_track,p_plan,p_subject,p_expected_expiry);
 end if;
 insert into public.cc_studio_payments(member_id,verified_by,reference_digest,track,plan,subject,amount,renewal)
 values(p_user,auth.uid(),sha256(convert_to(ref,'UTF8')),p_track,p_plan,p_subject,
        case when p_plan='month' then 99 else 999 end,
        coalesce(prior.approved and prior.expires_at>now(),false));
end $$;

create function public.cc_studio_directory(p_search text,p_role text,p_state text,p_grade text,p_offset integer,p_people boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if p_offset is null or p_offset<0 or length(p_search)>200 then raise exception 'Invalid search'; end if;
 return (
 with accounts as (
  select u.id user_id,u.email::text email,u.created_at,
   u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()) verified,
   coalesce(m.approved,false) approved,m.expires_at,m.paid_track,
   case when t.user_id is not null then 'teacher' when s.user_id is not null or m.paid_track is not null
    then 'student' else 'unassigned' end as kind,
   a.user_id is not null applied,a.reviewed_at is not null reviewed,
   case when m.user_id is not null and not m.approved then 'revoked'
        when not coalesce(m.approved,false) then 'pending'
        when m.expires_at<=now() then 'expired'
        when m.paid_track is null then 'unassigned' else 'active' end membership,
   m.weekly_subject,m.weekly_plan
  from auth.users u left join public.cc_memberships m on m.user_id=u.id
  left join public.cc_teacher_accounts t on t.user_id=u.id
  left join public.cc_student_accounts s on s.user_id=u.id
  left join public.cc_teacher_applications a on a.user_id=u.id
  where not exists(select from public.cc_traffic_admins ad where ad.user_id=u.id)
 ), people as (
  select *,case when not verified then 'unverified' else membership end as state,
   verified and kind='teacher' and applied and not reviewed as needs_review
  from accounts
 ), matches as (
  select * from people where (p_role='' or kind=p_role)
   and (p_state='' or state=p_state or (p_state='review' and needs_review)
        or (p_state='expiring' and state='active' and expires_at<=now()+interval '7 days'))
   and (p_grade='' or paid_track=p_grade)
   and (p_search='' or strpos(lower(coalesce(email,'')),lower(p_search))>0)
 ), page as (select * from matches where p_people order by needs_review desc,created_at desc,user_id limit 20 offset p_offset)
 select jsonb_build_object('total',(select count(*) from matches),
  'people',coalesce((select jsonb_agg(page order by needs_review desc,created_at desc,user_id) from page),'[]'),
  'students',count(*) filter(where kind='student' and state='active'),
  'teachers',count(*) filter(where kind='teacher' and state='active'),
  'pending',count(*) filter(where state='pending' and kind='student'),
  'review',count(*) filter(where needs_review),
  'expiring',count(*) filter(where state='active' and expires_at<=now()+interval '7 days'),
  'mix',jsonb_build_object('Monthly',count(*) filter(where state='active' and weekly_plan='month'),
   'Annual',count(*) filter(where state='active' and weekly_plan='year'),
   'All subjects',count(*) filter(where state='active' and weekly_plan='all'),
   'Legacy',count(*) filter(where state='active' and kind='student' and weekly_plan is null)),
  'registrations',(select count(*) from people)
 ) from people
 );
end $$;

create function public.cc_studio_report(p_month date,p_offset integer,p_receipts boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 first_day date:=date_trunc('month',now() at time zone 'Asia/Kolkata')::date;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if p_month is null or extract(day from p_month)<>1 or p_month>first_day or
    p_offset is null or p_offset<0 then raise exception 'Invalid period';end if;
 return (
 with periods as (
  select d::date as month_start,d at time zone 'Asia/Kolkata' as lo,
   (d+interval '1 month') at time zone 'Asia/Kolkata' as hi
  from generate_series(p_month::timestamp-interval '5 months',p_month::timestamp,interval '1 month') d
 ), trends as (
  select month_start,
   (select count(*) from auth.users u where u.created_at>=lo and u.created_at<hi
    and not exists(select from public.cc_traffic_admins ad where ad.user_id=u.id)) as registrations,
   count(p.id) as payments,coalesce(sum(p.amount),0) as gross,
   count(p.id) filter(where p.renewal) as renewals
  from periods left join public.cc_studio_payments p on p.verified_at>=lo and p.verified_at<hi
  group by month_start,lo,hi
 ), receipts as (
  select p.id,p.verified_at,p.track,p.subject,p.plan,p.amount,p.renewal,
   u.email as member_email,v.email as admin_email
  from public.cc_studio_payments p
  left join auth.users u on u.id=p.member_id left join auth.users v on v.id=p.verified_by
  join periods on month_start=p_month and p.verified_at>=lo and p.verified_at<hi
  where p_receipts
  order by p.verified_at desc,p.id desc limit 20 offset p_offset
 )
 select jsonb_build_object('trends',(select jsonb_agg(trends order by month_start) from trends),
  'receipts',coalesce((select jsonb_agg(receipts order by verified_at desc,id desc) from receipts),'[]'))
 );
end $$;
revoke all on function public.cc_studio_directory(text,text,text,text,integer,boolean),
 public.cc_studio_report(date,integer,boolean),public.cc_studio_confirm(uuid,text,text,text,timestamptz,text)
 from public,anon,authenticated;
grant execute on function public.cc_studio_directory(text,text,text,text,integer,boolean),
 public.cc_studio_report(date,integer,boolean),public.cc_studio_confirm(uuid,text,text,text,timestamptz,text)
 to authenticated;
commit;
