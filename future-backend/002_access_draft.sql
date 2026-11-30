-- FUTURE BACKEND DRAFT. Server processes own all state-changing order and inventory operations.
begin;
do $$
declare relation text;
begin
  foreach relation in array array['profiles','addresses','brands','categories','products','product_images','product_variants',
    'carts','cart_items','wishlists','wishlist_items','orders','order_items','shipments','reviews']
  loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public, anon, authenticated',relation);
  end loop;
  foreach relation in array array['roles','user_roles','inventory','inventory_movements','payments','payment_events',
    'discounts','discount_redemptions','notifications','audit_logs','store_settings']
  loop
    execute format('alter table private.%I enable row level security',relation);
    execute format('revoke all on private.%I from public, anon, authenticated',relation);
  end loop;
end $$;

grant select on public.brands,public.categories,public.products,public.product_images,public.product_variants to anon,authenticated;
create policy catalog_brands on public.brands for select to anon,authenticated using (true);
create policy catalog_categories on public.categories for select to anon,authenticated using (published);
create policy catalog_products on public.products for select to anon,authenticated using (published and exists (
  select 1 from public.categories c where c.id=category_id and c.published));
create policy catalog_images on public.product_images for select to anon,authenticated using (exists (
  select 1 from public.products p where p.id=product_id));
create policy catalog_variants on public.product_variants for select to anon,authenticated using (active and exists (
  select 1 from public.products p where p.id=product_id));

grant select on public.profiles,public.addresses,public.carts,public.cart_items,public.wishlists,public.wishlist_items,public.orders,public.order_items,public.shipments to authenticated;
grant update(display_name,marketing_opt_in) on public.profiles to authenticated;
grant insert,update,delete on public.addresses to authenticated;
grant select(id,product_id,display_name,rating,body,published,created_at) on public.reviews to anon,authenticated;

create policy own_profile on public.profiles for select to authenticated using (id=(select auth.uid()));
create policy update_own_profile on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy own_addresses on public.addresses for all to authenticated using (profile_id=(select auth.uid())) with check (profile_id=(select auth.uid()));
create policy own_carts on public.carts for select to authenticated using (profile_id=(select auth.uid()));
create policy own_cart_items on public.cart_items for select to authenticated using (exists (
  select 1 from public.carts c where c.id=cart_id and c.profile_id=(select auth.uid())));
create policy own_wishlists on public.wishlists for select to authenticated using (profile_id=(select auth.uid()));
create policy own_wishlist_items on public.wishlist_items for select to authenticated using (exists (
  select 1 from public.wishlists w where w.id=wishlist_id and w.profile_id=(select auth.uid())));
create policy own_orders on public.orders for select to authenticated using (profile_id=(select auth.uid()));
create policy own_order_items on public.order_items for select to authenticated using (exists (
  select 1 from public.orders o where o.id=order_id and o.profile_id=(select auth.uid())));
create policy own_shipments on public.shipments for select to authenticated using (exists (
  select 1 from public.orders o where o.id=order_id and o.profile_id=(select auth.uid())));
create policy published_reviews on public.reviews for select to anon,authenticated using (published and exists (
  select 1 from public.products p where p.id=product_id));
commit;
