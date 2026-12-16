-- Private leads, atomic daily research allowance and owner-reviewed applications.
create table coco.research_usage (
  day date primary key,
  calls integer not null check (calls between 0 and 8),
  searched boolean not null default false
);
create table coco.market_leads (
  id uuid primary key default gen_random_uuid(),
  locator text not null unique,
  data jsonb not null,
  checked timestamptz not null default now()
);
create table coco.applications (
  id uuid primary key default gen_random_uuid(),
  market uuid not null references coco.records(id),
  actor text not null,
  reviewed_by text,
  created timestamptz not null default now(),
  changed timestamptz not null default now(),
  market_changed timestamptz not null,
  state text not null check (state in ('draft','sending','sent','unknown','failed')),
  contents jsonb not null,
  sent timestamptz,
  receipt text unique
);
create unique index coco_one_delivery on coco.applications(market)
  where state in ('sending','sent','unknown');
create index coco_last_draft on coco.applications(market,created desc);
alter table coco.research_usage enable row level security;
alter table coco.market_leads enable row level security;
alter table coco.applications enable row level security;
revoke all on coco.research_usage,coco.market_leads,coco.applications from public;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname=r) then
      execute format('revoke all on coco.research_usage,coco.market_leads,coco.applications from %I',r);
    end if;
  end loop;
end $$;
