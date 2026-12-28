begin;
create table public.cc_study_units (
 grade smallint not null check(grade between 6 and 12),
 unit smallint not null check(unit between 1 and 5),
 title text not null,
 notes text not null,
 example text not null,
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items)=5),
 primary key(grade,unit)
);
alter table public.cc_study_units enable row level security;
revoke all on public.cc_study_units from public,anon,authenticated;
grant select on public.cc_study_units to authenticated;
create policy cc_study_read on public.cc_study_units for select to authenticated
 using ((select public.cc_membership_admin()) or grade::text=(select public.cc_paid_track()));
commit;
