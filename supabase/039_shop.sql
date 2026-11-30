-- 039 (2026-11-30): Products. A list of products (or services) in categories, shown at <name>.sogilex.net/shop.
-- Owner approved: plans with publishing (Beta, Do it yourself, done-for-you website plans, Team, Complimentary), up to
-- 100 items with up to 3 photos each, page called "Shop". Selling happens on the owner's own payment page: each item
-- may carry a Buy link (https only). No cart, checkout, stock or shipping here.
-- Same pattern as Menus (005/011): the owner's draft in `shops`, the public copy in `online_shops`, built into a page
-- by the Worker from this text (everything escaped). Prices are text, exactly as typed.
-- The Shop page lives on the owner's own address: their published website's name, or their online menu's. So no new
-- names are claimed here and publish_site/publish_menu need no change; public_shop also checks the name is still
-- theirs. Safe to re-run.

create table if not exists public.shops (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 300000),
  updated_at timestamptz not null default now()
);
alter table public.shops enable row level security;
drop policy if exists "shops: read own" on public.shops;
drop policy if exists "shops: insert own" on public.shops;
drop policy if exists "shops: update own" on public.shops;
drop policy if exists "shops: delete own" on public.shops;
create policy "shops: read own" on public.shops for select to authenticated using (user_id = (select auth.uid()));
create policy "shops: insert own" on public.shops for insert to authenticated with check (user_id = (select auth.uid()));
create policy "shops: update own" on public.shops for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "shops: delete own" on public.shops for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.shops from anon, authenticated;
grant select, insert, update, delete on public.shops to authenticated;

create table if not exists public.online_shops (
  user_id uuid primary key references auth.users (id) on delete cascade,
  slug text not null unique,
  data jsonb not null check (pg_column_size(data) < 300000),
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.online_shops enable row level security;
drop policy if exists "online_shops: read own" on public.online_shops;
create policy "online_shops: read own" on public.online_shops for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.online_shops from anon, authenticated;
grant select on public.online_shops to authenticated;

-- Checks a product list before it goes online. Raises a plain-words error for the owner.
create or replace function public.shop_check(p jsonb) returns void language plpgsql immutable set search_path = '' as $$
declare
  c jsonb; it jsonb; v jsonb; n_items int := 0; t text;
begin
  if jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'categories') <> 'array' then raise exception 'That product list couldn''t be read.'; end if;
  if pg_column_size(p) >= 300000 then raise exception 'That product list is too long to put online.'; end if;
  if jsonb_array_length(p -> 'categories') > 20 then raise exception 'Use 20 categories at most.'; end if;
  for c in select * from jsonb_array_elements(p -> 'categories') loop
    if jsonb_typeof(c) <> 'object' or jsonb_typeof(coalesce(c -> 'items', '[]'::jsonb)) <> 'array' then raise exception 'That product list couldn''t be read.'; end if;
    if char_length(coalesce(c ->> 'name', '')) > 60 then raise exception 'Category names can be 60 characters at most.'; end if;
    for it in select * from jsonb_array_elements(coalesce(c -> 'items', '[]'::jsonb)) loop
      n_items := n_items + 1;
      if n_items > 100 then raise exception 'Use 100 items at most.'; end if;
      if jsonb_typeof(it) <> 'object' then raise exception 'That product list couldn''t be read.'; end if;
      if char_length(coalesce(it ->> 'name', '')) > 80 then raise exception 'Item names can be 80 characters at most.'; end if;
      if char_length(coalesce(it ->> 'price', '')) > 24 then raise exception 'Prices can be 24 characters at most.'; end if;
      if char_length(coalesce(it ->> 'desc', '')) > 400 then raise exception 'Item descriptions can be 400 characters at most.'; end if;
      if jsonb_typeof(coalesce(it -> 'photos', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(it -> 'photos', '[]'::jsonb)) > 3 then
        raise exception 'Use 3 photos per item at most.';
      end if;
      for v in select * from jsonb_array_elements(coalesce(it -> 'photos', '[]'::jsonb)) loop
        if jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'That product list couldn''t be read.'; end if;
      end loop;
      foreach t in array array['sizes', 'colors'] loop
        if jsonb_typeof(coalesce(it -> t, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(it -> t, '[]'::jsonb)) > 16 then
          raise exception 'Use 16 sizes and 16 colors per item at most.';
        end if;
        for v in select * from jsonb_array_elements(coalesce(it -> t, '[]'::jsonb)) loop
          if jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 24 then raise exception 'Each size or color can be 24 characters at most.'; end if;
        end loop;
      end loop;
      t := coalesce(it ->> 'buy', '');
      if t <> '' and (t !~ '^https://[^\s<>"]+$' or char_length(t) > 500) then
        raise exception 'A Buy link must be a full web address starting with https:// (for example your Square or Etsy page).';
      end if;
    end loop;
  end loop;
end $$;

-- Put the product list online (or update it). The name is the owner's website's, or else their online menu's.
create or replace function public.publish_shop(p_data jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not public.can_publish(me) then
    raise exception 'A Shop page isn''t included in your plan. Choose a plan with publishing in Your account.';
  end if;
  select x.slug into s from public.sites x where x.user_id = me;
  if s is null then select m.slug into s from public.online_menus m where m.user_id = me; end if;
  if s is null then raise exception 'Publish your website first: your Shop page goes on it.'; end if;
  perform public.shop_check(p_data);
  insert into public.online_shops (user_id, slug, data, published_at, updated_at) values (me, s, p_data, now(), now())
  on conflict (user_id) do update set slug = excluded.slug, data = excluded.data, updated_at = now();
  return json_build_object('slug', s, 'url', 'https://' || s || '.sogilex.net/shop');
end $$;

create or replace function public.unpublish_shop() returns text language sql security definer set search_path = '' as $$
  delete from public.online_shops where user_id = auth.uid() returning slug;
$$;

-- For the Products page: may this person publish, is the Shop online, and the name it would use.
create or replace function public.my_shop() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'can_publish', public.can_publish(auth.uid()),
    'slug', (select o.slug from public.online_shops o where o.user_id = auth.uid()),
    'updated_at', (select o.updated_at from public.online_shops o where o.user_id = auth.uid()),
    'site_slug', (select x.slug from public.sites x where x.user_id = auth.uid()),
    'menu_slug', (select m.slug from public.online_menus m where m.user_id = auth.uid()));
$$;

-- For the Worker (public): a published Shop's text and the owner's logo and logo colors. Only while their plan includes
-- publishing (034's rule) and while the name is still theirs (their website or online menu).
create or replace function public.public_shop(p_slug text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('data', o.data, 'logo', k.logo, 'colors', coalesce(k.colors, '[]'::jsonb))
  from public.online_shops o left join public.brand_kits k on k.user_id = o.user_id
  where o.slug = lower(p_slug) and public.can_publish(o.user_id)
    and (exists (select 1 from public.sites x where x.slug = o.slug and x.user_id = o.user_id)
      or exists (select 1 from public.online_menus m where m.slug = o.slug and m.user_id = o.user_id));
$$;

revoke all on function public.shop_check(jsonb) from public;
revoke all on function public.publish_shop(jsonb) from public, anon;
revoke all on function public.unpublish_shop() from public, anon;
revoke all on function public.my_shop() from public, anon;
revoke all on function public.public_shop(text) from public;
grant execute on function public.shop_check(jsonb) to authenticated;
grant execute on function public.publish_shop(jsonb) to authenticated;
grant execute on function public.unpublish_shop() to authenticated;
grant execute on function public.my_shop() to authenticated;
grant execute on function public.public_shop(text) to anon, authenticated;
