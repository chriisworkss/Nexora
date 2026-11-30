# Roadmap

| Phase | Deliverables | Exit criteria |
| --- | --- | --- |
| 1. Static demonstration | Storefront, account, public admin, seed data, development docs | Reproducible build and browser QA |
| 2. Retail Suite demonstration | Shared IndexedDB, inventory ledger, POS, order lifecycle, registers, procurement, transfers, CRM, retail reporting and backup | Cross-channel test suite and verified production build |
| 2.1 Dedicated repository and static release | Reviewed source, Cloudflare Pages Git integration, public URL | Production smoke tests |
| 3. Staging backend | Supabase database, public catalog, image storage, auth, ownership tests | Reviewed SQL and verified tenant boundaries |
| 4. Checkout and fulfillment | Server cart, quotes, reservations, hosted checkout, asynchronous tracking and email | Race, webhook, retry and recovery tests |
| 5. Production readiness | Protected operations dashboard, auditing, monitoring, accessibility and performance audits | Security approval, restored-backup drill and release sign-off |
