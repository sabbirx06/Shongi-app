begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000001', 'parent@example.test', now()),
  ('00000000-0000-4000-8000-000000000002', 'family@example.test', now()),
  ('00000000-0000-4000-8000-000000000003', 'stranger@example.test', now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
declare med uuid; revision uuid; confirmed timestamptz; today date := (now() at time zone 'UTC')::date;
begin
  assert (select count(*) from public.medicines) = 0, 'new accounts start empty';
  insert into public.profiles (name) values ('Parent');
  insert into public.family_links (email) values ('family@example.test');
  perform set_config('test.invite', (select code::text from public.family_links), true);
  med := public.save_medicine(null, 'Example', '', '23:00', 'UTC', false);
  perform set_config('test.med', med::text, true);
  perform public.record_dose(med, today, false);
  assert (select snooze_until from public.doses where medicine_id = med) > now(), 'snooze written';
  confirmed := (public.record_dose(med, today, true)).taken_at;
  assert confirmed is not null, 'confirmation written';
  assert (public.record_dose(med, today, true)).taken_at = confirmed, 'confirmation retries keep the original receipt';
  assert (public.record_dose(med, today, false)).taken_at = confirmed, 'a retry cannot undo Taken';
  assert (select count(*) from public.doses) = 1, 'one row per scheduled dose';
  revision := public.save_medicine(med, 'Edited', '', '07:00', 'UTC', false);
  assert (select first_day from public.medicines where id = revision) = today + 1, 'same-day edit does not create a second taken occurrence';
  assert (select name from public.medicines where id = med) = 'Example', 'schedule history stays immutable';
  assert (select count(*) from public.doses) = 1, 'history retained';
  begin
    perform public.record_dose(revision, today, true);
    raise exception 'recorded before effective day' using errcode = 'ZX001';
  exception when raise_exception then null;
  end;
  begin
    perform public.acknowledge_alert(auth.uid(), '00000000-0000-4000-8000-000000000009');
    raise exception 'parent could acknowledge its own alert' using errcode = 'ZX001';
  exception when raise_exception then null;
  end;
  insert into public.food (day,text) values (today, 'Private entry');
  insert into public.groceries (name, quantity, monthly) values ('Rice','2 kg',true);
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
do $$
begin
  assert (select count(*) from public.medicines) = 0, 'unlinked accounts cannot see medicine';
  begin
    perform public.accept_invite(current_setting('test.invite')::uuid);
    raise exception 'invite accepted by wrong email' using errcode = 'ZX001';
  exception when raise_exception then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
declare parent uuid := '00000000-0000-4000-8000-000000000001';
begin
  assert public.accept_invite(current_setting('test.invite')::uuid) = parent, 'invitation links the two accounts';
  assert (select count(*) from public.doses) = 1, 'linked family sees dose';
  assert (select count(*) from public.food) = 0, 'food diary is private';
  assert (select count(*) from public.groceries) = 1, 'family sees the grocery list';
  begin
    perform public.record_dose(current_setting('test.med')::uuid, (now() at time zone 'UTC')::date, true);
    raise exception 'family recorded a parent dose' using errcode = 'ZX001';
  exception when raise_exception then null;
  end;
  perform public.register_device('test_firebase_token_123456789', null);
  insert into storage.objects (bucket_id,name) values ('family-voice',parent::text || '/' || auth.uid()::text || '/reminder');
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
declare sos uuid := '00000000-0000-4000-8000-000000000009';
begin
  insert into public.alerts (id,kind,text) values (sos,'sos','SOS') on conflict do nothing;
  insert into public.alerts (id,kind,text) values (sos,'sos','SOS') on conflict do nothing;
  perform public.record_checkin('00000000-0000-4000-8000-000000000010','I am fine','fine');
  perform public.record_checkin('00000000-0000-4000-8000-000000000011','Unwell','unwell');
  perform public.record_checkin('00000000-0000-4000-8000-000000000011','Unwell','unwell');
  assert (select count(*) from public.alerts) = 2, 'SOS and concerning check-in are idempotent';
  assert (select count(*) from public.checkins) = 2, 'fine and concerning check-ins were saved';
  assert (select count(*) from storage.objects where bucket_id = 'family-voice') = 1, 'parent can play recording';
end;
$$;

set local role service_role;
do $$ begin
  assert (select count(*) from public.claim_push_deliveries()) = 2, 'one job per alert and registered family device';
  assert (select count(*) from public.claim_push_deliveries()) = 0, 'claimed jobs are leased';
end; $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
declare parent uuid := '00000000-0000-4000-8000-000000000001';
declare sos uuid := '00000000-0000-4000-8000-000000000009';
declare receipt timestamptz;
begin
  receipt := public.acknowledge_alert(parent,sos);
  assert receipt is not null, 'family acknowledgement has a server timestamp';
  assert public.acknowledge_alert(parent,sos) = receipt, 'acknowledgement retries keep original timestamp';
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$ begin
  assert (select count(*) from public.alerts where acknowledged_at is not null) = 1, 'parent sees acknowledgement';
  delete from public.family_links where code = current_setting('test.invite')::uuid;
  assert (select count(*) from storage.objects where bucket_id = 'family-voice') = 0, 'revoked voice is hidden';
end; $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  assert (select count(*) from public.alerts) = 0, 'revoked family cannot see alerts';
  assert (select count(*) from public.medicines) = 0, 'revoked family cannot see schedules';
  assert (select count(*) from public.doses) = 0, 'revoked family cannot see confirmations';
  begin
    perform public.acknowledge_alert('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000009');
    raise exception 'revoked family acknowledged alert' using errcode = 'ZX001';
  exception when raise_exception then null;
  end;
end;
$$;
rollback;
