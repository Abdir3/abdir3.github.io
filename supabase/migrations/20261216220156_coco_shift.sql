-- Server-only edit trail. Store the changed properties, never a whole menu per toggle.
create table coco.edits (
  rev integer primary key,
  actor text not null,
  edited timestamptz not null default now(),
  origin text not null check(origin in ('manual','voice','kitchen','undo','schedule')),
  reverses integer unique references coco.edits(rev),
  changes jsonb not null check (jsonb_typeof(changes)='array')
);
alter table coco.edits enable row level security;
revoke all on coco.edits from public;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname=r) then
      execute format('revoke all on coco.edits from %I',r);
    end if;
  end loop;
end $$;
create index coco_turnover on coco.orders(paid,truck) where state='paid';
create index coco_records_kind on coco.records(kind,changed desc);
