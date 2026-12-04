-- PvpRac Social: friends, friend requests and chat.
-- Run this ONCE in your Supabase project: Dashboard -> SQL Editor -> New query -> paste everything -> Run.
-- It is safe to run again (it only creates what is missing).

create table if not exists public.profiles (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  ign_uuid  text not null unique check (ign_uuid ~ '^[0-9a-f]{32}$'),
  ign_name  text not null check (char_length(ign_name) between 3 and 16),
  premium   boolean not null default false,
  last_seen timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id         bigint generated always as identity primary key,
  from_user  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (from_user, to_user),
  check (from_user <> to_user)
);

create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  from_user  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists messages_to_idx   on public.messages (to_user, id);
create index if not exists messages_from_idx on public.messages (from_user, id);

alter table public.profiles       enable row level security;
alter table public.friend_requests enable row level security;
alter table public.messages       enable row level security;

-- profiles: any signed-in player can look a player up; you can only write your own row
drop policy if exists "profiles read"        on public.profiles;
drop policy if exists "profiles insert own"  on public.profiles;
drop policy if exists "profiles update own"  on public.profiles;
create policy "profiles read"       on public.profiles for select to authenticated using (true);
create policy "profiles insert own" on public.profiles for insert to authenticated with check (user_id = auth.uid());
create policy "profiles update own" on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- friend requests: only the two players involved can see them; only the receiver can accept; either can delete (decline / cancel / unfriend)
drop policy if exists "requests read"   on public.friend_requests;
drop policy if exists "requests send"   on public.friend_requests;
drop policy if exists "requests accept" on public.friend_requests;
drop policy if exists "requests delete" on public.friend_requests;
create policy "requests read"   on public.friend_requests for select to authenticated using (auth.uid() in (from_user, to_user));
create policy "requests send"   on public.friend_requests for insert to authenticated with check (from_user = auth.uid() and status = 'pending');
create policy "requests accept" on public.friend_requests for update to authenticated using (to_user = auth.uid()) with check (to_user = auth.uid() and status = 'accepted');
create policy "requests delete" on public.friend_requests for delete to authenticated using (auth.uid() in (from_user, to_user));

-- messages: only the two players can read them; you can only send as yourself, and only to an accepted friend
drop policy if exists "messages read" on public.messages;
drop policy if exists "messages send" on public.messages;
create policy "messages read" on public.messages for select to authenticated using (auth.uid() in (from_user, to_user));
create policy "messages send" on public.messages for insert to authenticated with check (
  from_user = auth.uid()
  and exists (
    select 1 from public.friend_requests r
    where r.status = 'accepted'
      and ((r.from_user = messages.from_user and r.to_user = messages.to_user)
        or (r.from_user = messages.to_user and r.to_user = messages.from_user))
  )
);
