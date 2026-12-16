-- num remains the permanent internal key. Customers see a separate Oslo-day number.
alter table coco.orders
  add column order_id uuid not null default gen_random_uuid() unique,
  add column pickup_day date,
  add column pickup_num integer check(pickup_num>0);
update coco.orders set pickup_day=(paid at time zone 'Europe/Oslo')::date,
  pickup_num=num where state='paid';
alter table coco.orders add constraint assigned_pickup check(
  (state='paid' and pickup_day is not null and pickup_num is not null) or
  (state<>'paid' and pickup_day is null and pickup_num is null));
create unique index truck_pickup on coco.orders(truck,pickup_day,pickup_num);
create table coco.pickup_counters(
  truck text not null, day date not null, last_num integer not null check(last_num>0),
  primary key(truck,day)
);
alter table coco.pickup_counters enable row level security;
revoke all on coco.pickup_counters from public;
insert into coco.pickup_counters(truck,day,last_num)
  select truck,pickup_day,max(pickup_num) from coco.orders where state='paid' group by truck,pickup_day;

-- Prior rows represented ready notifications. Do not create historical messages.
alter table coco.outbox
  add column kind text not null default 'ready' check(kind in ('receipt','ready')),
  add column attempts integer not null default 0,
  add column claimed_at timestamptz,
  add column reason text,
  add column delivery_id uuid not null default gen_random_uuid() unique,
  drop constraint outbox_pkey;
alter table coco.outbox add primary key(num,kind);
create unique index sms_provider_id on coco.outbox(sid) where sid is not null;
create index sms_pending on coco.outbox(due) where state='queued';
