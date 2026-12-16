-- Private server-owned tables. The original public.duo service remains untouched.
create schema if not exists coco;
revoke all on schema coco from public;
create table if not exists coco.store (
  id boolean primary key default true check(id), rev int not null default 1, config jsonb not null
);
create table if not exists coco.staff (
  email text primary key, invited timestamptz not null default now()
);
create table if not exists coco.records (
  id uuid primary key, kind text not null, data jsonb not null, changed timestamptz not null default now()
);
create table if not exists coco.presence (
  truck text primary key, seen timestamptz not null default now()
);
create sequence if not exists coco.pickup;
create table if not exists coco.orders (
  token uuid primary key, num int unique, truck text not null, channel text not null check(channel in ('stripe','terminal','vipps')),
  intent text unique, amount int not null check(amount>0), refunded int not null default 0 check(refunded between 0 and amount),
  submitted timestamptz default now() not null, paid timestamptz, ready timestamptz, updated timestamptz,
  state text not null check(state in ('pending','reserved','rejected','paid')),
  stage smallint not null default 0 check(stage between 0 and 4),
  snapshot jsonb not null, guest text not null, contact text, consent timestamptz, locale text not null,
  constraint paid_number check((state='paid')=(paid is not null and num is not null))
);
create index if not exists kitchen_active on coco.orders (paid) where stage<3 and state='paid';
alter table coco.orders add column if not exists stripe_fee int;
alter table coco.orders add column if not exists needs_release boolean not null default false;
create index if not exists fee_lookup on coco.orders(paid) where state='paid' and stripe_fee is null and channel='stripe';
create index if not exists payment_recovery on coco.orders (submitted) where state in ('pending','reserved');
create table if not exists coco.events (
  id text primary key, processed timestamptz default now() not null
);
create table if not exists coco.refunds (
  id uuid primary key, num int references coco.orders(num), amount int not null check(amount>0),
  created timestamptz not null default now(), actor text not null, sid text unique, state text default 'pending'
);
create table if not exists coco.outbox (
  num int primary key references coco.orders(num), due timestamptz not null,
  state text not null default 'queued', sid text unique
);
create table if not exists coco.audit (
  at timestamptz not null default now(), actor text not null, action text not null, subject text
);
do $$ declare n text; begin
  foreach n in array array['store','staff','records','presence','orders','events','refunds','outbox','audit'] loop
    execute format('alter table coco.%I enable row level security',n);
  end loop;
end $$;
revoke all on all tables in schema coco from public;
revoke all on all sequences in schema coco from public;
