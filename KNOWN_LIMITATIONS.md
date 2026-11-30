# Known limitations

- Stock, prices, order history, register roles and administration are simulated on one browser origin. IndexedDB serializes write transactions within that origin. Other devices and browser profiles have separate data.
- Account edits and saved addresses are intended for fictional inputs. Clearing browser storage removes all local changes.
- Checkout does not collect payment credentials. Contact, newsletter, order tracking and fulfillment are simulations.
- Generated category-family images are shared across visually similar catalog items. Some galleries show a single representative image. Variant names represent fictional options.
- Browser previews do not validate carrier or payment flows, pricing laws, taxes or business-policy compliance. The demo uses sample merchandise amounts and flat Philippine delivery fees.
- Browser-added products and order references cannot be discovered by search-engine crawlers. The static fallback can show the application 404 with HTTP 200.
- Backend drafts require isolated migration review, security testing and provider-specific design before use.
- Printed demo receipts contain readable transaction references. Hardware scanners, printers, payment terminals, fiscal receipts and browser print-to-PDF output have no hardware certification. Keyboard-input scanning accepts text or simulated scans.
- The snapshot repository suits a small demo. A production implementation needs indexed relational queries, secure identity, access checks, auditing, fiscal reporting, independent backups and external reconciliation.
