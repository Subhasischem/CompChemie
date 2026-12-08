begin;
-- Apply after secure-access-phase1.sql. Private bucket for newly migrated content.
-- Does not remove existing public copies, nor modify any existing bucket.
insert into storage.buckets(id,name,public) values('cc-protected-content','cc-protected-content',false) on conflict(id) do nothing;
do $fn$ begin if exists(select 1 from storage.buckets where id='cc-protected-content' and public) then raise exception 'Bucket must be private';end if;end $fn$;
drop policy if exists cc_private_content_member on storage.objects;
create policy cc_private_content_member on storage.objects for select to authenticated using(bucket_id='cc-protected-content' and (select public.cc_membership_status()) in ('admin','active'));
drop policy if exists cc_private_content_restrict on storage.objects;
create policy cc_private_content_restrict on storage.objects as restrictive for select to authenticated using(bucket_id<>'cc-protected-content' or (select public.cc_membership_status()) in ('admin','active'));
drop policy if exists cc_private_content_anon_block on storage.objects;
create policy cc_private_content_anon_block on storage.objects as restrictive for select to anon using(bucket_id<>'cc-protected-content');
-- No client writes, even if another general storage policy would permit them.
drop policy if exists cc_private_content_insert_block on storage.objects;
create policy cc_private_content_insert_block on storage.objects as restrictive for insert to public with check(bucket_id<>'cc-protected-content');
drop policy if exists cc_private_content_update_block on storage.objects;
create policy cc_private_content_update_block on storage.objects as restrictive for update to public using(bucket_id<>'cc-protected-content') with check(bucket_id<>'cc-protected-content');
drop policy if exists cc_private_content_delete_block on storage.objects;
create policy cc_private_content_delete_block on storage.objects as restrictive for delete to public using(bucket_id<>'cc-protected-content');
commit;
