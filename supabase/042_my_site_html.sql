-- 042 (2026-11-30): the Shop editor shows the owner's items on their own published website ("On your website").
-- Returns the HTML of the build that is currently published, to its owner only (like my_build, but without knowing
-- which build is live). Read-only; nothing new is exposed: the owner can already read every build of theirs.
create or replace function public.my_site_html() returns text language sql stable security definer set search_path = '' as $$
  select o.html from public.sites x join public.build_outputs o on o.build_id = x.build_id and o.user_id = x.user_id
  where x.user_id = auth.uid();
$$;
revoke all on function public.my_site_html() from public, anon;
grant execute on function public.my_site_html() to authenticated;
