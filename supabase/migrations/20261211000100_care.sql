create schema if not exists care_private;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade default auth.uid(),
  name text not null default '' check (length(name) <= 60),
  parent_phone text not null default '' check (parent_phone ~ '^[+0-9 ()-]{0,24}$'),
  family_phone text not null default '' check (family_phone ~ '^[+0-9 ()-]{0,24}$'),
  blood text not null default '' check (length(blood) <= 12),
  allergy text not null default '' check (length(allergy) <= 120)
);

create table public.family_links (
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  email text not null check (length(email) <= 254 and email = lower(trim(email))),
  code uuid not null unique default gen_random_uuid(),
  family_id uuid references auth.users on delete cascade,
  primary key (owner_id, email),
  check (owner_id <> family_id)
);
create index family_links_member on public.family_links(family_id, owner_id);

create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  local_name text not null default '' check (length(local_name) <= 80),
  local_time time not null check (local_time < time '24:00'),
  zone text not null,
  first_day date not null,
  last_day date
);
create index medicines_owner on public.medicines(owner_id);

create table public.doses (
  medicine_id uuid not null references public.medicines on delete cascade,
  day date not null,
  taken_at timestamptz,
  snooze_until timestamptz,
  primary key (medicine_id, day)
);

create table public.checkins (
  owner_id uuid not null references auth.users on delete cascade,
  id uuid not null,
  text text not null check (length(trim(text)) between 1 and 200),
  level text not null check (level in ('fine','unwell','urgent')),
  received_at timestamptz not null default now(),
  primary key (owner_id, id)
);

create table public.alerts (
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  id uuid not null,
  kind text not null check (kind in ('sos','checkin')),
  text text not null check (length(text) <= 240),
  received_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users on delete set null,
  primary key (owner_id, id)
);

create table public.groceries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (length(trim(name)) between 1 and 120),
  quantity text not null default '' check (length(quantity) <= 40),
  monthly boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.food (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  day date not null,
  text text not null check (length(trim(text)) between 1 and 240),
  created_at timestamptz not null default now()
);

create table public.push_devices (
  id text primary key check (length(id) between 16 and 1024),
  user_id uuid not null references auth.users on delete cascade,
  subscription jsonb
);

create table public.push_deliveries (
  owner_id uuid not null,
  alert_id uuid not null,
  device_id text not null references public.push_devices on delete cascade,
  recipient_id uuid not null references auth.users on delete cascade,
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  primary key (owner_id, alert_id, device_id),
  foreign key (owner_id, alert_id) references public.alerts on delete cascade
);

alter table public.profiles enable row level security;
alter table public.family_links enable row level security;
alter table public.medicines enable row level security;
alter table public.doses enable row level security;
alter table public.checkins enable row level security;
alter table public.alerts enable row level security;
alter table public.groceries enable row level security;
alter table public.food enable row level security;
alter table public.push_devices enable row level security;
alter table public.push_deliveries enable row level security;

revoke all on public.profiles, public.family_links, public.medicines, public.doses, public.checkins,
  public.alerts, public.groceries, public.food, public.push_devices, public.push_deliveries from public, anon, authenticated;
grant select on public.profiles, public.family_links, public.medicines, public.doses, public.checkins,
  public.alerts, public.groceries, public.food to authenticated;
grant insert (id, name, parent_phone, family_phone, blood, allergy),
  update (id, name, parent_phone, family_phone, blood, allergy) on public.profiles to authenticated;
grant insert (owner_id, email) on public.family_links to authenticated;
grant delete on public.family_links to authenticated;
grant insert (owner_id, id, kind, text) on public.alerts to authenticated;
grant insert (id, name, quantity, monthly), update (quantity), delete on public.groceries to authenticated;
grant insert (id, day, text), delete on public.food to authenticated;
grant select, delete on public.push_devices to authenticated;
grant select, update, delete on public.push_devices, public.push_deliveries to service_role;
grant select on public.family_links, public.alerts to service_role;

create policy family_read on public.family_links for select to authenticated
  using (owner_id = (select auth.uid()) or family_id = (select auth.uid()));
create policy family_invite on public.family_links for insert to authenticated
  with check (owner_id = (select auth.uid()) and family_id is null);
create policy family_revoke on public.family_links for delete to authenticated
  using (owner_id = (select auth.uid()));

create function public.can_read_care(owner uuid) returns boolean
language sql stable set search_path = '' as $$
  select owner = (select auth.uid()) or exists (
    select 1 from public.family_links where owner_id = owner and family_id = (select auth.uid())
  );
$$;
revoke execute on function public.can_read_care(uuid) from public, anon;
grant execute on function public.can_read_care(uuid) to authenticated;
create policy profile_read on public.profiles for select to authenticated using (public.can_read_care(id));
create policy profile_create on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profile_edit on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy medicines_read on public.medicines for select to authenticated using (public.can_read_care(owner_id));
create policy doses_read on public.doses for select to authenticated
  using (exists (select 1 from public.medicines where id = medicine_id));
create policy checkins_read on public.checkins for select to authenticated using (public.can_read_care(owner_id));
create policy alerts_read on public.alerts for select to authenticated using (public.can_read_care(owner_id));
create policy sos_create on public.alerts for insert to authenticated with check (owner_id = (select auth.uid()) and kind = 'sos');
create policy groceries_read on public.groceries for select to authenticated using (public.can_read_care(owner_id));
create policy groceries_create on public.groceries for insert to authenticated with check (owner_id = (select auth.uid()));
create policy groceries_edit on public.groceries for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy groceries_delete on public.groceries for delete to authenticated using (owner_id = (select auth.uid()));
create policy food_read on public.food for select to authenticated using (owner_id = (select auth.uid()));
create policy food_create on public.food for insert to authenticated with check (owner_id = (select auth.uid()));
create policy food_delete on public.food for delete to authenticated using (owner_id = (select auth.uid()));
create policy own_devices on public.push_devices for select to authenticated using (user_id = (select auth.uid()));
create policy remove_device on public.push_devices for delete to authenticated using (user_id = (select auth.uid()));

create function care_private.accept_invite(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  update public.family_links link set family_id = auth.uid()
    where link.code = invite and link.owner_id <> auth.uid()
      and (link.family_id is null or link.family_id = auth.uid())
      and exists (select 1 from auth.users u where u.id = auth.uid()
        and u.email_confirmed_at is not null and lower(u.email) = link.email)
    returning link.owner_id into result;
  if result is null then raise exception 'Invitation unavailable for this account'; end if;
  return result;
end;
$$;

create function care_private.save_medicine(
  previous uuid, medicine_name text, translated_name text, scheduled_time time, timezone_name text, retire boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare old public.medicines; local_now timestamp; first_date date; cutoff date; result uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if previous is not null then
    select * into old from public.medicines
      where id = previous and owner_id = auth.uid() and last_day is null for update;
    if not found then raise exception 'Schedule is no longer active'; end if;
    local_now := now() at time zone old.zone;
    cutoff := local_now::date - 1;
    if old.first_day <= local_now::date and (
      local_now::time >= old.local_time or exists (
        select 1 from public.doses where medicine_id = previous and day = local_now::date
      )
    ) then cutoff := local_now::date; end if;
    update public.medicines set last_day = cutoff where id = previous;
    if retire then return previous; end if;
    timezone_name := old.zone;
    first_date := greatest(local_now::date, old.first_day, cutoff + 1);
  else
    if retire then raise exception 'Select a schedule'; end if;
    if not exists (select 1 from pg_catalog.pg_timezone_names where name = timezone_name) then
      raise exception 'Invalid time zone';
    end if;
    first_date := (now() at time zone timezone_name)::date;
  end if;
  insert into public.medicines (owner_id, name, local_name, local_time, zone, first_day)
    values (auth.uid(), trim(medicine_name), coalesce(trim(translated_name), ''), scheduled_time, timezone_name, first_date)
    returning id into result;
  return result;
end;
$$;

create function care_private.record_dose(medicine uuid, scheduled_day date, take boolean) returns public.doses
language plpgsql security definer set search_path = '' as $$
declare schedule public.medicines; result public.doses; local_today date;
begin
  select * into schedule from public.medicines where id = medicine and owner_id = auth.uid() for update;
  if not found then raise exception 'Medicine unavailable'; end if;
  select * into result from public.doses where medicine_id = medicine and day = scheduled_day;
  if result.taken_at is not null then return result; end if;
  local_today := (now() at time zone schedule.zone)::date;
  if scheduled_day is null or take is null or scheduled_day < schedule.first_day
    or (scheduled_day <> local_today and not (scheduled_day = local_today - 1
      and coalesce((result.snooze_until at time zone schedule.zone)::date = local_today, false)))
    or scheduled_day > coalesce(schedule.last_day, local_today) then
    raise exception 'Dose unavailable for that day';
  end if;
  insert into public.doses as existing (medicine_id, day, taken_at, snooze_until)
    values (medicine, scheduled_day, case when take then now() end, case when not take then now() + interval '10 minutes' end)
    on conflict (medicine_id, day) do update
    set taken_at = excluded.taken_at,
        snooze_until = case when take then null when existing.snooze_until > now() then existing.snooze_until else excluded.snooze_until end
    returning * into result;
  return result;
end;
$$;

create function care_private.record_checkin(event_id uuid, answer text, severity text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.checkins (owner_id, id, text, level) values (auth.uid(), event_id, trim(answer), severity)
    on conflict do nothing;
  if found and severity in ('unwell','urgent') then
    insert into public.alerts (owner_id, id, kind, text) values (auth.uid(), event_id, 'checkin', trim(answer));
  end if;
end;
$$;

create function care_private.acknowledge_alert(parent uuid, alert uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare result timestamptz;
begin
  perform 1 from public.family_links where owner_id = parent and family_id = auth.uid() for share;
  if not found then raise exception 'Family access required'; end if;
  update public.alerts set acknowledged_at = coalesce(acknowledged_at, now()), acknowledged_by = coalesce(acknowledged_by, auth.uid())
    where owner_id = parent and id = alert returning acknowledged_at into result;
  if not found then raise exception 'Alert unavailable'; end if;
  return result;
end;
$$;

create function care_private.register_device(device text, details jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or device is null or length(device) not between 16 and 1024 then raise exception 'Invalid device'; end if;
  if details is not null and (
    jsonb_typeof(details) <> 'object' or (details->>'endpoint') is distinct from device
    or device !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[A-Za-z0-9_./~:%?&=+@-]+$'
    or coalesce(details #>> '{keys,p256dh}', '') !~ '^[A-Za-z0-9_-]{87}$'
    or coalesce(details #>> '{keys,auth}', '') !~ '^[A-Za-z0-9_-]{22}$'
  ) then raise exception 'Unsupported Web Push subscription'; end if;
  if details is null and device !~ '^[A-Za-z0-9_:-]+$' then raise exception 'Invalid FCM token'; end if;
  insert into public.push_devices as existing values (device, auth.uid(), details)
    on conflict (id) do update set user_id = excluded.user_id, subscription = excluded.subscription
    where existing.user_id is distinct from excluded.user_id or existing.subscription is distinct from excluded.subscription;
end;
$$;

create function public.accept_invite(invite uuid) returns uuid
  language sql set search_path = '' return care_private.accept_invite(invite);
create function public.save_medicine(previous uuid, medicine_name text, translated_name text, scheduled_time time, timezone_name text, retire boolean)
  returns uuid language sql set search_path = '' return care_private.save_medicine(previous, medicine_name, translated_name, scheduled_time, timezone_name, retire);
create function public.record_dose(medicine uuid, scheduled_day date, take boolean) returns public.doses
  language sql set search_path = '' return care_private.record_dose(medicine, scheduled_day, take);
create function public.record_checkin(event_id uuid, answer text, severity text) returns void
  language sql set search_path = '' as $$ select care_private.record_checkin(event_id, answer, severity); $$;
create function public.acknowledge_alert(parent uuid, alert uuid) returns timestamptz
  language sql set search_path = '' return care_private.acknowledge_alert(parent, alert);
create function public.register_device(device text, details jsonb) returns void
  language sql set search_path = '' as $$ select care_private.register_device(device, details); $$;

revoke execute on function public.accept_invite(uuid), public.save_medicine(uuid,text,text,time,text,boolean),
  public.record_dose(uuid,date,boolean), public.record_checkin(uuid,text,text), public.acknowledge_alert(uuid,uuid),
  public.register_device(text,jsonb) from public, anon;
grant execute on function public.accept_invite(uuid), public.save_medicine(uuid,text,text,time,text,boolean),
  public.record_dose(uuid,date,boolean), public.record_checkin(uuid,text,text), public.acknowledge_alert(uuid,uuid),
  public.register_device(text,jsonb) to authenticated;

create function care_private.enqueue_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_deliveries (owner_id, alert_id, device_id, recipient_id)
    select new.owner_id, new.id, device.id, device.user_id
    from public.push_devices device
    where exists (select 1 from public.family_links link where link.owner_id = new.owner_id and link.family_id = device.user_id);
  return new;
end;
$$;
create trigger enqueue_alert after insert on public.alerts for each row execute function care_private.enqueue_alert();

create function public.claim_push_deliveries() returns setof public.push_deliveries
language sql set search_path = '' as $$
  delete from public.push_deliveries where attempts >= 5 and available_at <= now();
  with pending as (
    select owner_id, alert_id, device_id from public.push_deliveries
    where available_at <= now() and attempts < 5 order by available_at limit 25 for update skip locked
  )
  update public.push_deliveries as delivery set attempts = delivery.attempts + 1,
    available_at = now() + interval '1 minute' * power(2, delivery.attempts)
    from pending where (delivery.owner_id, delivery.alert_id, delivery.device_id) = (pending.owner_id, pending.alert_id, pending.device_id)
    returning delivery.*;
$$;
revoke execute on function public.claim_push_deliveries() from public, anon, authenticated;
grant execute on function public.claim_push_deliveries() to service_role;

revoke execute on all functions in schema care_private from public, anon, authenticated;
grant execute on function care_private.accept_invite(uuid), care_private.save_medicine(uuid,text,text,time,text,boolean),
  care_private.record_dose(uuid,date,boolean), care_private.record_checkin(uuid,text,text),
  care_private.acknowledge_alert(uuid,uuid), care_private.register_device(text,jsonb) to authenticated;
grant usage on schema care_private to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-voice', 'family-voice', false, 5000000, array['audio/webm','audio/mp4','audio/ogg']);

create policy voice_read on storage.objects for select to authenticated using (
  bucket_id = 'family-voice' and name = split_part(name, '/', 1) || '/' || split_part(name, '/', 2) || '/reminder'
  and exists (select 1 from public.family_links link
    where link.owner_id::text = split_part(name, '/', 1) and link.family_id::text = split_part(name, '/', 2))
);
create policy voice_create on storage.objects for insert to authenticated with check (
  bucket_id = 'family-voice' and name = split_part(name, '/', 1) || '/' || (select auth.uid())::text || '/reminder'
  and exists (select 1 from public.family_links link where link.owner_id::text = split_part(name, '/', 1) and link.family_id = (select auth.uid()))
);
create policy voice_edit on storage.objects for update to authenticated
  using (bucket_id = 'family-voice' and name = split_part(name, '/', 1) || '/' || (select auth.uid())::text || '/reminder'
    and exists (select 1 from public.family_links link where link.owner_id::text = split_part(name, '/', 1) and link.family_id = (select auth.uid())))
  with check (bucket_id = 'family-voice' and name = split_part(name, '/', 1) || '/' || (select auth.uid())::text || '/reminder'
    and exists (select 1 from public.family_links link where link.owner_id::text = split_part(name, '/', 1) and link.family_id = (select auth.uid())));
