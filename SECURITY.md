# Security boundaries

The current storefront is a static frontend and the admin is a public, unsecured demonstration. Browser storage is editable and provides no authentication or authorization. Prices, inventory, vouchers, order history and admin controls are simulated. Use fictional information. Checkout review fields stay in memory, and no real card information is requested.

## Production controls

- Recalculate item prices, discounts, delivery and totals in trusted server code at checkout. Treat all frontend inputs, including inventory and prices, as untrusted.
- Enforce authorization with verified sessions, backend role checks and row ownership. Deny by default, apply least privilege, and audit administrative changes.
- Use trusted server-side payment integration and hosted capture. Verify payment status using authenticated webhooks, reconcile amounts and currency and deduplicate events.
- Reserve and release inventory transactionally. Lock inventory rows consistently, use idempotency keys and keep an inventory ledger.
- Keep provider and Supabase secret keys in runtime secret stores. Only publishable keys belong in browser builds. Separate environments and rotate compromised credentials.
- Protect personal information with minimization, transport encryption, scoped access, retention and deletion policies, redacted logs and tested backups.
- Scope session cookies where used, add request forgery protection as appropriate, apply abuse controls and test customer isolation with distinct identities.
- Treat data exports as restricted and audited in production. Verify disaster recovery, observability and escalation paths before launch.

See [future backend integration](BACKEND_INTEGRATION.md).

## Retail production controls

The current role selector, register restrictions and audit trail demonstrate workflows. Operators can change local data through developer tools, restore or reset. Browser tabs on the same origin can observe committed IndexedDB changes, and distinct browser profiles and devices have separate data.

Production must enforce authentication, organization and branch access on each resource and command. Use server-side totals and stock locks, reject duplicate operations by idempotency key and request fingerprint, and implement verified payment and fulfillment webhooks. Scope service credentials, secure endpoints, rate-limit customer and operator workflows, and minimize personal information. Retain tamper-resistant audit events with monitored access. Test recovery and operations dashboards against production-like failures, including concurrent POS sales and delayed provider events.
