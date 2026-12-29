import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
await db.exec(`create role authenticated;create role anon;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table storage.buckets(id text,name text,public boolean,file_size_limit bigint);
create table storage.objects(name text,bucket_id text,metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
grant usage on schema auth,storage to authenticated;
grant all on storage.objects to authenticated;`)
await db.exec(fs.readFileSync('schema.sql','utf8'))
const a=crypto.randomUUID(),b=crypto.randomUUID(),item=crypto.randomUUID()
const store=`insert into storage.objects values('${a}/${item}','dexin-private','{"size":104857600}')`
const insert=`insert into public.library(id,title,link,fingerprint,kind) values('${item}','Alpha','https://example.org/','l'||repeat('a',64),'Link')`
await db.exec(`insert into auth.users values ('${a}',now(),false,null),('${b}',now(),false,null);set role authenticated;set test.uid='${a}';`)
await db.exec(insert)
await db.exec(store)
await assert.rejects(db.exec(store))
await assert.rejects(db.exec("update library set owner='"+b+"'"))
await assert.rejects(db.exec("update library set notes=repeat('a',20001)"))
for(const id of [a,b]){
 await db.exec("set test.uid='"+id+"'")
 for(const table of ['library','storage.objects',"search_library('Alpha')"])assert.equal((await db.query('select * from '+table)).rows.length,id===a?1:0)
}
await assert.rejects(db.exec(store))
await db.exec('delete from library;delete from storage.objects;')
await db.exec("set test.uid='"+a+"'")
assert.equal((await db.query('select * from library')).rows.length,1)
await db.exec("reset role;update auth.users set email_confirmed_at=null;set role authenticated;")
assert.equal((await db.query('select * from library')).rows.length,0)
await db.exec("reset role;set role anon;")
await assert.rejects(db.query('select * from library'))
console.log('Database policy checks passed')
await db.close()
