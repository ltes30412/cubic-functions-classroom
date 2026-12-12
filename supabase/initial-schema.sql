begin;

create table public.threads (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (category in ('standard-form', 'end-behavior')),
  nickname text not null check (nickname ~ '[^[:space:]]' and char_length(nickname) between 1 and 24),
  title text not null check (title ~ '[^[:space:]]' and char_length(title) between 1 and 100),
  body text not null check (body ~ '[^[:space:]]' and char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  is_hidden boolean not null default false
);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nickname text not null check (nickname ~ '[^[:space:]]' and char_length(nickname) between 1 and 24),
  body text not null check (body ~ '[^[:space:]]' and char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  is_hidden boolean not null default false
);

create index threads_latest on public.threads (created_at desc, id) where not is_hidden;
create index threads_category_latest on public.threads (category, created_at desc, id) where not is_hidden;
create index threads_author on public.threads (author_id);
create index replies_thread_time on public.replies (thread_id, created_at, id);
create index replies_author on public.replies (author_id);

alter table public.threads enable row level security;
alter table public.replies enable row level security;

revoke all on public.threads, public.replies from public, anon, authenticated;
grant select (id, category, nickname, title, body, created_at)
  on public.threads to anon, authenticated;
grant select (id, thread_id, nickname, body, created_at)
  on public.replies to anon, authenticated;
grant insert (category, nickname, title, body) on public.threads to authenticated;
grant insert (thread_id, nickname, body) on public.replies to authenticated;

create policy read_visible_threads on public.threads
  for select to anon, authenticated using (not is_hidden);
create policy read_visible_replies on public.replies
  for select to anon, authenticated
  using (
    not is_hidden and exists (
      select 1 from public.threads where threads.id = replies.thread_id
    )
  );

create policy write_own_threads on public.threads
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and coalesce((select auth.jwt()) ->> 'is_anonymous', 'true') = 'false'
    and (select auth.jwt()) -> 'app_metadata' ->> 'provider' = 'google'
  );
create policy write_own_replies on public.replies
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and coalesce((select auth.jwt()) ->> 'is_anonymous', 'true') = 'false'
    and (select auth.jwt()) -> 'app_metadata' ->> 'provider' = 'google'
    and exists (select 1 from public.threads where threads.id = replies.thread_id)
  );

commit;
