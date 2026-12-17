-- Empty structural copies only. Sandbox events never resolve a public ticket.
-- No LIKE ... REFERENCES is inherited. All relationships and sequences are private.
create schema coco_sandbox;
revoke all on schema coco_sandbox from public;
create table coco_sandbox.store (like coco.store including all);
create table coco_sandbox.presence (like coco.presence including all);
create table coco_sandbox.staff (like coco.staff including all);
create table coco_sandbox.orders (like coco.orders including all);
create table coco_sandbox.pickup_counters (like coco.pickup_counters including all);
create table coco_sandbox.events (like coco.events including all);
create table coco_sandbox.outbox (like coco.outbox including all);
create table coco_sandbox.refunds (like coco.refunds including all);
create table coco_sandbox.audit (like coco.audit including all);
create sequence coco_sandbox.pickup;

-- Exactly one order, regardless of browser, tab, isolate or idempotency key.
create unique index one_sandbox_order on coco_sandbox.orders ((true));
alter table coco_sandbox.orders add constraint sandbox_only check
 (channel='stripe' and truck='taco' and amount=28800);
alter table coco_sandbox.outbox add foreign key (num) references coco_sandbox.orders(num);
alter table coco_sandbox.refunds add foreign key (num) references coco_sandbox.orders(num);

do $$ declare target text; begin
  foreach target in array array['store','presence','staff','orders','pickup_counters','events','outbox','refunds','audit'] loop
    execute format('alter table coco_sandbox.%I enable row level security',target);
  end loop;
  foreach target in array array['public','anon','authenticated'] loop
    if target='public' or exists(select from pg_roles where rolname=target) then
      execute format('revoke all on schema coco_sandbox from %s',target);
      execute format('revoke all on all tables in schema coco_sandbox from %s',target);
      execute format('revoke all on all sequences in schema coco_sandbox from %s',target);
    end if;
  end loop;
end $$;
