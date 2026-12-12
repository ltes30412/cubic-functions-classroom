begin;

create schema classroom_private;
revoke all on schema classroom_private from public, anon, authenticated;
grant usage on schema classroom_private to authenticated;

create table classroom_private.class_codes (
  id bigint generated always as identity primary key,
  code_hash bytea not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create unique index class_codes_one_current
  on classroom_private.class_codes ((true)) where revoked_at is null;

create table classroom_private.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_id bigint not null references classroom_private.class_codes(id),
  nickname text not null check (nickname ~ '[^[:space:]]' and char_length(nickname) between 1 and 24)
);

create index class_members_code_id on classroom_private.members (code_id);

create table classroom_private.join_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null
);

alter table classroom_private.class_codes enable row level security;
alter table classroom_private.members enable row level security;
alter table classroom_private.join_attempts enable row level security;

create function classroom_private.code_digest(code text)
returns bytea
language sql immutable strict
set search_path = ''
as $$
  select pg_catalog.sha256(pg_catalog.convert_to(
    pg_catalog.upper(pg_catalog.regexp_replace(code, '[[:space:]-]+', '', 'g')), 'UTF8'
  ));
$$;

create function classroom_private.active_membership()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('nickname', m.nickname, 'expires_at', c.expires_at)
  from classroom_private.members m
  join classroom_private.class_codes c on c.id = m.code_id
  where m.user_id = (select auth.uid())
    and (select auth.jwt()) ->> 'is_anonymous' = 'true'
    and c.revoked_at is null and c.expires_at > pg_catalog.now();
$$;

create function classroom_private.redeem_code(input_code text, input_nickname text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  student uuid := auth.uid();
  nickname_value text := pg_catalog.regexp_replace(input_nickname, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  normalized_code text;
  attempt_count integer;
  code_row classroom_private.class_codes%rowtype;
  now_at timestamptz := pg_catalog.now();
begin
  if student is null or (auth.jwt() ->> 'is_anonymous') is distinct from 'true' then
    return pg_catalog.jsonb_build_object('status', 'session_required');
  end if;

  if nickname_value is null or pg_catalog.char_length(nickname_value) not between 1 and 24 then
    return pg_catalog.jsonb_build_object('status', 'invalid_nickname');
  end if;

  if input_code is null or pg_catalog.char_length(input_code) > 32 then
    return pg_catalog.jsonb_build_object('status', 'invalid_code');
  end if;

  normalized_code := pg_catalog.upper(pg_catalog.regexp_replace(input_code, '[[:space:]-]+', '', 'g'));
  if normalized_code !~ '^[0-9A-F]{12}$' then
    return pg_catalog.jsonb_build_object('status', 'invalid_code');
  end if;

  insert into classroom_private.join_attempts as attempts (user_id, window_start, attempts)
  values (student, now_at, 1)
  on conflict (user_id) do update
    set window_start = case when attempts.window_start <= now_at - interval '10 minutes'
          then now_at else attempts.window_start end,
        attempts = case when attempts.window_start <= now_at - interval '10 minutes'
          then 1 else least(attempts.attempts + 1, 6) end
  returning attempts.attempts into attempt_count;

  if attempt_count > 5 then
    return pg_catalog.jsonb_build_object('status', 'rate_limited');
  end if;

  select * into code_row
  from classroom_private.class_codes
  where code_hash = classroom_private.code_digest(normalized_code)
    and revoked_at is null and expires_at > now_at
  for share;
  if not found then
    return pg_catalog.jsonb_build_object('status', 'invalid_code');
  end if;

  insert into classroom_private.members (user_id, code_id, nickname)
  values (student, code_row.id, nickname_value)
  on conflict (user_id) do update
    set code_id = excluded.code_id, nickname = excluded.nickname;

  delete from classroom_private.join_attempts where user_id = student;
  return pg_catalog.jsonb_build_object('status', 'joined', 'nickname', nickname_value, 'expires_at', code_row.expires_at);
end;
$$;

create function classroom_private.close_class()
returns void
language sql
set search_path = ''
as $$
  update classroom_private.class_codes
    set revoked_at = pg_catalog.now()
    where revoked_at is null;
$$;

create function classroom_private.issue_code(valid_days integer default 7)
returns table (code text, expires_at timestamptz)
language plpgsql
set search_path = ''
as $$
declare
  raw_code text := pg_catalog.upper(pg_catalog.substr(
    pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12
  ));
  deadline timestamptz := pg_catalog.now() + pg_catalog.make_interval(days => valid_days);
begin
  if valid_days is null or valid_days not between 1 and 30 then
    raise exception 'valid_days must be between 1 and 30';
  end if;
  lock table classroom_private.class_codes in share row exclusive mode;
  perform classroom_private.close_class();
  insert into classroom_private.class_codes (code_hash, expires_at)
    values (classroom_private.code_digest(raw_code), deadline);
  return query select
    pg_catalog.substr(raw_code, 1, 4) || '-' || pg_catalog.substr(raw_code, 5, 4) || '-' || pg_catalog.substr(raw_code, 9, 4),
    deadline;
end;
$$;

create function public.classroom_membership()
returns jsonb
language sql stable security invoker
set search_path = ''
as $$ select classroom_private.active_membership(); $$;

create function public.join_classroom(input_code text, input_nickname text)
returns jsonb
language sql security invoker
set search_path = ''
as $$ select classroom_private.redeem_code(input_code, input_nickname); $$;

revoke all on all functions in schema classroom_private from public, anon, authenticated;
revoke all on function public.classroom_membership(), public.join_classroom(text, text) from public, anon, authenticated;
grant execute on function classroom_private.active_membership(), classroom_private.redeem_code(text, text),
  public.classroom_membership(), public.join_classroom(text, text) to authenticated;

alter policy write_own_threads on public.threads with check (
  author_id = (select auth.uid())
  and nickname = (select classroom_private.active_membership() ->> 'nickname')
);

alter policy write_own_replies on public.replies with check (
  author_id = (select auth.uid())
  and nickname = (select classroom_private.active_membership() ->> 'nickname')
  and exists (select 1 from public.threads where threads.id = replies.thread_id)
);

commit;
