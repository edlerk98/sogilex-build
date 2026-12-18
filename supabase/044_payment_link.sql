-- Payment link (2026-12-18): the owner's own payment page (Venmo, Stripe, Square, PayPal, Cash App...). Sogilex takes
-- no payments for them. One link, used in two places:
--   * the published website: the Worker adds "Pay" to the menu bar and points the site's own "Pay now"-style links
--     there when the page is served (worker/sites.js, withExtras), so it works on sites published before this;
--   * invoices: a "Pay online" section with a QR code (assets/invoices.js). For Venmo, PayPal.me and Cash App the
--     invoice's link carries the amount (and for Venmo the invoice number).
-- Kept with the brand kit (one row per person, shared by all tools), like the booking link (043). It's also copied
-- into the invoice details (inv_profile.data.payUrl) so a sent invoice keeps the link it was sent with (inv_send
-- copies inv_profile.data into the invoice).
alter table public.brand_kits add column if not exists pay_url text;
alter table public.brand_kits drop constraint if exists brand_kits_pay_url_check;
alter table public.brand_kits add constraint brand_kits_pay_url_check check (pay_url is null or (
  char_length(pay_url) <= 500
  and pay_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,63}(:[0-9]{1,5})?([/?#][^[:space:]<>"''`\\]*)?$'));

-- Build's and Invoices' "Payment link" box: read and save your own. Empty or null removes it.
create or replace function public.my_pay_link() returns text language sql stable security definer set search_path = '' as $$
  select k.pay_url from public.brand_kits k where k.user_id = auth.uid();
$$;
create or replace function public.set_pay_link(p_url text) returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  u text := nullif(btrim(coalesce(p_url, '')), '');
begin
  if me is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  insert into public.brand_kits (user_id, pay_url, updated_at) values (me, u, now())
  on conflict (user_id) do update set pay_url = excluded.pay_url, updated_at = now();
  -- Keep the invoice details in step (only if they exist; Invoices adds it when it first saves them).
  update public.inv_profile
     set data = case when u is null then data - 'payUrl' else jsonb_set(data, '{payUrl}', to_jsonb(u)) end, updated_at = now()
   where user_id = me;
  return u;
exception when check_violation then
  raise exception 'That doesn''t look like a payment page address. Copy the full link that starts with https://.' using errcode = '22023';
end;
$$;
revoke all on function public.my_pay_link(), public.set_pay_link(text) from public, anon;
grant execute on function public.my_pay_link(), public.set_pay_link(text) to authenticated;

-- For the Worker (public, like site_booking): the payment link of a published site, by its name.
create or replace function public.site_pay(p_slug text) returns text language sql stable security definer set search_path = '' as $$
  select k.pay_url from public.sites x join public.brand_kits k on k.user_id = x.user_id where x.slug = lower(p_slug);
$$;
revoke all on function public.site_pay(text) from public;
grant execute on function public.site_pay(text) to anon, authenticated;
