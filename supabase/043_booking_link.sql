-- Booking link (2026-12-04): the owner's own booking page (Booksy, Square, Vagaro, Squire, Calendly...). Sogilex doesn't
-- take bookings itself. When it's set, the Worker adds "Book now" to the published website when the page is served
-- (worker/sites.js, withExtras), so it works on sites published before this and goes away when the link is removed.
-- Kept with the brand kit (one row per person, shared by all tools), so it survives unpublishing and republishing.
alter table public.brand_kits add column if not exists booking_url text;
alter table public.brand_kits drop constraint if exists brand_kits_booking_url_check;
alter table public.brand_kits add constraint brand_kits_booking_url_check check (booking_url is null or (
  char_length(booking_url) <= 500
  and booking_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,63}(:[0-9]{1,5})?([/?#][^[:space:]<>"''`\\]*)?$'));

-- Build's "Booking link" box: read and save your own. Empty or null removes it.
create or replace function public.my_booking_link() returns text language sql stable security definer set search_path = '' as $$
  select k.booking_url from public.brand_kits k where k.user_id = auth.uid();
$$;
create or replace function public.set_booking_link(p_url text) returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  u text := nullif(btrim(coalesce(p_url, '')), '');
begin
  if me is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  insert into public.brand_kits (user_id, booking_url, updated_at) values (me, u, now())
  on conflict (user_id) do update set booking_url = excluded.booking_url, updated_at = now();
  return u;
exception when check_violation then
  raise exception 'That doesn''t look like a booking page address. Copy the full link that starts with https://.' using errcode = '22023';
end;
$$;
revoke all on function public.my_booking_link(), public.set_booking_link(text) from public, anon;
grant execute on function public.my_booking_link(), public.set_booking_link(text) to authenticated;

-- For the Worker (public, like site_live): the booking link of a published site, by its name.
create or replace function public.site_booking(p_slug text) returns text language sql stable security definer set search_path = '' as $$
  select k.booking_url from public.sites x join public.brand_kits k on k.user_id = x.user_id where x.slug = lower(p_slug);
$$;
revoke all on function public.site_booking(text) from public;
grant execute on function public.site_booking(text) to anon, authenticated;
