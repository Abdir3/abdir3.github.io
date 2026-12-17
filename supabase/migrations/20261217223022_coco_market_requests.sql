-- Requests contain a public directory entry and a fixed radius only. The bot
-- has no read access to staff records, applications or general database APIs.
create table coco.market_requests (
  id uuid primary key default gen_random_uuid(),
  created timestamptz not null default clock_timestamp(),
  area jsonb not null,
  report uuid references coco.market_reports(id),
  cancelled timestamptz,
  check (report is null or cancelled is null)
);
create index active_market_requests on coco.market_requests(created)
  where report is null and cancelled is null;
create index market_requests_report on coco.market_requests(report)
  where report is not null;
alter table coco.market_requests enable row level security;
revoke all on coco.market_requests from public;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname=r) then
      execute format('revoke all on coco.market_requests from %I',r);
    end if;
  end loop;
end $$;
