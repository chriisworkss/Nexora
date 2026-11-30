# Future backend SQL drafts

These proposals have not been executed or deployed. Review in order. When backend work is approved, generate timestamped migration files with the selected Supabase CLI, copy the reviewed definitions, and run them in an isolated stack. Verify grants and RLS with real test roles before exposure. Implement transactional operations, triggers, provider events and retention rules separately.

Drafts 001 and 002 describe the original commerce baseline. Draft 003 describes the retail target and depends on the baseline catalog identity. An approved migration will require a separate data-map and cutover plan covering tenant assignment, legacy orders, inventory and permissions.
