-- 041 (2026-11-30): Products for any kind of business (owner: "it could be anything that a shop could sell").
-- shop_check now also accepts: options the owner names (up to 2 per item: label + up to 16 choices), one button text
-- for the page (Buy, Order, Book, Get a quote, Contact us), a page link used by items without their own, and the look
-- (accent color, light/dark, grid/list, photo shape). Links may be https://, mailto: or tel: (a service business may
-- want "Contact us" to open email or a phone call). Lists saved before (sizes, colors) are still accepted.
create or replace function public.shop_check(p jsonb) returns void language plpgsql immutable set search_path = '' as $$
declare
  c jsonb; it jsonb; v jsonb; o jsonb; n_items int := 0; t text; lk jsonb;
  link_re constant text := '^(https://[^\s<>"''`]+|mailto:[^\s<>"''`@]+@[^\s<>"''`@]+|tel:\+?[0-9 ().-]{7,20})$';
begin
  if jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'categories') <> 'array' then raise exception 'That product list couldn''t be read.'; end if;
  if pg_column_size(p) >= 300000 then raise exception 'That product list is too long to put online.'; end if;
  if jsonb_array_length(p -> 'categories') > 20 then raise exception 'Use 20 categories at most.'; end if;
  if char_length(coalesce(p ->> 'name', '')) > 60 or char_length(coalesce(p ->> 'intro', '')) > 160 then raise exception 'The page title or the line under it is too long.'; end if;
  if coalesce(p ->> 'button', 'Buy') not in ('Buy', 'Order', 'Book', 'Get a quote', 'Contact us') then raise exception 'Choose a button text from the list.'; end if;
  t := coalesce(p ->> 'link', '');
  if t <> '' and (t !~ link_re or char_length(t) > 500) then
    raise exception 'The page link must start with https://, mailto: or tel:.';
  end if;
  lk := coalesce(p -> 'look', '{}'::jsonb);
  if jsonb_typeof(lk) <> 'object'
     or coalesce(lk ->> 'accent', 'logo') !~ '^(logo|#[0-9a-fA-F]{6})$'
     or coalesce(lk ->> 'bg', 'light') not in ('light', 'dark')
     or coalesce(lk ->> 'layout', 'grid') not in ('grid', 'list')
     or coalesce(lk ->> 'shape', 'square') not in ('square', 'tall', 'wide') then
    raise exception 'That look couldn''t be read.';
  end if;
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
      -- Options the owner names (041), and the older fixed lists (039).
      if jsonb_typeof(coalesce(it -> 'options', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(it -> 'options', '[]'::jsonb)) > 2 then
        raise exception 'Use 2 options per item at most.';
      end if;
      for o in select * from jsonb_array_elements(coalesce(it -> 'options', '[]'::jsonb)) loop
        if jsonb_typeof(o) <> 'object' or char_length(coalesce(o ->> 'label', '')) > 24
           or jsonb_typeof(coalesce(o -> 'values', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(o -> 'values', '[]'::jsonb)) > 16 then
          raise exception 'Each option can have a name of 24 characters and 16 choices at most.';
        end if;
        for v in select * from jsonb_array_elements(coalesce(o -> 'values', '[]'::jsonb)) loop
          if jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 24 then raise exception 'Each choice can be 24 characters at most.'; end if;
        end loop;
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
      if t <> '' and (t !~ link_re or char_length(t) > 500) then
        raise exception 'A link must start with https://, mailto: or tel: (for example your Square or Etsy page).';
      end if;
    end loop;
  end loop;
end $$;
revoke all on function public.shop_check(jsonb) from public;
grant execute on function public.shop_check(jsonb) to authenticated;
