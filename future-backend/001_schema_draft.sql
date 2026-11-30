-- FUTURE BACKEND DRAFT. Review before generating real migrations.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 80),
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now()
);
create table private.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('customer','support','inventory','catalog','fulfillment','marketing','administrator'))
);
create table private.user_roles (
  profile_id uuid references public.profiles(id) on delete cascade,
  role_id uuid references private.roles(id) on delete cascade,
  primary key(profile_id,role_id)
);
create index user_roles_role_idx on private.user_roles(role_id);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  label text not null,
  street text not null,
  city text not null,
  region text not null,
  postal_code text not null check (postal_code ~ '^[0-9]{4}$'),
  country char(2) not null default 'PH' check (country='PH')
);
create index addresses_owner_idx on public.addresses(profile_id);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique
);
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id),
  slug text not null unique,
  name text not null,
  published boolean not null default false,
  check (id is distinct from parent_id)
);
create index categories_parent_idx on public.categories(parent_id);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id),
  category_id uuid not null references public.categories(id),
  sku text not null unique,
  slug text not null unique,
  name text not null,
  description text not null,
  price_minor bigint not null check (price_minor>0),
  sale_price_minor bigint check (sale_price_minor>0 and sale_price_minor<price_minor),
  currency char(3) not null default 'PHP' check (currency='PHP'),
  specs jsonb not null default '{}' check (jsonb_typeof(specs)='object'),
  warranty_months smallint not null default 12 check (warranty_months>=0),
  tags text[] not null default '{}',
  featured boolean not null default false,
  published boolean not null default false,
  version bigint not null default 1 check (version>0),
  created_at timestamptz not null default now()
);
create index products_category_idx on public.products(category_id,created_at desc,id);
create index products_brand_idx on public.products(brand_id);
create index products_search_idx on public.products using gin(to_tsvector('simple',name || ' ' || description || ' ' || sku));
create index products_public_price_idx on public.products((coalesce(sale_price_minor,price_minor)),id) where published;
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_key text not null unique,
  alt_text text not null,
  sort_order smallint not null check (sort_order>=0),
  unique(product_id,sort_order)
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  sku text not null unique,
  name text not null,
  attributes jsonb not null default '{}' check (jsonb_typeof(attributes)='object'),
  price_delta_minor bigint not null default 0 check (price_delta_minor>=0),
  active boolean not null default true,
  unique(product_id,name)
);

create table private.inventory (
  variant_id uuid primary key references public.product_variants(id),
  on_hand integer not null default 0 check (on_hand>=0),
  reserved integer not null default 0 check (reserved>=0 and reserved<=on_hand),
  version bigint not null default 1 check (version>0)
);
create table private.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references private.inventory(variant_id),
  actor_id uuid references public.profiles(id) on delete set null,
  reason text not null,
  on_hand_delta integer not null default 0,
  reserved_delta integer not null default 0,
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  check (on_hand_delta<>0 or reserved_delta<>0)
);
create index movements_variant_idx on private.inventory_movements(variant_id,created_at desc);

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  version bigint not null default 1 check (version>0),
  updated_at timestamptz not null default now()
);
create table public.cart_items (
  cart_id uuid references public.carts(id) on delete cascade,
  variant_id uuid references public.product_variants(id),
  quantity smallint not null check (quantity between 1 and 99),
  primary key(cart_id,variant_id)
);
create index cart_items_variant_idx on public.cart_items(variant_id);
create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade
);
create table public.wishlist_items (
  wishlist_id uuid references public.wishlists(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(wishlist_id,product_id)
);
create index wishlist_items_product_idx on public.wishlist_items(product_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  reference text not null unique,
  idempotency_key text not null,
  request_fingerprint text not null,
  status text not null check (status in ('pending','paid','cancelled','fulfilled','refunded')),
  currency char(3) not null default 'PHP' check (currency='PHP'),
  subtotal_minor bigint not null check (subtotal_minor>=0),
  discount_minor bigint not null check (discount_minor between 0 and subtotal_minor),
  shipping_minor bigint not null check (shipping_minor>=0),
  total_minor bigint generated always as (subtotal_minor-discount_minor+shipping_minor) stored,
  shipping_snapshot jsonb not null check (jsonb_typeof(shipping_snapshot)='object'),
  reservation_expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique(profile_id,idempotency_key)
);
create index orders_profile_created_idx on public.orders(profile_id,created_at desc,id);
create index orders_pending_expiry_idx on public.orders(reservation_expires_at) where status='pending';
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  variant_id uuid not null references public.product_variants(id),
  sku_snapshot text not null,
  name_snapshot text not null,
  variant_snapshot text not null,
  quantity smallint not null check (quantity between 1 and 99),
  unit_price_minor bigint not null check (unit_price_minor>=0),
  unique(order_id,variant_id)
);
create index order_items_variant_idx on public.order_items(variant_id);
create table private.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  provider text not null,
  provider_ref text not null,
  status text not null check (status in ('pending','captured','failed','refunded')),
  amount_minor bigint not null check (amount_minor>=0),
  currency char(3) not null check (currency='PHP'),
  updated_at timestamptz not null default now(),
  unique(provider,provider_ref)
);
create index payments_order_idx on private.payments(order_id);
create table private.payment_events (
  provider text,
  event_id text,
  received_at timestamptz not null default now(),
  primary key(provider,event_id)
);
create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  provider text not null,
  tracking_reference text,
  status text not null check (status in ('confirmed','packed','in_transit','delivered','exception')),
  updated_at timestamptz not null default now(),
  unique(provider,tracking_reference)
);
create index shipments_order_idx on public.shipments(order_id);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  author_id uuid references public.profiles(id) on delete set null,
  purchase_item_id uuid not null unique references public.order_items(id),
  display_name text not null,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 10 and 2000),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create index reviews_public_idx on public.reviews(product_id,created_at desc,id) where published;
create index reviews_author_idx on public.reviews(author_id);
create table private.discounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,32}$'),
  percent smallint check (percent between 1 and 100),
  amount_minor bigint check (amount_minor>0),
  minimum_minor bigint not null default 0 check (minimum_minor>=0),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at>starts_at),
  max_redemptions integer check (max_redemptions>0),
  enabled boolean not null default true,
  check (num_nonnulls(percent,amount_minor)=1)
);
create table private.discount_redemptions (
  discount_id uuid references private.discounts(id),
  order_id uuid unique references public.orders(id),
  profile_id uuid references public.profiles(id) on delete set null,
  amount_minor bigint not null check (amount_minor>=0),
  created_at timestamptz not null default now(),
  primary key(discount_id,order_id)
);
create index redemption_customer_idx on private.discount_redemptions(discount_id,profile_id);
create table private.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id),
  template text not null,
  status text not null default 'queued' check (status in ('queued','sent','failed')),
  dedupe_key text not null unique,
  attempts smallint not null default 0 check (attempts>=0),
  next_attempt_at timestamptz not null default now()
);
create index notifications_queue_idx on private.notifications(next_attempt_at) where status='queued';
create table private.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  subject_id uuid,
  request_id uuid not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_subject_idx on private.audit_logs(subject_id,created_at desc);
create table private.store_settings (
  key text primary key,
  value jsonb not null,
  version bigint not null default 1 check (version>0),
  modified_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
commit;
