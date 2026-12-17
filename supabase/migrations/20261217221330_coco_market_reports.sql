-- Only the Edge receiver can write signed research. No customer, staff or
-- application data is exposed via the bot's upload URL.
create table coco.market_reports (
  id uuid primary key,
  digest text not null check (length(digest) = 64),
  created timestamptz not null,
  received timestamptz not null default clock_timestamp(),
  summary text not null check (char_length(summary) <= 1200),
  receipt jsonb not null,
  findings jsonb not null check (jsonb_array_length(findings) <= 100)
);
create index market_reports_recent on coco.market_reports(received desc, id desc);
alter table coco.market_reports enable row level security;
revoke all on coco.market_reports from public;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname=r) then
      execute format('revoke all on coco.market_reports from %I',r);
    end if;
  end loop;
end $$;
