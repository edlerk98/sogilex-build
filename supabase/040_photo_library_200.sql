-- 040 (2026-11-30): the photo library holds up to 200 photos per person (was 60, 009). Owner approved, for Products
-- (up to 3 photos per item). Builds still look at the newest 60 (build-site/edit-site), which is plenty for one page.
create or replace function public.photo_count_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.site_photos p where p.user_id = auth.uid()) < 200;
$$;
revoke all on function public.photo_count_ok() from public, anon;
grant execute on function public.photo_count_ok() to authenticated;
