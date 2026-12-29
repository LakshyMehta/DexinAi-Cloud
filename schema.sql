-- Only for a fresh, dedicated Supabase project. Run the whole transaction once.
begin;
create schema dexin_internal;
revoke all on schema dexin_internal from public,anon,authenticated;
grant usage on schema dexin_internal to authenticated;
-- Verify actual account state, including when accessed directly through the Data API.
create function dexin_internal.verified() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=auth.uid()
 and u.email_confirmed_at is not null and u.is_anonymous is not true
 and (u.banned_until is null or u.banned_until < now()))
$$;
revoke all on function dexin_internal.verified() from public,anon;
grant execute on function dexin_internal.verified() to authenticated;
create table public.library (
 id uuid primary key, owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 title text not null check(length(trim(title)) between 1 and 300),
 filename text check(length(filename) between 1 and 500 and filename !~ '[[:cntrl:]/]'),
 link text check(length(link)<=4096 and link ~ '^https?://[^/@[:space:]]+(/[^[:space:]]*)?$'),
 fingerprint text not null check(fingerprint ~ '^[fl][0-9a-f]{64}$'),
 kind text not null check(kind in ('Link','Document','Audio','Video','Image','Other')),
 tags text not null default '' check(length(tags)<=500),
 notes text not null default '' check(length(notes)<=20000),
 body text not null default '' check(length(body)<=200000),
 summary text not null default '' check(length(summary)<=16000),
 unique(owner,fingerprint), check((filename is null) <> (link is null)),
 check((link is not null)=(kind='Link'))
);
create index library_owner_date on public.library(owner,created_at desc);
alter table public.library enable row level security;
revoke all on public.library from public,anon,authenticated;
grant select,delete on public.library to authenticated;
grant insert(id,title,filename,link,fingerprint,kind,tags,notes,body) on public.library to authenticated;
grant update(title,tags,notes,body,summary) on public.library to authenticated;
create policy own_library on public.library for all to authenticated
 using ((select auth.uid())=owner and (select dexin_internal.verified()))
 with check ((select auth.uid())=owner and (select dexin_internal.verified()));
create function dexin_internal.room_for_item() returns boolean
language sql stable security invoker set search_path='' as $$
 select count(*)<1000 from public.library where owner=auth.uid()
$$;
create function dexin_internal.room_for_upload() returns boolean
language sql stable security invoker set search_path='' as $$
 select count(*)<1000 and coalesce(sum((o.metadata->>'size')::bigint),0)<104857600 from storage.objects o
 where o.bucket_id='dexin-private' and (storage.foldername(o.name))[1]=auth.uid()::text
$$;
revoke execute on all functions in schema dexin_internal from public,anon;
grant execute on all functions in schema dexin_internal to authenticated;
create policy item_limit on public.library as restrictive for insert to authenticated
 with check ((select dexin_internal.room_for_item()));
insert into storage.buckets(id,name,public,file_size_limit)
 values('dexin-private','dexin-private',false,47185920);
create policy dexin_read on storage.objects for select to authenticated
 using(bucket_id='dexin-private' and (storage.foldername(name))[1]=(select auth.uid())::text and (select dexin_internal.verified()));
create policy dexin_write on storage.objects for insert to authenticated
 with check(bucket_id='dexin-private' and (select dexin_internal.verified())
 and name ~ ('^'||(select auth.uid())::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
 and (select dexin_internal.room_for_upload()));
create policy dexin_delete on storage.objects for delete to authenticated
 using(bucket_id='dexin-private' and (storage.foldername(name))[1]=(select auth.uid())::text and (select dexin_internal.verified()));
create function public.search_library(phrase text) returns table(id uuid)
language sql stable security invoker set search_path='' as $$
 select l.id from public.library l where l.owner=(select auth.uid())
 and length(phrase) between 1 and 200
 and strpos(lower(concat_ws(' ',l.title,l.filename,l.link,l.tags,l.notes,l.body,l.summary)),lower(phrase))>0
 order by l.created_at desc,l.id limit 1000
$$;
revoke execute on function public.search_library(text) from public,anon;
grant execute on function public.search_library(text) to authenticated;
commit;
