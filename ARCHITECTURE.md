# NEXORA architecture

NEXORA is a static React SPA. Vite emits separate chunks for storefront routes, POS, retail management and analytics. The build emits HTML entry points with seeded route metadata.

```mermaid
flowchart LR
    Route[React Router pages] --> UI[Shared UI and forms]
    Route --> Services[Typed commands and mock repository adapters]
    Route --> State[Zustand reactive read model]
    Services --> Domain[Domains and validation]
    Services --> Repo[Transactional retail repository]
    Repo --> State
    Repo --> Seed[Seed catalog and fictional records]
    Repo --> Storage[Dexie IndexedDB snapshot]
```

| Layer | Location | Responsibility |
| --- | --- | --- |
| UI and routes | `src/ui`, `src/pages` | Accessible controls, product presentation, route workflows |
| Domain | `src/domain` | Models, search, pricing, stock projection and validation |
| Service contracts | `src/services/contracts.ts` | Typed boundaries for catalog, orders, customers, authentication, inventory, reviews, promotions, shipping, payment and cart |
| Mock services | `src/services/mock.ts` | Commerce query and command adapters |
| Retail domains | `src/retail` | Stock ledger, orders, returns, cash, purchasing, analytics and validated backups |
| Store | `src/state/store.ts` | Reactive read models and repository command bridge |
| Seed | `src/data/catalog.ts` | Stable UUID-compatible fixture IDs, category families and products |
| Persistence | `src/retail/repository.ts`, `src/services/storage.ts` | Dexie transaction and lightweight settings, with the original LocalStorage fixture available for migration |

Amounts ending in API `Minor` or typed as `Centavos` represent integer fractions of PHP. Cart lines identify a concrete variant. Orders snapshot unit price, cost, discount and tax. The repository reads the latest persisted aggregate inside a Dexie read-write transaction, applies domain commands to an isolated draft, derives storefront availability, and commits the result. Failed commands discard the entire draft. A subscriptions layer refreshes same-origin local views. IndexedDB schema v1 contains one `snapshots` table with a v2 document, which keeps coordinated records in one atomic write and limits the demo to small datasets.

Checkout contact and delivery address inputs are held in the form until the flow ends. Order records link to the fictional demo profile and omit user-entered contact data. Account profile and address editors persist fictional values by design. Admin shares the local data state with the storefront within the browser.

## Stock and reconciliation

Each variant has a balance per location. Sellable availability is on hand less reserved. Damaged units use a separate balance. Purchase and transfer arrivals count as incoming until received. POS posts an immediate deduction. Confirmation reserves online quantities. Shipment or pickup completion consumes them, while cancellation releases open reservations. Command IDs and fingerprints protect replay-sensitive operations. Movements append their previous and resulting on-hand, reserved and damaged balances. Counts and adjustments produce corresponding records.

Moving weighted average values newly received sellable stock. Purchase discount and expenses are allocated by merchandise cost proportion before per-unit rounding. Transfers carry the origin average. A sale snapshots cost. Sellable restocked returns reverse the associated COGS, while damaged or discarded items do not. Sales tax is an illustrative included rate, initialized at 12%, and written as a centavo allocation. Net sales exclude that tax and delivery amounts. Gross profit subtracts COGS and excludes operating expenses. Analytics group sale events by order date and refunds by return date in Philippine time.

On first use, the adapter migrates valid v1 LocalStorage commerce data into IndexedDB. It preserves the original key, assigns stock opening balances and identifies prior orders as already settled. Checkout inputs never become persistent records. JSON v2 backup import checks shape, keys, totals and ledger replay before replacement in an IndexedDB transaction.

The production adapter will replace snapshot selectors with scoped queries, live invalidations, and named backend commands. Preserve integer centavos, UUIDs and immutable order lines. See [Backend integration](BACKEND_INTEGRATION.md).
