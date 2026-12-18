-- Scope the online wallet to the public test ledger. Existing Vipps entries
-- in coco.orders describe payments taken by staff at the counter.
alter table coco_site_test.orders
  drop constraint test_card_only,
  add constraint test_payments_only check (
    (num is null or num >= 1000000000)
    and (channel = 'stripe' or (
      channel = 'vipps'
      and snapshot @> '{"siteTest":true}'::jsonb
      and (intent = 'coco-test-' || order_id::text or (intent is null and state in ('pending','rejected')))
      and (state not in ('reserved','paid') or intent is not null)
    ))
  );
create index test_wallet_recovery on coco_site_test.orders(updated)
  where channel = 'vipps' and (state in ('pending','reserved') or needs_release);
