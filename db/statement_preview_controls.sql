-- Apply in one transaction after statement_preview_mail.sql. No scheduler changes.
-- Existing accounts receive a full grace period as previous activity is unknown.
alter table statement_preview.members add column last_verified_at timestamptz not null default now();
create index members_verified_at on statement_preview.members(last_verified_at);
create index sessions_address on statement_preview.sessions(address);
alter table statement_preview.sessions add constraint sessions_member_fk
  foreign key (address) references statement_preview.members(address) on delete cascade;
grant update(last_verified_at),delete on statement_preview.members to sc_preview_app;
create policy erase_identity on statement_preview.members as restrictive for delete to sc_preview_app
  using (address=current_setting('sc.address',true) and id::text=current_setting('sc.owner',true));

-- Also used by the optional operator job. A calendar anniversary in London
-- handles leap years and daylight saving independently of the DB session zone.
create function statement_preview.deadline(last_visit timestamptz) returns timestamptz
  language sql stable strict security invoker set search_path=''
  return ((last_visit at time zone 'Europe/London') + interval '12 months') at time zone 'Europe/London';
revoke all on function statement_preview.deadline(timestamptz) from public,anon,authenticated,service_role;
grant execute on function statement_preview.deadline(timestamptz) to sc_preview_app;

-- Caller must already be scoped to this address, or the database maintenance operator.
-- Serialize sign-in, account deletion and cleanup before locking a member.
create function statement_preview.expire_member(addr text) returns boolean
language plpgsql volatile security invoker set search_path='' as $body$
declare uid uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(addr,73105));
  select m.id into uid from statement_preview.members m where m.address=addr
    and statement_preview.deadline(m.last_verified_at)<=now() for update;
  if not found then return false; end if;
  perform set_config('sc.owner',uid::text,true);
  delete from statement_preview.challenges where address=addr;
  delete from statement_preview.members where id=uid and address=addr;
  if not found then raise exception 'Expiry failed'; end if;
  return true;
end
$body$;
revoke all on function statement_preview.expire_member(text) from public,anon,authenticated,service_role;
grant execute on function statement_preview.expire_member(text) to sc_preview_app;

-- Private operator-only command. No cron extension or scheduled job installed here.
create function statement_preview.cleanup_inactive() returns integer
language plpgsql volatile security invoker set search_path='' as $body$
declare addr text; removed integer:=0;
begin
  for addr in select m.address from statement_preview.members m
      where statement_preview.deadline(m.last_verified_at)<=now() order by m.address loop
    if statement_preview.expire_member(addr) then removed:=removed+1; end if;
  end loop;
  delete from statement_preview.challenges where expires<=now();
  delete from statement_preview.sessions where expires<=now();
  delete from statement_preview.throttle where expires<=now();
  delete from statement_preview.limits where period<date_trunc('month',now() at time zone 'Europe/London')::date;
  delete from statement_preview.payment_mail where sent_at<now()-interval '100 days'
    or (sent_at is null and send_day<(now() at time zone 'Europe/London')::date-date '1970-01-01');
  return removed;
end
$body$;
revoke all on function statement_preview.cleanup_inactive() from public,anon,authenticated,service_role,sc_preview_app;

grant sc_preview_app to postgres with inherit false, set true;
grant create on schema statement_preview to sc_preview_app;
set local role sc_preview_app;
alter function statement_preview.dispatch(jsonb) rename to dispatch_mail;
revoke all on function statement_preview.dispatch_mail(jsonb) from public,anon,authenticated,service_role;
create function statement_preview.dispatch(payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $rpc$
declare
  op text:=payload->>'op';
  addr text;
  result jsonb;
  uid uuid;
  last_visit timestamptz;
  expires_at timestamptz;
  usage_record jsonb;
  deliveries jsonb;
begin
  if op is null or op not in ('start','verify','erase','export','status','enable','check') then
    return statement_preview.dispatch_mail(payload);
  end if;
  -- Apply the same gateway credential and role checks before any access.
  perform statement_preview.dispatch_account('{"op":"ready"}'::jsonb);
  if op in ('start','verify') then
    addr:=payload->>'address';
    if coalesce(addr,'') !~ '^[0-9a-f]{64}$' then return '{"error":"invalid"}'::jsonb; end if;
    perform set_config('sc.address',addr,true);
    perform pg_advisory_xact_lock(hashtextextended(addr,73105));
    result:=statement_preview.dispatch_mail(payload);
    if op='verify' and result->'ok'='true'::jsonb then
      -- No unverified request can erase an account. A successful proof after
      -- expiry starts a new Free membership before any history can be read.
      if statement_preview.expire_member(addr) then
        insert into statement_preview.members(address) values(addr);
        insert into statement_preview.sessions(ticket,address,expires,check_until)
          values(payload->>'session',addr,now()+interval '12 hours',
            case when payload->'upload'='true'::jsonb then now()+interval '10 minutes' end);
      end if;
      update statement_preview.members set last_verified_at=now() where address=addr;
      if not found then raise exception 'Missing member'; end if;
    end if;
    return result;
  end if;
  if op='erase' then
    perform set_config('sc.ticket',payload->>'session',true);
    select s.address into addr from statement_preview.sessions s
      where s.ticket=payload->>'session' and s.expires>now();
    if not found then return '{"error":"session"}'::jsonb; end if;
    perform pg_advisory_xact_lock(hashtextextended(addr,73105));
  end if;
  if op in ('erase','export') then
    result:=statement_preview.dispatch_account(jsonb_build_object('op','status','session',payload->>'session'));
  else
    result:=statement_preview.dispatch_mail(payload);
  end if;
  if result ? 'error' then return result; end if;
  uid:=(result->>'id')::uuid;
  select m.address,m.last_verified_at into addr,last_visit from statement_preview.members m where m.id=uid;
  if not found then return '{"error":"session"}'::jsonb; end if;
  if op='erase' then
    if payload->>'confirm' is distinct from 'DELETE' then return '{"error":"invalid"}'::jsonb; end if;
    -- Verify this specific session is recent, even if another device signed in.
    -- Upgrade preserves its original 12-hour expiry.
    select s.expires into expires_at from statement_preview.sessions s
      where s.ticket=payload->>'session' and s.address=addr for update;
    if not found or expires_at<=now()+interval '11 hours 50 minutes' then
      return '{"error":"recent"}'::jsonb;
    end if;
    delete from statement_preview.challenges where address=addr;
    -- Foreign keys also remove sessions, vault, limits and all queued/sent mail.
    delete from statement_preview.members where id=uid and address=addr;
    if not found then raise exception 'Erasure failed'; end if;
    return '{"deleted":true}'::jsonb;
  end if;
  result:=result||jsonb_build_object('lastVerifiedAt',last_visit,'inactiveAt',statement_preview.deadline(last_visit));
  if op='export' then
    select jsonb_build_object('month',to_char(l.period,'YYYY-MM'),'uploads',l.uploads,
      'distinctStatements',cardinality(l.used)) into usage_record from statement_preview.limits l where l.owner_id=uid;
    select jsonb_agg(jsonb_build_object('scheduledDate',date '1970-01-01'+p.send_day,'sentAt',p.sent_at)
      order by p.send_day) into deliveries from statement_preview.payment_mail p where p.owner_id=uid;
    result:=result||jsonb_build_object('freeUsage',usage_record,'reminders',coalesce(deliveries,'[]'::jsonb));
  end if;
  return result;
end
$rpc$;
revoke all on function statement_preview.dispatch(jsonb) from public,anon,authenticated,service_role;
grant execute on function statement_preview.dispatch(jsonb) to anon;
reset role;
create or replace function public.statement_check_preview_v1(payload jsonb) returns jsonb
language sql volatile security invoker set search_path=''
return statement_preview.dispatch(payload);
revoke create on schema statement_preview from sc_preview_app;
revoke sc_preview_app from postgres granted by postgres;
do $guard$
begin
  if has_schema_privilege('sc_preview_app','statement_preview','CREATE')
    or exists(select from pg_roles r where r.rolname in ('anon','authenticated','service_role') and
      (has_schema_privilege(r.oid,'statement_preview','USAGE')
       or has_table_privilege(r.oid,'statement_preview.members','SELECT,INSERT,UPDATE,DELETE')
       or has_function_privilege(r.oid,'statement_preview.dispatch_mail(jsonb)','EXECUTE')
       or has_function_privilege(r.oid,'statement_preview.cleanup_inactive()','EXECUTE')))
  then raise exception 'Unexpected privileges'; end if;
end
$guard$;
