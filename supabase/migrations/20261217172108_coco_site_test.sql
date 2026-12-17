-- The public Stripe rehearsal uses the managed menu and staff membership.
-- It cannot consume a production pickup number or add a sale to the ledger.
-- Keep the original single-order sandbox and its constraints intact.
create schema coco_site_test;
revoke all on schema coco_site_test from public;
create table coco_site_test.orders (like coco.orders including all);
create table coco_site_test.outbox (like coco.outbox including all);
create table coco_site_test.events (like coco.events including all);
create table coco_site_test.pickup_counters (like coco.pickup_counters including all);
create table coco_site_test.presence (like coco.presence including all);
create table coco_site_test.audit (like coco.audit including all);
-- Distinct internal IDs also protect stale Order Mode tabs across mode changes.
create sequence coco_site_test.pickup start with 1000000000;
alter table coco_site_test.orders add constraint test_card_only
  check (channel='stripe' and (num is null or num>=1000000000));
alter table coco_site_test.outbox add foreign key (num) references coco_site_test.orders(num) on delete cascade;
create index test_order_window on coco_site_test.orders(submitted);
do $$ declare target text; begin
  foreach target in array array['orders','outbox','events','pickup_counters','presence','audit'] loop
    execute format('alter table coco_site_test.%I enable row level security',target);
  end loop;
  foreach target in array array['public','anon','authenticated'] loop
    if target='public' or exists(select from pg_roles where rolname=target) then
      execute format('revoke all on schema coco_site_test from %s',target);
      execute format('revoke all on all tables in schema coco_site_test from %s',target);
      execute format('revoke all on all sequences in schema coco_site_test from %s',target);
    end if;
  end loop;
end $$;
