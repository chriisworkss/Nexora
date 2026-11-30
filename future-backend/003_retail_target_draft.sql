-- PROPOSED TENANT-SCOPED TARGET. Review, reconcile phase 1 data and generate a
-- real migration before use. No browser grants and no migration execution.
begin;
create schema if not exists retail;
revoke all on schema retail from public, anon, authenticated;

create table retail.organizations (
  id uuid primary key default gen_random_uuid(), slug text not null unique,
  name text not null, created_at timestamptz not null default now()
);
create table retail.organization_members (
  organization_id uuid references retail.organizations(id), profile_id uuid references public.profiles(id),
  active boolean not null default true, primary key(organization_id,profile_id)
);
create index organization_members_profile_idx on retail.organization_members(profile_id,organization_id);
create table retail.branches (
  organization_id uuid references retail.organizations(id), id uuid default gen_random_uuid(),
  code text not null, name text not null, address jsonb not null, hours jsonb not null,
  active boolean not null default true, primary key(organization_id,id), unique(organization_id,code)
);
create table retail.warehouses (
  organization_id uuid, branch_id uuid, fulfillment_enabled boolean not null default false,
  primary key(organization_id,branch_id), foreign key(organization_id,branch_id) references retail.branches
);
create table retail.roles (
  organization_id uuid references retail.organizations(id), id uuid default gen_random_uuid(),
  name text not null, primary key(organization_id,id), unique(organization_id,name)
);
create table retail.permissions (code text primary key, description text not null);
create table retail.role_permissions (
  organization_id uuid, role_id uuid, permission_code text references retail.permissions(code),
  primary key(organization_id,role_id,permission_code), foreign key(organization_id,role_id) references retail.roles
);
create table retail.employees (
  organization_id uuid, id uuid default gen_random_uuid(), profile_id uuid not null,
  employee_code text not null, role_id uuid not null, display_name text not null,
  active boolean not null default true, primary key(organization_id,id), unique(organization_id,employee_code),
  unique(organization_id,profile_id),
  foreign key(organization_id,profile_id) references retail.organization_members,
  foreign key(organization_id,role_id) references retail.roles
);
create table retail.employee_branches (
  organization_id uuid, employee_id uuid, branch_id uuid,
  primary key(organization_id,employee_id,branch_id),
  foreign key(organization_id,employee_id) references retail.employees,
  foreign key(organization_id,branch_id) references retail.branches
);
create index employee_branches_scope_idx on retail.employee_branches(organization_id,branch_id,employee_id);

-- Phase 1 product identity remains stable through tenant-scoped assignments.
-- Do not reuse a public product row between organizations without redesigning writes.
alter table public.product_variants add constraint product_variants_parent_identity unique(product_id,id);
create table retail.products (
  organization_id uuid references retail.organizations(id), product_id uuid references public.products(id),
  primary key(organization_id,product_id), unique(product_id)
);
create table retail.product_variants (
  organization_id uuid, id uuid, product_id uuid not null, barcode text not null,
  primary key(organization_id,id), unique(organization_id,barcode),
  foreign key(organization_id,product_id) references retail.products,
  foreign key(product_id,id) references public.product_variants(product_id,id)
);
create index retail_variants_product_idx on retail.product_variants(organization_id,product_id);

create table retail.customers (
  organization_id uuid references retail.organizations(id), id uuid default gen_random_uuid(),
  profile_id uuid references public.profiles(id), display_name text not null, segment text, notes text,
  primary key(organization_id,id), unique(organization_id,profile_id)
);
create table retail.loyalty_accounts (
  organization_id uuid, customer_id uuid, tier text not null check (tier in ('member','plus','elite')),
  points bigint not null check (points>=0), primary key(organization_id,customer_id),
  foreign key(organization_id,customer_id) references retail.customers
);
create table retail.loyalty_transactions (
  organization_id uuid, id uuid default gen_random_uuid(), customer_id uuid not null,
  points_delta bigint not null check (points_delta<>0), reason text not null,
  reference uuid not null, created_at timestamptz not null default now(), primary key(organization_id,id),
  unique(organization_id,customer_id,reference,reason),
  foreign key(organization_id,customer_id) references retail.loyalty_accounts
);
create table retail.cash_registers (
  organization_id uuid, id uuid default gen_random_uuid(), branch_id uuid not null,
  name text not null, active boolean not null default true, primary key(organization_id,id),
  unique(organization_id,branch_id,id), unique(organization_id,branch_id,name),
  foreign key(organization_id,branch_id) references retail.branches
);
create table retail.cashier_shifts (
  organization_id uuid, id uuid default gen_random_uuid(), branch_id uuid not null, register_id uuid not null,
  cashier_id uuid not null, opened_at timestamptz not null default now(), closed_at timestamptz,
  opening_minor bigint not null check(opening_minor>=0), actual_minor bigint check(actual_minor>=0),
  expected_minor bigint, primary key(organization_id,id), unique(organization_id,branch_id,id),
  check ((closed_at is null and actual_minor is null and expected_minor is null) or
         (closed_at>=opened_at and actual_minor is not null and expected_minor is not null)),
  foreign key(organization_id,branch_id,register_id) references retail.cash_registers(organization_id,branch_id,id),
  foreign key(organization_id,cashier_id,branch_id) references retail.employee_branches(organization_id,employee_id,branch_id)
);
create unique index unique_open_register on retail.cashier_shifts(organization_id,register_id) where closed_at is null;
create unique index unique_open_cashier on retail.cashier_shifts(organization_id,cashier_id) where closed_at is null;
create table retail.cash_movements (
  organization_id uuid, id uuid default gen_random_uuid(), shift_id uuid not null,
  direction text not null check(direction in ('deposit','withdrawal')), amount_minor bigint not null check(amount_minor>0),
  reason text not null, at timestamptz not null default now(), primary key(organization_id,id),
  foreign key(organization_id,shift_id) references retail.cashier_shifts
);
create index cash_movements_shift_idx on retail.cash_movements(organization_id,shift_id,at);

create table retail.orders (
  organization_id uuid, id uuid default gen_random_uuid(), branch_id uuid not null, customer_id uuid,
  shift_id uuid, channel text not null check(channel in ('online','pos','manual')),
  status text not null check(status in ('draft','pending','confirmed','processing','ready_for_pickup','shipped','delivered','completed','cancelled','returned','partially_returned')),
  payment_status text not null check(payment_status in ('pending','paid','voided','partially_refunded','refunded')),
  fulfillment_status text not null check(fulfillment_status in ('unfulfilled','reserved','fulfilled','cancelled')),
  reference text not null, idempotency_key uuid not null, request_fingerprint text not null, version bigint not null default 1,
  currency char(3) not null default 'PHP' check(currency='PHP'),
  subtotal_minor bigint not null check(subtotal_minor>=0), discount_minor bigint not null check(discount_minor between 0 and subtotal_minor),
  tax_minor bigint not null check(tax_minor between 0 and subtotal_minor-discount_minor),
  shipping_minor bigint not null default 0 check(shipping_minor>=0),
  total_minor bigint generated always as (subtotal_minor-discount_minor+shipping_minor) stored,
  created_at timestamptz not null default now(), primary key(organization_id,id),
  unique(organization_id,branch_id,id), unique(organization_id,reference), unique(organization_id,idempotency_key),
  foreign key(organization_id,branch_id) references retail.branches,
  foreign key(organization_id,customer_id) references retail.customers,
  foreign key(organization_id,branch_id,shift_id) references retail.cashier_shifts(organization_id,branch_id,id),
  check(channel='online' or shift_id is not null)
);
create index retail_orders_branch_date_idx on retail.orders(organization_id,branch_id,created_at desc);
create index retail_orders_customer_date_idx on retail.orders(organization_id,customer_id,created_at desc);
create table retail.order_items (
  organization_id uuid, order_id uuid, variant_id uuid, quantity integer not null check(quantity>0),
  sku_snapshot text not null, name_snapshot text not null, category_snapshot text not null,
  unit_price_minor bigint not null check(unit_price_minor>=0), unit_cost_minor bigint not null check(unit_cost_minor>=0),
  discount_minor bigint not null check(discount_minor between 0 and unit_price_minor*quantity),
  tax_minor bigint not null check(tax_minor between 0 and unit_price_minor*quantity-discount_minor),
  primary key(organization_id,order_id,variant_id),
  foreign key(organization_id,order_id) references retail.orders,
  foreign key(organization_id,variant_id) references retail.product_variants
);
create table retail.payments (
  organization_id uuid, id uuid default gen_random_uuid(), order_id uuid not null, method text not null,
  state text not null check(state in ('pending','captured','failed','voided')),
  amount_minor bigint not null check(amount_minor>=0), tendered_minor bigint check(tendered_minor>=amount_minor),
  provider text, provider_ref text, created_at timestamptz not null default now(),
  primary key(organization_id,id), unique(organization_id,order_id,id), unique(organization_id,provider,provider_ref),
  foreign key(organization_id,order_id) references retail.orders
);
create table retail.returns (
  organization_id uuid, id uuid default gen_random_uuid(), order_id uuid not null, branch_id uuid not null,
  shift_id uuid, idempotency_key uuid not null, request_fingerprint text not null, reason text not null,
  at timestamptz not null default now(), primary key(organization_id,id),
  unique(organization_id,id,idempotency_key), unique(organization_id,idempotency_key), unique(organization_id,id,order_id),
  foreign key(organization_id,branch_id,order_id) references retail.orders(organization_id,branch_id,id),
  foreign key(organization_id,branch_id,shift_id) references retail.cashier_shifts(organization_id,branch_id,id)
);
create index retail_returns_order_idx on retail.returns(organization_id,order_id,at);
create table retail.return_items (
  organization_id uuid, return_id uuid, order_id uuid not null, variant_id uuid,
  quantity integer not null check(quantity>0), condition text not null check(condition in ('sellable','damaged')),
  restock boolean not null, amount_minor bigint not null check(amount_minor>=0),
  tax_minor bigint not null check(tax_minor between 0 and amount_minor),
  primary key(organization_id,return_id,variant_id),
  foreign key(organization_id,return_id,order_id) references retail.returns(organization_id,id,order_id),
  foreign key(organization_id,order_id,variant_id) references retail.order_items
);
create table retail.refunds (
  organization_id uuid, id uuid default gen_random_uuid(), return_id uuid not null, order_id uuid not null,
  payment_id uuid not null, amount_minor bigint not null check(amount_minor>0), provider_ref text, state text not null,
  primary key(organization_id,id), unique(organization_id,return_id,payment_id),
  foreign key(organization_id,return_id,order_id) references retail.returns(organization_id,id,order_id),
  foreign key(organization_id,order_id,payment_id) references retail.payments(organization_id,order_id,id)
);

create table retail.inventory_balances (
  organization_id uuid, branch_id uuid, variant_id uuid,
  on_hand integer not null default 0 check(on_hand>=0),
  reserved integer not null default 0 check(reserved between 0 and on_hand),
  damaged integer not null default 0 check(damaged>=0),
  reorder_level integer not null default 0 check(reorder_level>=0),
  unit_cost_minor bigint not null check(unit_cost_minor>=0), revision bigint not null default 1 check(revision>0),
  primary key(organization_id,branch_id,variant_id),
  foreign key(organization_id,branch_id) references retail.branches,
  foreign key(organization_id,variant_id) references retail.product_variants
);
create table retail.stock_reservations (
  organization_id uuid, order_id uuid, branch_id uuid not null, variant_id uuid,
  quantity integer not null check(quantity>0), expires_at timestamptz,
  state text not null check(state in ('reserved','released','fulfilled')),
  primary key(organization_id,order_id,variant_id),
  foreign key(organization_id,branch_id,order_id) references retail.orders(organization_id,branch_id,id),
  foreign key(organization_id,order_id,variant_id) references retail.order_items,
  foreign key(organization_id,branch_id,variant_id) references retail.inventory_balances
);
create index retail_reservation_expiration on retail.stock_reservations(organization_id,branch_id,expires_at) where state='reserved';
create table retail.inventory_movements (
  organization_id uuid, id uuid default gen_random_uuid(), branch_id uuid not null, variant_id uuid not null,
  actor_id uuid, event_key text not null, reference uuid not null, type text not null,
  on_hand_before integer not null check(on_hand_before>=0), on_hand_after integer not null check(on_hand_after>=0),
  reserved_before integer not null check(reserved_before between 0 and on_hand_before),
  reserved_after integer not null check(reserved_after between 0 and on_hand_after),
  damaged_before integer not null check(damaged_before>=0), damaged_after integer not null check(damaged_after>=0),
  reason text not null, at timestamptz not null default now(), primary key(organization_id,id),
  unique(organization_id,event_key),
  foreign key(organization_id,branch_id,variant_id) references retail.inventory_balances,
  foreign key(organization_id,actor_id) references retail.employees
);
create index retail_movements_balance_idx on retail.inventory_movements(organization_id,branch_id,variant_id,at desc,id);
create table retail.stock_transfers (
  organization_id uuid, id uuid default gen_random_uuid(), source_branch_id uuid not null, destination_branch_id uuid not null,
  status text not null check(status in ('draft','requested','approved','in_transit','received','cancelled')),
  version bigint not null default 1, created_at timestamptz not null default now(), primary key(organization_id,id),
  check(source_branch_id<>destination_branch_id), foreign key(organization_id,source_branch_id) references retail.branches,
  foreign key(organization_id,destination_branch_id) references retail.branches
);
create table retail.stock_transfer_items (
  organization_id uuid, transfer_id uuid, variant_id uuid, quantity integer not null check(quantity>0),
  source_cost_minor bigint check(source_cost_minor>=0), primary key(organization_id,transfer_id,variant_id),
  foreign key(organization_id,transfer_id) references retail.stock_transfers,
  foreign key(organization_id,variant_id) references retail.product_variants
);

create table retail.suppliers (
  organization_id uuid references retail.organizations(id), id uuid default gen_random_uuid(), name text not null,
  contacts jsonb not null default '{}', lead_days smallint not null check(lead_days>=0),
  active boolean not null default true, notes text, primary key(organization_id,id), unique(organization_id,name)
);
create table retail.supplier_products (
  organization_id uuid, supplier_id uuid, variant_id uuid, unit_cost_minor bigint not null check(unit_cost_minor>0),
  primary key(organization_id,supplier_id,variant_id), foreign key(organization_id,supplier_id) references retail.suppliers,
  foreign key(organization_id,variant_id) references retail.product_variants
);
create table retail.purchase_orders (
  organization_id uuid, id uuid default gen_random_uuid(), supplier_id uuid not null, branch_id uuid not null,
  reference text not null, status text not null check(status in ('draft','submitted','approved','ordered','partially_received','received','cancelled')),
  expected_date date not null, discount_minor bigint not null default 0 check(discount_minor>=0),
  expenses_minor bigint not null default 0 check(expenses_minor>=0),
  version bigint not null default 1, created_at timestamptz not null default now(),
  primary key(organization_id,id), unique(organization_id,reference), unique(organization_id,id,supplier_id),
  unique(organization_id,id,branch_id), foreign key(organization_id,supplier_id) references retail.suppliers,
  foreign key(organization_id,branch_id) references retail.branches
);
create index retail_purchase_status_idx on retail.purchase_orders(organization_id,branch_id,status,expected_date);
create table retail.purchase_order_items (
  organization_id uuid, purchase_id uuid, supplier_id uuid not null, variant_id uuid,
  quantity integer not null check(quantity>0), received integer not null default 0 check(received between 0 and quantity),
  unit_cost_minor bigint not null check(unit_cost_minor>0), primary key(organization_id,purchase_id,variant_id),
  foreign key(organization_id,purchase_id,supplier_id) references retail.purchase_orders(organization_id,id,supplier_id),
  foreign key(organization_id,supplier_id,variant_id) references retail.supplier_products
);
create table retail.goods_receipts (
  organization_id uuid, id uuid default gen_random_uuid(), purchase_id uuid not null, branch_id uuid not null,
  idempotency_key uuid not null, request_fingerprint text not null, received_at timestamptz not null default now(),
  primary key(organization_id,id), unique(organization_id,idempotency_key), unique(organization_id,id,purchase_id),
  foreign key(organization_id,purchase_id,branch_id) references retail.purchase_orders(organization_id,id,branch_id)
);
create table retail.goods_receipt_items (
  organization_id uuid, receipt_id uuid, purchase_id uuid not null, variant_id uuid,
  quantity integer not null check(quantity>0), landed_cost_minor bigint not null check(landed_cost_minor>=0),
  primary key(organization_id,receipt_id,variant_id),
  foreign key(organization_id,receipt_id,purchase_id) references retail.goods_receipts(organization_id,id,purchase_id),
  foreign key(organization_id,purchase_id,variant_id) references retail.purchase_order_items
);

create table retail.promotions (
  organization_id uuid references retail.organizations(id), id uuid default gen_random_uuid(),
  base_discount_id uuid references private.discounts(id), code text not null, rules jsonb not null,
  starts_at timestamptz not null, ends_at timestamptz, enabled boolean not null default false,
  primary key(organization_id,id), unique(organization_id,code), check(ends_at is null or ends_at>starts_at)
);
create table retail.audit_logs (
  organization_id uuid references retail.organizations(id), id uuid default gen_random_uuid(), branch_id uuid,
  actor_id uuid, operation_id uuid not null, action text not null, entity_type text not null, entity_id uuid,
  before_values jsonb, after_values jsonb, occurred_at timestamptz not null default now(),
  primary key(organization_id,id), foreign key(organization_id,branch_id) references retail.branches,
  foreign key(organization_id,actor_id) references retail.employees
);
create index retail_audit_scope_idx on retail.audit_logs(organization_id,branch_id,occurred_at desc);
create table retail.store_settings (
  organization_id uuid references retail.organizations(id), key text, value jsonb not null,
  updated_at timestamptz not null default now(), version bigint not null default 1,
  primary key(organization_id,key)
);

-- RLS posture stays closed until audited membership/view/function policies exist.
do $$
declare relation text;
begin
  for relation in select tablename from pg_tables where schemaname='retail' loop
    execute format('alter table retail.%I enable row level security',relation);
    execute format('revoke all on retail.%I from public, anon, authenticated',relation);
  end loop;
end $$;
commit;
