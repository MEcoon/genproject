-- BeSafe moderator roles and audit trail.
-- Run only after the original public.reports table exists.
create table if not exists public.moderator_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('moderator','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.moderation_log (
  id bigint generated always as identity primary key,
  report_id text not null,
  moderator_id uuid not null references auth.users(id),
  action text not null check (action in ('approved','rejected','pending')),
  note text,
  created_at timestamptz not null default now()
);

alter table public.reports add column if not exists moderator_note text;

alter table public.moderator_roles enable row level security;
alter table public.moderation_log enable row level security;

create or replace function public.is_besafe_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.moderator_roles
    where user_id = auth.uid() and role in ('moderator','admin')
  );
$$;

revoke all on function public.is_besafe_moderator() from public;
grant execute on function public.is_besafe_moderator() to authenticated;

drop policy if exists "Moderators can read own role" on public.moderator_roles;
create policy "Moderators can read own role"
on public.moderator_roles for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Moderators can read all reports" on public.reports;
create policy "Moderators can read all reports"
on public.reports for select to authenticated
using (public.is_besafe_moderator());

drop policy if exists "Moderators can update reports" on public.reports;
create policy "Moderators can update reports"
on public.reports for update to authenticated
using (public.is_besafe_moderator())
with check (public.is_besafe_moderator());

drop policy if exists "Moderators can read moderation log" on public.moderation_log;
create policy "Moderators can read moderation log"
on public.moderation_log for select to authenticated
using (public.is_besafe_moderator());

drop policy if exists "Moderators can add moderation log" on public.moderation_log;
create policy "Moderators can add moderation log"
on public.moderation_log for insert to authenticated
with check (public.is_besafe_moderator() and moderator_id = auth.uid());

grant select on public.moderator_roles to authenticated;
grant select, insert on public.moderation_log to authenticated;
grant update on public.reports to authenticated;

-- IMPORTANT:
-- Preserve the existing anonymous INSERT and approved-only public SELECT policies.
-- Add the moderator policies above; do not replace the coordinate-shifting trigger.
-- Restrict the role table to trusted administrators when assigning moderator accounts.
