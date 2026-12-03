# BeSafe — improved version based on igengraw/besafe

This package keeps the original project stack and data model: React + Vite, Leaflet and Supabase.
It is an enhancement of the existing repository, not a replacement product.

## Run
```bash
cd frontend
npm install
# .env.local is already included in this package
npm run dev
```
The supplied `.env.local` is placed in `frontend/`, beside `package.json`. It contains the Vite variables used by `src/supabaseClient.js`. Do not copy this VITE_ file into the database migration folder, and do not commit it to GitHub.

## Database migration
Run `database/03_moderation_and_accessibility.sql` in the Supabase SQL editor after the original reports table and RLS policies have been created.

## Moderator setup
1. Create moderator accounts in Supabase Authentication.
2. Run the migration.
3. Insert each moderator's Auth user UUID into `public.moderator_roles`:
```sql
insert into public.moderator_roles (user_id, role)
values ('AUTH-USER-UUID', 'moderator');
```
4. Sign in through the Moderation item in the website navigation.

The migration grants moderation access only to accounts explicitly listed in `moderator_roles`.
Never put a service-role key in the frontend.

## Notes
- The existing `reports` table is expected to contain the columns already used by the original app: `id, lat, lng, category, who, context, motivation, time_of_day, incident_date, description, lang, status`.
- The moderation migration adds `moderator_note` and an audit log.
- Public map queries still show approved reports only.
- Keep the original privacy trigger that shifts coordinates before storage.
- For production, add CAPTCHA / abuse protection through a Supabase Edge Function and test the RLS policies in a separate project before deployment.
