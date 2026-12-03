# What changed in this improvement

This is a redesign of the existing `igengraw/besafe` React/Vite + Leaflet + Supabase app.

- Preserved the original stack, reports table contract, public approved-only map query and draggable location selection.
- Reworked the interface around a compact, calmer Sunset palette (plum, coral, peach and warm ivory).
- Rebuilt report entry as a three-step flow while keeping all original report fields.
- Improved the public map with category filters, search, selected-report details, recent-report list and responsive layout.
- Added English, Russian and Kazakh UI dictionaries.
- Added text-size and high-contrast controls, skip link, focus styles, labels and reduced-motion support.
- Added a Supabase Auth moderator screen, role check, approval/rejection actions and moderation audit table.

Before production, test SQL policies against your exact Supabase project. The original repository did not include its database SQL in the tracked tree, so the migration is additive and assumes the `reports` table/columns documented by the original README and frontend. Keep the existing coordinate privacy trigger. Do not expose a service-role key.


## UX update (December 2026)
- Global text-size control (100%, 115%, 130%, 150%) affects content, forms, buttons, map controls and headings.
- Additional accessibility settings: high contrast, reading-friendly font, increased line spacing, reduced motion, reset.
- Mobile layout prioritises the map, hides decorative hero artwork and secondary value strip, and collapses the report list by default.
- Report submission is an explicit button action on step 3; changing to step 3 cannot submit the form.
- Insights now show approved-report category and time-of-day summaries with an interpretation/privacy note. District comparisons are not shown because the current report schema does not provide a reliable district field.
- Support contains tap-to-call emergency numbers for Kazakhstan: 112 (unified emergency), 102 (police), 103 (ambulance), 101 (fire/rescue).
- Moderator sign-in is removed from public navigation and lives at `/moderator`. Access still depends on Supabase Auth, the moderator role record and database RLS policies; hiding the URL is not a security control.

## Run
From `frontend`: `npm install`, then `npm run dev`. For production build: `npm run build`. The `.env.local` file is local-only and ignored by Git. Configure your hosting provider to rewrite `/moderator` to `index.html` for direct URL refreshes.
