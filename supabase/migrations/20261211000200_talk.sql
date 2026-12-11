create table care_private.talk_quota (
  account uuid primary key references auth.users on delete cascade,
  day date not null,
  used integer not null
);
alter table care_private.talk_quota enable row level security;
grant usage on schema care_private to service_role;
grant select, insert, update on care_private.talk_quota to service_role;

create function public.use_talk_quota(account uuid) returns boolean
language sql set search_path = '' as $$
  with usage as (
    insert into care_private.talk_quota as existing values (account, (now() at time zone 'UTC')::date, 1)
    on conflict on constraint talk_quota_pkey do update
      set day = excluded.day, used = case when existing.day = excluded.day then existing.used + 1 else 1 end
      where existing.day <> excluded.day or existing.used < 20
    returning used
  )
  select exists (select 1 from usage);
$$;
revoke execute on function public.use_talk_quota(uuid) from public, anon, authenticated;
grant execute on function public.use_talk_quota(uuid) to service_role;
