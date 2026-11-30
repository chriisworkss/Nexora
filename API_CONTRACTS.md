# Proposed production API

Use HTTPS and JSON under `/api/v1`. UUIDs identify domain resources, dates use UTC ISO 8601 and money uses integer centavos with `currency: "PHP"`. Responses return `{data, meta?}`, with opaque `nextCursor` for paginated lists. Errors return `{error: {code, message, fieldErrors?, requestId}}`. Cap page size at 50 and validate every body and parameter on the server.

| Method and route | Request and validation | Response | Access |
| --- | --- | --- | --- |
| GET /products | q, category, brand, minMinor, maxMinor, minRating, available, sort and cursor | Published summaries and cursor | Public |
| GET /products/{slug} | Slug from catalog | Product, approved images, variant availability, rating and specs | Public |
| GET /categories | Optional parent | Published categories | Public |
| GET /me | Session | Own profile and preferences | Customer |
| PATCH /me | Display name and opt-in | Updated profile | Owner |
| POST /me/addresses | Structured address, country PH | Saved address UUID | Owner |
| GET /cart | Session | Cart version and canonically priced lines | Owner |
| PUT /cart/items/{variantId} | quantity integer 0–99 and expected version | Cart, totals and next version | Owner |
| PUT /wishlist/{productId} | saved boolean | Updated wishlist state | Owner |
| POST /checkout/quote | Cart version, delivery address ID, method, voucher | Expiring quote ID, totals, unavailable lines | Owner |
| POST /orders | quoteId, accepted version, payment method, idempotency key header | Order UUID, reference, status, totals | Owner |
| GET /orders/{id} | Order UUID | Purchase snapshot and permitted tracking events | Owner or scope-limited support |
| GET /products/{id}/reviews | Cursor | Published reviews only | Public |
| POST /products/{id}/reviews | Rating 1–5, message, fulfilled purchase item | Pending review | Verified purchaser |
| POST /discounts/validate | Code and cart version | Eligibility and canonical discount | Owner |
| POST /payments/sessions | Order UUID and idempotency key | Hosted payment URL, expiry | Unpaid order owner |
| POST /webhooks/payments/{provider} | Provider event with raw-body signature, timestamp, event ID | Accepted, duplicate or rejected event result | Verified provider |
| POST /admin/products | Product, category, variant, image and price data | Draft product | Catalog operator |
| PATCH /admin/products/{id} | Fields and expected version | Updated product | Catalog operator |
| POST /admin/inventory/movements | variantId, nonzero delta, reason, idempotency key | Ledger movement and available stock | Inventory operator |
| PATCH /admin/orders/{id} | Allowed status transition and reason | Updated state | Fulfillment operator |
| GET /admin/customers | Search and cursor, bounded result fields | Scoped support records | Support operator |
| PUT /admin/discounts/{id} | Code, percent or amount, effective window, limits | Promotion record | Marketing operator |
| PATCH /admin/store-settings | Allowlisted key and schema-validated value | Settings revision | Administrator |

A quote derives line prices, discounts, delivery and grand total from trusted records. An order request includes no authoritative price input. Bind idempotency keys to customer, endpoint and request fingerprint. Return the original result for an exact replay and HTTP 409 for conflicting reuse. Webhook ingestion verifies provider event identity and only acknowledges after durable processing or verified enqueue.

Use 400 for malformed input, 401 for a missing or expired session, 403 for insufficient scope, 404 for missing or hidden resources, 409 for stock and version conflicts, 422 for field and eligibility errors, 429 with Retry-After for rate limiting and 500 for unexpected failures. Preserve request IDs for support and avoid returning internals or secrets.

## Omnichannel operations

All operator commands infer actor, organizations and allowed branches from the verified session. Use `Idempotency-Key` for writes that handle money or inventory. Use `expectedVersion` for user-edited records, stock counts and lifecycle changes. Successful writes return affected references, versions and any changed inventory quantities.

| Endpoint | Input and committed effect | Permission |
| --- | --- | --- |
| POST /retail/pos/sales | Branch, shift, variant IDs, quantities, allowed discounts, customer or walk-in, tender allocations. Verify shift, reprice and post stock and payment entries. | Cashier at branch |
| POST /retail/orders/{id}/transition | Target status, version and reason. Reserve, settle or release in one transaction. | Fulfillment at order branch |
| POST /retail/orders/{id}/returns | Items, condition, restock decision, reason and eligible refund destination. Validate remaining quantities and post refund request. | Returns operator at branch |
| POST /retail/registers/{id}/shifts | Opening cash minor and cashier ID. Return shift UUID and opened time. | Register operator |
| POST /retail/shifts/{id}/cash-movements | Deposit or withdrawal, amount minor and reason. Return reconciled cash. | Shift operator |
| POST /retail/shifts/{id}/close | Counted cash minor. Return expected, discrepancy and frozen summary. | Assigned cashier or manager |
| PUT /retail/suppliers/{id} | Reviewed contacts, terms and supplier catalog. Return supplier version. | Purchasing operator |
| POST /retail/purchases | Supplier, destination, variant lines, costs, expenses, discount and expected date. Draft only. | Purchasing operator |
| POST /retail/purchases/{id}/receipts | Verified outstanding quantities and source receipt reference. Post scoped stock and receipt. | Receiving operator at destination |
| POST /retail/inventory/transfers/{id}/transition | Requested approval, dispatch, receipt or cancellation, quantity verification and version. | Authorized source or destination operator |
| POST /retail/inventory/counts | Branch, variant, counted quantity, expected version and reason. Return discrepancy and movement reference. | Inventory officer |
| GET /retail/reports/{report} | Branch filter, date range, channels, category, tender, cashier, cursor. | Reporting permission, allowed branch scope |
| GET /retail/audit | Cursor, date, branch and event filters. | Auditing permission, scoped redactions |
