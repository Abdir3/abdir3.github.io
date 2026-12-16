-- Existing invitations are managers. A kitchen assignment is limited to one truck.
alter table coco.staff add column if not exists truck text
  check (truck ~ '^[a-zA-Z0-9_-]{1,60}$' and truck <> 'both');

-- Keep default-deny RLS. Browser identities never access these tables directly.
-- Local PostgreSQL installations need not have Supabase's API roles.
do $$ declare client_role text; begin
  foreach client_role in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=client_role) then
      execute format('revoke all on schema coco from %I',client_role);
      execute format('revoke all on all tables in schema coco from %I',client_role);
      execute format('revoke all on all sequences in schema coco from %I',client_role);
    end if;
  end loop;
end $$;
