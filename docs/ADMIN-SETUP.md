# Admin access setup

Admin privileges are stored in `profiles.is_admin` and checked on every admin API request. A guest cannot promote themselves through the application.

1. Apply `supabase/migrations/0001_sayless_core.sql` to the intended project (or `0002_admin_editorial_controls.sql` if `0001` was already applied before the admin column was added).
2. Open `/admin/cards` and create a guest profile. Copy the displayed profile UUID.
3. A trusted database administrator must run this one-time statement in the Supabase SQL editor after verifying the UUID belongs to the intended editor:

```sql
update public.profiles
set is_admin = true, updated_at = now()
where id = 'ad4c2a7a-83e2-4e07-92b7-4f833f8ac050'
  and is_admin = false;
```

4. Refresh `/admin/cards`. Use the checkboxes to select individual TABOO cards, or use **Select all drafts and needs review** / **Select all approved**. The bulk buttons apply approval or publication only to the eligible selected cards. Publishing asks for confirmation. Every card action is recorded in `content_reviews` and `admin_audit_logs`.

Do not promote a profile based only on its nickname. Never grant admin access to an unverified profile UUID.
