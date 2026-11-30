# Proposed PostgreSQL schema

The drafts under [future-backend](future-backend/) define the following PostgreSQL tables and suggested grants and RLS. UUIDs default to generated IDs except for ownership-linked and composite keys. Money is bigint minor units in PHP. Event times are timestamptz. The public schema exposes storefront views of records through RLS and the private schema holds privileged data.

```mermaid
erDiagram
    PROFILES ||--o{ USER_ROLES : assigned
    ROLES ||--o{ USER_ROLES : defines
    PROFILES ||--o{ ADDRESSES : owns
    BRANDS ||--o{ PRODUCTS : brands
    CATEGORIES ||--o{ PRODUCTS : groups
    CATEGORIES o|--o{ CATEGORIES : nests
    PRODUCTS ||--o{ PRODUCT_IMAGES : illustrates
    PRODUCTS ||--o{ PRODUCT_VARIANTS : offers
    PRODUCT_VARIANTS ||--o| INVENTORY : stocked
    INVENTORY ||--o{ INVENTORY_MOVEMENTS : records
    PROFILES ||--o| CARTS : owns
    CARTS ||--o{ CART_ITEMS : contains
    PRODUCT_VARIANTS ||--o{ CART_ITEMS : selected
    PROFILES ||--o| WISHLISTS : owns
    WISHLISTS ||--o{ WISHLIST_ITEMS : contains
    PRODUCTS ||--o{ WISHLIST_ITEMS : saved
    PROFILES o|--o{ ORDERS : places
    ORDERS ||--o{ ORDER_ITEMS : contains
    PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : purchased
    ORDERS ||--o{ PAYMENTS : charged
    ORDERS ||--o{ SHIPMENTS : ships
    PRODUCTS ||--o{ REVIEWS : reviewed
    ORDER_ITEMS ||--o| REVIEWS : verifies
    DISCOUNTS ||--o{ DISCOUNT_REDEMPTIONS : applied
    ORDERS ||--o| DISCOUNT_REDEMPTIONS : receives
    ORDERS o|--o{ NOTIFICATIONS : enqueues
    PROFILES o|--o{ AUDIT_LOGS : acts
    PROFILES o|--o{ STORE_SETTINGS : modifies
```

| Entity | Keys and constraints | Index and access policy |
| --- | --- | --- |
| profiles | UUID PK and FK to auth.users, text name, boolean opt-in | Owner read and column-scoped update |
| roles, user_roles | UUID role PK, unique role name, composite profile/role FKs and PK | Index role assignments, server-only |
| addresses | UUID PK, profile FK, PH postal structure | Owner index and owner CRUD |
| brands, categories | UUID PKs, unique slugs, optional category parent FK | Parent index, published categories public |
| products | UUID PK, brand and category FKs, unique slug and SKU, positive price and valid sale | Category/time, brand, GIN search and published price indexes, published reads |
| product_images | UUID PK, product FK, unique object key and sort position | Parent visibility |
| product_variants | UUID PK, product FK, unique SKU and product/name pair | Active variant and parent visibility |
| inventory | Variant UUID PK and FK, nonnegative on hand, reservation bounded by on hand | Server-only versioned balance |
| inventory_movements | UUID PK, variant and actor FKs, nonzero deltas, unique dedupe key | Variant/time index, server-only ledger |
| carts, cart_items | UUID cart PK, unique owner FK, version, composite cart/variant FKs, bounded quantity | Owner read, trusted updates, variant index |
| wishlists, wishlist_items | UUID wishlist PK and unique owner FK, composite wishlist/product FKs | Owner read, trusted updates, product index |
| orders, order_items | UUID PKs, owner/order/variant FKs, per-owner idempotency, unique reference, immutable unit snapshots | Owner/time, order-variant and pending expiration indexes, owner read |
| payments, payment_events | UUID payment PK, order FK, unique provider/reference and event keys | Order index, private webhook reconciliation |
| shipments | UUID PK, order FK, unique provider tracking reference, typed status | Order index, owner read |
| reviews | UUID PK, product/author/item FKs, unique purchase item, rating bounds | Approved product/time and author indexes, public columns for published reviews |
| discounts, discount_redemptions | UUID discount PK, unique code, XOR amount or percentage, composite redemption key | Per-customer limit lookup, private |
| notifications | UUID PK, owner/order FKs and unique dedupe key | Partial pending attempt index, private |
| audit_logs | UUID PK, actor FK, request and subject IDs | Subject/time index, private |
| store_settings | Text PK, JSONB validated server-side, actor FK and version | Private, narrow sanitized storefront projection |

## Consistency and authorization

Orders should be placed by a trusted service in one transaction. Lock affected inventory rows in sorted variant order, then check available stock and lock any shared discount counters in a documented global order. Validate the authoritative quote, write immutable line snapshots, reserve units and record each movement. Reject negative balances and roll back entirely on failure. Provider event reconciliation should lock the order, deduplicate the event, compare amount, currency and permitted transition, then capture or release reservations exactly once. Use scheduled expiration and dead-letter handling for delayed operations.

Keep RLS enabled on all app tables. Public access is scoped to published catalog content and approved review columns. Customer access derives from the verified auth identity directly or by parent ownership. Production operator roles are resolved by trusted server code. Keep the private schema outside the Data API and avoid blanket grants. Add reviewed policies and narrow views only when needed. Test separate identities, column grants and RLS behavior before any production exposure.

## Omnichannel tenant target

[Draft 003](future-backend/003_retail_target_draft.sql) defines the scoped target. Phase 1 public products and variants supply catalog identity. Phase 1 orders and operational history must be mapped into the tenant schema during cutover. Pushing the draft does not route traffic or migrate data. Run an isolated reconciliation before removing legacy production paths.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : authorizes
    ORGANIZATIONS ||--o{ BRANCHES : operates
    BRANCHES ||--o| WAREHOUSES : specializes
    ORGANIZATION_MEMBERS ||--o| EMPLOYEES : employs
    ROLES ||--o{ EMPLOYEES : assigns
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : defines
    EMPLOYEES ||--o{ EMPLOYEE_BRANCHES : assigned
    BRANCHES ||--o{ EMPLOYEE_BRANCHES : scoped
    PRODUCTS ||--o{ PRODUCT_VARIANTS : offers
    PRODUCT_VARIANTS ||--o{ INVENTORY_BALANCES : tracked
    BRANCHES ||--o{ INVENTORY_BALANCES : owns
    INVENTORY_BALANCES ||--o{ INVENTORY_MOVEMENTS : changes
    INVENTORY_BALANCES ||--o{ STOCK_RESERVATIONS : reserves
    BRANCHES ||--o{ STOCK_TRANSFERS : sends
    STOCK_TRANSFERS ||--o{ STOCK_TRANSFER_ITEMS : contains
    SUPPLIERS ||--o{ SUPPLIER_PRODUCTS : quotes
    PRODUCT_VARIANTS ||--o{ SUPPLIER_PRODUCTS : sourced
    SUPPLIERS ||--o{ PURCHASE_ORDERS : supplies
    PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : orders
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : receives
    GOODS_RECEIPTS ||--o{ GOODS_RECEIPT_ITEMS : confirms
    PURCHASE_ORDER_ITEMS ||--o{ GOODS_RECEIPT_ITEMS : receives
    CUSTOMERS ||--o| LOYALTY_ACCOUNTS : owns
    LOYALTY_ACCOUNTS ||--o{ LOYALTY_TRANSACTIONS : accrues
    BRANCHES ||--o{ CASH_REGISTERS : hosts
    CASH_REGISTERS ||--o{ CASHIER_SHIFTS : opens
    CASHIER_SHIFTS ||--o{ CASH_MOVEMENTS : records
    CASHIER_SHIFTS o|--o{ ORDERS : processes
    CUSTOMERS o|--o{ ORDERS : purchases
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDER_ITEMS ||--o| STOCK_RESERVATIONS : holds
    ORDERS ||--o{ PAYMENTS : settles
    ORDERS ||--o{ RETURNS : reverses
    RETURNS ||--o{ RETURN_ITEMS : selects
    RETURNS ||--o{ REFUNDS : issues
    PAYMENTS ||--o{ REFUNDS : traces
    ORGANIZATIONS ||--o{ PROMOTIONS : offers
    ORGANIZATIONS ||--o{ AUDIT_LOGS : retains
    ORGANIZATIONS ||--o{ STORE_SETTINGS : configures
```

| Domain | Identity and constraints | Query and isolation model |
| --- | --- | --- |
| Organization and roles | Organization UUID with unique slug. Membership, role permission and employee branch assignment use composite PKs. | Index membership by profile and use organization plus branch assignments for operator access. |
| Catalog | Scoped product and variant PKs, composite product-parent FK, unique organization barcode. | Customer catalog views filter publication and tenant. Operator commands filter organization and enforce catalog permission. |
| Inventory | PK on organization, branch and variant, reserved between zero and on hand, one reservation per order item, stable movement event keys. | Lock balance rows in deterministic order. Index movements by branch and variant and pending reservations by expiry. |
| Purchasing and transfers | Scoped document identities, line FKs, distinct transfer locations, supplier product FK, receipt idempotency. | Destination and source permissions are distinct. Lock document and balance rows, check outstanding units and post ledger entries together. |
| Orders, tenders and returns | Tenant-scoped order reference and idempotency keys. Each refund links the originating payment and return from the same order. | Index branch and customer timelines. Confirm authorization, use order locks, and cross-check cumulative refunds and quantities. |
| Registers and CRM | Unique open shift per register and cashier. Loyalty ledger keyed to customer and source records. | Cashier reports use authorized branches. Customer contact data has separate narrow roles and audit access. |
| Promotions, settings and audit | Organization-scoped voucher codes, named settings, immutable operational audit IDs. | Limit settings and audit access by role, record actor, branch and operation, and separate redacted report fields. |

Enable RLS on all retail tables. Treat the SQL draft as closed by default. Future policies should permit active members to see their own membership and authorized branch summaries, allow customers to read only their own orders and loyalty, and expose public catalog data through a tenant-aware published projection. Restrict service operations to checked functions and avoid browser writes to ledger, reservations, payment or audit tables. Verify one open register, one reservation lifecycle per order line and idempotent completion with concurrent integration tests.
