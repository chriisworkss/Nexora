# Testing NEXORA

Use Node 22, then run the following from the project root.

```sh
npm ci
npm run lint
npm run check
npm test
npm run build
npm run test:browser
```

Playwright uses installed Microsoft Edge at the standard Windows path and bundled Playwright Chromium elsewhere. When Chromium is missing, run `npx playwright install chromium`. The tests serve `dist` on loopback, create fresh browser contexts and reset demo data only inside those contexts.

| Suite | Coverage |
| --- | --- |
| Vitest | Catalog uniqueness, instant matching, formatting, cart and voucher quotes, inventory, validation and local order commit |
| Browser | Route deep links, media decoding, console errors, filters, sorting, list view, paging, image dialog, vouchers, checkout, inventory, tracking, admin writes, JSON export, reset, wishlist and theme persistence |
| Responsive | 360, 390, 768, 1024, 1366 and 1920 px, light and dark storefront, overflow, mobile navigation and filters |
| Retail unit and integration | Legacy migration, duplicate completion, reservation release, lifecycle validation, overselling, weighted cost paths, split cash, partial refunds, purchase receiving, branch transfers, inventory counts, ledger replay and CSV sanitization |
| Retail browser | Shared new product and stock, keyboard barcode simulation, hold and resume, duplicate finalization, refund, shift reconciliation, online cancellation and shipment, purchasing, transfers, backup restore, filters, direct routes and responsive management |

See [PROGRESS.md](PROGRESS.md) for actual execution results and the remaining verification work.
