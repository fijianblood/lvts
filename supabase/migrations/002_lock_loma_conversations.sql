-- Closes the old shared answers table to the public. Deletes nothing. Safe to run twice.
-- Run it in the OLD Supabase project, qcphrnyufiiqifsaqjij (SQL Editor), not the new one
-- for Loma accounts (001). It stops with an error if the table isn't there.
alter table if exists public.loma_conversations enable row level security;
do $$
declare p record;
begin
  if to_regclass('public.loma_conversations') is null then
    raise exception 'loma_conversations is not in this project. Open project qcphrnyufiiqifsaqjij and run this there.';
  end if;
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'loma_conversations' loop
    execute format('drop policy %I on public.loma_conversations', p.policyname);
  end loop;
  revoke all on table public.loma_conversations from public, anon, authenticated;
end $$;

-- Check afterwards. Expected: can_read false, can_write false, locked true.
-- select has_table_privilege('anon', 'public.loma_conversations', 'select') as can_read,
--        has_table_privilege('anon', 'public.loma_conversations', 'insert') as can_write,
--        (select relrowsecurity from pg_class where oid = 'public.loma_conversations'::regclass) as locked;
