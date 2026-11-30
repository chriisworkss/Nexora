# NEXORA Retail Suite

An integrated omnichannel retail platform combining an electronics storefront, point of sale, inventory management, purchasing, customer management and business analytics.

**Frontend-only demonstration.** NEXORA is a fictional Philippine retailer. Accounts, employee roles, payments, refunds, orders, inventory and multi-branch operations are simulated in one browser. Use fictional information. Production backend integration is planned. See the [future Supabase integration guide](BACKEND_INTEGRATION.md).

[Live storefront](https://nexora-commerce.pages.dev/) · [Point of sale](https://nexora-commerce.pages.dev/pos/) · [Retail management](https://nexora-commerce.pages.dev/admin/)

![NEXORA storefront](docs/screenshots/storefront.webp)

| Point of sale | Retail management |
| --- | --- |
| ![NEXORA point of sale](docs/screenshots/pos.webp) | ![NEXORA administration](docs/screenshots/operations.webp) |

## Try the demo

| Workspace | What to try |
| --- | --- |
| Storefront at `/` | Explore 84 products across 14 categories. Save or compare items. In the bag, apply `UPGRADE10`. At checkout, choose the sample customer and address, then track the new order or try `NX-DEMO`. |
| POS at `/pos` | Open Register 1 at NEXORA Main Store with Mika Santos. Search for a product or paste a variant SKU or barcode. Use F2 for search and F4 for payment. Complete a simulated cash or split sale, print its receipt and process a partial return. |
| Retail management at `/admin` | Change branches and demo roles. Manage catalog, orders, inventory, registers, employees, CRM, suppliers, purchases and transfers. Explore sales, reports and the audit trail. |
| Settings at `/admin/settings` | Download a versioned backup, restore a validated backup, or reset the demonstration with confirmation. |

## Run locally

```sh
npm ci
npm run dev
```

Use Node 22. Vite prints the local preview URL. Browser data belongs to that URL's origin. Use the same origin to see your saved changes.

## Architecture and stack

React, Vite, TypeScript, Tailwind CSS, React Router, Zustand, Dexie, Recharts, Motion, Lucide React, React Hook Form, Zod, Vitest and Playwright.

```mermaid
flowchart LR
    Storefront --> Domain
    POS --> Domain
    Management --> Domain
    Domain --> Repository[Typed retail repository]
    Repository --> Store[(IndexedDB through Dexie)]
    Store --> Views[Zustand reactive views]
    Views --> Storefront
    Views --> POS
    Views --> Management
```

Sales, payments, reservations, stock and audit changes commit together. The storefront's availability and POS stock are projections of one branch inventory model. Browser preferences and a retained legacy migration source use LocalStorage. See [architecture](ARCHITECTURE.md).

## Verification and deployment

```sh
npm run lint
npm run check
npm test
npm run build
npm run test:browser
```

Cloudflare Pages builds `main` with `npm run build` and serves `dist`. The application requires no environment variables. See [deployment](DEPLOYMENT.md), [testing](TESTING.md) and [current status](PROGRESS.md).

[Future backend](BACKEND_INTEGRATION.md) · [Database design](DATABASE_SCHEMA.md) · [API contracts](API_CONTRACTS.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [Known limitations](KNOWN_LIMITATIONS.md)
