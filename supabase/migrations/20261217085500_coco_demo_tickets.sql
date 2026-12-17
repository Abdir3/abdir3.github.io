-- Isolated rehearsal queue. No links, grants, payment fields, outbox triggers or
-- counters shared with paid service. Only the private function may use it.
create schema if not exists coco_demo;
revoke all on schema coco_demo from public;

create table coco_demo.tickets (
  token uuid primary key,
  number integer generated always as identity (start with 42) unique,
  truck text not null,
  selection jsonb not null,
  snapshot jsonb not null,
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  ready timestamptz,
  stage smallint not null default 0 check (stage between 0 and 3)
);
create index demo_expiration on coco_demo.tickets(created);
create index demo_active on coco_demo.tickets(truck,created) where stage<3;
alter table coco_demo.tickets enable row level security;
revoke all on coco_demo.tickets from public;
revoke all on all sequences in schema coco_demo from public;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname=r) then
      execute format('revoke all on schema coco_demo from %I',r);
      execute format('revoke all on coco_demo.tickets from %I',r);
      execute format('revoke all on all sequences in schema coco_demo from %I',r);
    end if;
  end loop;
end $$;
