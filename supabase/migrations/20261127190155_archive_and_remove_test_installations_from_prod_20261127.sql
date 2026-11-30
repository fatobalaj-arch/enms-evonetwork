create schema if not exists evo_archive;
revoke all on schema evo_archive from public, anon, authenticated;
create table if not exists evo_archive.production_cleanup_20261127 (
 snapshot_id bigint generated always as identity primary key,
 entity_type text not null,
 record_id uuid not null,
 received_on date,
 snapshot jsonb not null,
 archived_at timestamptz not null default now(),
 unique(entity_type,record_id)
);
do $$
declare b_count integer; i_count integer;
begin
 select count(*) into b_count from public.evo_installation_batches where upper(title) like 'TEST%';
 select count(*) into i_count from public.evo_installations i join public.evo_installation_batches b on b.id=i.batch_id where upper(b.title) like 'TEST%';
 if b_count <> 6 or i_count <> 33 then raise exception 'Safety check failed: expected 6 test batches and 33 test installations, found % and %',b_count,i_count; end if;
 insert into evo_archive.production_cleanup_20261127(entity_type,record_id,received_on,snapshot)
 select 'batch',b.id,b.received_on,to_jsonb(b) from public.evo_installation_batches b where upper(b.title) like 'TEST%'
 on conflict(entity_type,record_id) do nothing;
 insert into evo_archive.production_cleanup_20261127(entity_type,record_id,received_on,snapshot)
 select 'installation',i.id,b.received_on,to_jsonb(i) from public.evo_installations i join public.evo_installation_batches b on b.id=i.batch_id where upper(b.title) like 'TEST%'
 on conflict(entity_type,record_id) do nothing;
 if (select count(*) from evo_archive.production_cleanup_20261127 where entity_type='batch') < 6 or (select count(*) from evo_archive.production_cleanup_20261127 where entity_type='installation') < 33 then raise exception 'Archive verification failed; refusing deletion'; end if;
 delete from public.evo_installations i using public.evo_installation_batches b where b.id=i.batch_id and upper(b.title) like 'TEST%';
 delete from public.evo_installation_batches where upper(title) like 'TEST%';
end $$;
