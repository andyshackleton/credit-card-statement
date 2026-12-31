-- Apply once, in a transaction after statement_preview_uploads.sql.
-- No addresses, financial figures or statement dates in plaintext payloads.
create table statement_preview.payment_mail (
  owner_id uuid not null references statement_preview.members(id) on delete cascade,
  event_key text primary key check (event_key ~ '^[0-9a-f]{64}$'),
  send_day integer not null,
  sealed text check (octet_length(sealed) between 40 and 2048),
  lease uuid, retry_at timestamptz, sent_at timestamptz,
  check ((sent_at is null) = (sealed is not null))
);
create index on statement_preview.payment_mail(owner_id);
create index on statement_preview.payment_mail(send_day) where sent_at is null;
revoke all on statement_preview.payment_mail from public, anon, authenticated, service_role;
alter table statement_preview.payment_mail enable row level security;
grant select,insert,update,delete on statement_preview.payment_mail to sc_preview_app;
create policy mailbox on statement_preview.payment_mail to sc_preview_app
  using (owner_id::text=current_setting('sc.owner',true) or current_setting('sc.mail_worker',true)='on')
  with check (owner_id::text=current_setting('sc.owner',true) or current_setting('sc.mail_worker',true)='on');
create policy recipient on statement_preview.members for select to sc_preview_app
  using (current_setting('sc.mail_worker',true)='on' and id::text=current_setting('sc.recipient',true) and plus);

grant sc_preview_app to postgres with inherit false, set true;
grant create on schema statement_preview to sc_preview_app;
set local role sc_preview_app;
alter function statement_preview.dispatch(jsonb) rename to dispatch_account;
revoke execute on function statement_preview.dispatch_account(jsonb) from anon;

create function statement_preview.dispatch(payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $rpc$
declare
  op text := payload->>'op';
  today integer := (now() at time zone 'Europe/London')::date - date '1970-01-01';
  result jsonb;
  job jsonb;
  item statement_preview.payment_mail%rowtype;
  uid uuid;
  addr text;
begin
  if op in ('claimMail','confirmMail','finishMail') then
    -- Reuse the existing role, JWT and server-credential gate before any queue operation.
    perform statement_preview.dispatch_account('{"op":"ready"}'::jsonb);
    perform set_config('sc.mail_worker','on',true);
    if op='claimMail' then
      delete from statement_preview.payment_mail where
        (send_day<today and sent_at is null) or sent_at < now()-interval '100 days';
      with due as (
        select event_key from statement_preview.payment_mail
        where send_day=today and sent_at is null and (retry_at is null or retry_at<=now())
        order by retry_at nulls first,event_key limit 1 for update skip locked
      )
      update statement_preview.payment_mail m set lease=gen_random_uuid(),retry_at=now()+interval '10 minutes'
        from due where m.event_key=due.event_key returning m.* into item;
      if not found then return '{"empty":true}'::jsonb; end if;
      return jsonb_build_object('key',item.event_key,'lease',item.lease);
    end if;
    select * into item from statement_preview.payment_mail
      where event_key=payload->>'key' and lease::text=payload->>'lease' and retry_at>now()
      and send_day=today and sent_at is null for update;
    if not found then return '{"skipped":true}'::jsonb; end if;
    if op='finishMail' then
      update statement_preview.payment_mail set sent_at=now(),sealed=null,lease=null,retry_at=null
        where event_key=item.event_key;
      return '{"ok":true}'::jsonb;
    end if;
    perform set_config('sc.recipient',item.owner_id::text,true);
    select address into addr from statement_preview.members where id=item.owner_id and plus;
    if not found then return '{"skipped":true}'::jsonb; end if;
    return jsonb_build_object('owner',item.owner_id,'address',addr,'sealed',item.sealed,'day',item.send_day);
  end if;
  if op is distinct from 'save' then return statement_preview.dispatch_account(payload); end if;

  -- Check the digest against the verified session before accepting a delivery address.
  result := statement_preview.dispatch_account(jsonb_build_object('op','status','session',payload->>'session'));
  if result ? 'error' then return result; end if;
  if result->'plus' is distinct from 'true'::jsonb then return '{"error":"tier"}'::jsonb; end if;
  uid := (result->>'id')::uuid;
  if payload ? 'recipient' and (payload->>'recipient') is distinct from current_setting('sc.address',true)
    then return '{"error":"address"}'::jsonb; end if;
  if payload ? 'jobs' and (jsonb_typeof(payload->'jobs')<>'array' or jsonb_array_length(payload->'jobs')>40
     or (jsonb_array_length(payload->'jobs')>0 and not (payload ? 'recipient')))
    then return '{"error":"invalid"}'::jsonb; end if;
  result := statement_preview.dispatch_account(payload);
  if result ? 'error' then return result; end if;
  -- Same transaction as the versioned vault write. Invalidate pending leases on changes.
  delete from statement_preview.payment_mail where owner_id=uid and sent_at is null;
  for job in select value from jsonb_array_elements(payload->'jobs') loop
    if (job->>'day')::integer between today and today+100 then
      insert into statement_preview.payment_mail(owner_id,event_key,send_day,sealed)
        values(uid,job->>'key',(job->>'day')::integer,job->>'sealed')
        on conflict(event_key) do nothing;
    end if;
  end loop;
  return result;
end
$rpc$;
revoke all on function statement_preview.dispatch(jsonb) from public,anon,authenticated,service_role;
grant execute on function statement_preview.dispatch(jsonb) to anon;
reset role;
-- Rebind the existing SQL entry point to the new wrapper.
create or replace function public.statement_check_preview_v1(payload jsonb) returns jsonb
language sql volatile security invoker set search_path = ''
return statement_preview.dispatch(payload);
revoke create on schema statement_preview from sc_preview_app;
revoke sc_preview_app from postgres granted by postgres;
do $guard$
begin
  if has_schema_privilege('sc_preview_app','statement_preview','CREATE')
     or exists(select from pg_roles r where r.rolname in ('anon','authenticated','service_role') and
        (has_schema_privilege(r.oid,'statement_preview','USAGE')
        or has_table_privilege(r.oid,'statement_preview.payment_mail','SELECT,INSERT,UPDATE,DELETE')
        or has_function_privilege(r.oid,'statement_preview.dispatch_account(jsonb)','EXECUTE')))
    then raise exception 'Unexpected preview access'; end if;
end
$guard$;
