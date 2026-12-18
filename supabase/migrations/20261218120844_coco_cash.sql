-- Take a pickup number at cash checkout. Only payment assigns the internal
-- ticket number, paid time and queue position. No new grants or public tables.
do $cash$
declare target text;
begin
  foreach target in array array['coco','coco_site_test'] loop
    execute format($sql$
      alter table %I.orders
        drop constraint orders_channel_check,
        drop constraint assigned_pickup,
        add constraint orders_channel_check check (channel in ('stripe','terminal','vipps','cash')),
        add constraint cash_payment check (channel <> 'cash' or (
          intent is null and not needs_release and refunded=0 and stripe_fee is null and
          (state='paid' or (state in ('pending','rejected') and stage=0 and num is null and paid is null))
        )),
        add constraint assigned_pickup check (
          case when state='paid' or (channel='cash' and state='pending')
            then pickup_day is not null and pickup_num is not null
            else pickup_day is null and pickup_num is null end)
    $sql$,target);
    execute format($sql$
      create index cash_waiting on %I.orders(submitted,truck) where channel='cash' and state='pending'
    $sql$,target);
  end loop;
end $cash$;

-- Preserve the two provider-specific test constraints and the isolated D range.
alter table coco_site_test.orders
  drop constraint test_payments_only,
  add constraint test_payments_only check (
    (num is null or num >= 1000000000)
    and (channel = 'stripe' or (
      channel = 'vipps'
      and snapshot @> '{"siteTest":true}'::jsonb
      and (intent = 'coco-test-' || order_id::text or (intent is null and state in ('pending','rejected')))
      and (state not in ('reserved','paid') or intent is not null)
    ) or (channel='cash' and snapshot @> '{"siteTest":true}'::jsonb))
  );
