-- Apply after statement_preview_remember.sql. Keep account identity and saved history.
-- An outstanding email challenge is tied to the previous sign-in rules.
delete from statement_preview.challenges;
delete from statement_preview.sessions where verified_until is not null;
alter table statement_preview.sessions drop column verified_until;
alter table statement_preview.sessions add column check_until timestamptz;
grant update(check_until) on statement_preview.sessions to sc_preview_app;
alter table statement_preview.limits add column uploads integer not null default 0 check (uploads>=0);
update statement_preview.limits set uploads=cardinality(used);
grant sc_preview_app to postgres with inherit false, set true;
grant create on schema statement_preview to sc_preview_app;
set local role sc_preview_app;
create or replace function statement_preview.dispatch(payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $rpc$
declare
  access_key text := nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-sc-gateway';
  op text := payload->>'op';
  addr text := payload->>'address';
  sid text := payload->>'session';
  challenge text := payload->>'nonce';
  proof_tag text := payload->>'proof';
  stored_tag text;
  recent_until timestamptz;
  returning_member boolean;
  upload_count integer;
  link_tag text := payload->>'linkProof';
  replacement text := payload->>'replacement';
  bucket_id text;
  k integer;
  uid uuid;
  on_plus boolean;
  month_start date := date_trunc('month',now() at time zone 'Europe/London')::date;
  checks text[];
  marker text := payload->>'marker';
  rev integer;
  ciphertext text;
begin
  -- This app verifies email independently. Only the preview server may call
  -- through the publishable-key transport, never a signed-in user's JWT.
  if current_setting('role',true) is distinct from 'anon'
    or (nullif(current_setting('request.jwt.claims',true),'')::jsonb ->> 'sub') is not null
    or access_key is null or access_key !~ '^[0-9a-f]{64}$'
    or not exists (select 1 from statement_preview.gateway_key g
                   where g.digest=sha256(convert_to(access_key,'UTF8'))) then
    raise insufficient_privilege using message='Access denied';
  end if;
  if op='ready' then return '{"ok":true}'::jsonb; end if;
  if op is null or op not in ('start','cancel','verify','logout','status','enable','check','save') then
    return '{"error":"invalid"}'::jsonb;
  end if;

  if op in ('start','cancel','verify') then
    if coalesce(addr,'') !~ '^[0-9a-f]{64}$' or coalesce(proof_tag,'') !~ '^[0-9a-f]{64}$'
       or coalesce(challenge,'') !~ '^[0-9a-f]{64}$' then return '{"error":"invalid"}'::jsonb; end if;
    perform set_config('sc.address',addr,true);
    if op='cancel' then
      delete from statement_preview.challenges c where c.address=addr and c.proof in (proof_tag,link_tag) and c.nonce=challenge;
      return '{"ok":true}'::jsonb;
    end if;
    if op='start' then
      delete from statement_preview.throttle where expires<=now();
      delete from statement_preview.challenges where expires<=now();
      delete from statement_preview.sessions where expires<=now();
      -- Each limit is checked in this transaction. Rejecting a later limit
      -- must not consume a slot in any of the earlier buckets.
      begin
        for k in 0..2 loop
          bucket_id := payload->'buckets'->>k;
          if coalesce(bucket_id,'') !~ '^[0-9a-f]{64}$' then raise exception 'Invalid bucket'; end if;
          perform set_config('sc.bucket',bucket_id,true);
          insert into statement_preview.throttle as t(bucket,hits,expires)
            values(bucket_id,1,now()+case when k=2 then interval '60 seconds' else interval '1 hour' end)
            on conflict(bucket) do update set hits=t.hits+1 where t.hits<case k when 0 then 20 when 1 then 5 else 1 end;
          if not found then raise sqlstate 'P0409'; end if;
        end loop;
      exception when sqlstate 'P0409' then return '{"error":"limit"}'::jsonb;
      end;
      if coalesce(link_tag,'') !~ '^[0-9a-f]{64}$' then return '{"error":"invalid"}'::jsonb; end if;
      select exists(select 1 from statement_preview.members m where m.address=addr) into returning_member;
      if not returning_member then proof_tag:=link_tag; end if;
      insert into statement_preview.challenges(address,proof,nonce,expires)
        values(addr,proof_tag,challenge,now()+interval '10 minutes')
        on conflict(address) do update set proof=excluded.proof,nonce=excluded.nonce,attempts=0,expires=excluded.expires;
      -- This choice stays on the server. The public response is identical.
      return jsonb_build_object('ok',true,'returning',returning_member);
    end if;
  end if;

  if coalesce(sid,'') !~ '^[0-9a-f]{64}$' then return '{"error":"session"}'::jsonb; end if;
  perform set_config('sc.ticket',sid,true);
  if op='verify' then
    update statement_preview.challenges c set attempts=attempts+1
      where c.address=addr and c.nonce=challenge and c.expires>now() and c.attempts<5
      returning c.proof into stored_tag;
    -- Returning normally commits the attempt count on a failed check.
    if stored_tag is distinct from proof_tag then return '{"error":"code"}'::jsonb; end if;
    delete from statement_preview.challenges c where c.address=addr;
    insert into statement_preview.members(address) values(addr) on conflict do nothing;
    select m.plus into on_plus from statement_preview.members m where m.address=addr for update;
    -- A successful challenge releases the resend delay for the next PDF.
    -- Both hourly limits continue to apply.
    bucket_id:=payload->>'minuteBucket';
    if bucket_id ~ '^[0-9a-f]{64}$' then
      perform set_config('sc.bucket',bucket_id,true);
      delete from statement_preview.throttle t where t.bucket=bucket_id;
    end if;
    insert into statement_preview.sessions(ticket,address,expires,check_until)
      values(sid,addr,now()+interval '12 hours',
        case when not on_plus and payload->'upload'='true'::jsonb then now()+interval '10 minutes' end);
    return '{"ok":true}'::jsonb;
  end if;
  if op='logout' then
    delete from statement_preview.sessions s where s.ticket=sid;
    return '{"ok":true}'::jsonb;
  end if;

  -- Ignore caller identity fields. Ownership comes from the active session.
  select s.address into addr from statement_preview.sessions s
    where s.ticket=sid and s.expires>now();
  if not found then return '{"error":"session"}'::jsonb; end if;
  perform set_config('sc.address',addr,true);
  select m.id,m.plus into uid,on_plus from statement_preview.members m where m.address=addr for update;
  if not found then return '{"error":"session"}'::jsonb; end if;
  perform set_config('sc.owner',uid::text,true);
  if op='enable' then
    if on_plus or coalesce(replacement,'') !~ '^[0-9a-f]{64}$' or replacement=sid then
      return '{"error":"conflict"}'::jsonb;
    end if;
    if payload->'consent' is distinct from 'true'::jsonb then return '{"error":"tier"}'::jsonb; end if;
    -- Issue a fresh, short session at the change of privilege.
    delete from statement_preview.sessions s where s.ticket=sid and s.expires>now()
      returning s.expires into recent_until;
    if not found then return '{"error":"session"}'::jsonb; end if;
    perform set_config('sc.ticket',replacement,true);
    insert into statement_preview.sessions(ticket,address,expires) values(replacement,addr,recent_until);
    update statement_preview.members m set plus=true where m.id=uid;
    on_plus:=true;
  end if;
  if not on_plus then
    if op not in ('status','check') then return '{"error":"tier"}'::jsonb; end if;
    select l.used,l.uploads into checks,upload_count from statement_preview.limits l where l.owner_id=uid and l.period=month_start;
    checks:=coalesce(checks,'{}'::text[]);
    if op='check' then
      if coalesce(marker,'') !~ '^[0-9a-f]{64}$' then return '{"error":"invalid"}'::jsonb; end if;
      -- Only one request can spend this upload permission, including repeats.
      update statement_preview.sessions s set check_until=null where s.ticket=sid and s.check_until>now();
      if not found then return '{"error":"proof"}'::jsonb; end if;
      if not (marker=any(checks)) then
        if cardinality(checks)>=3 then return '{"error":"quota"}'::jsonb; end if;
        checks:=array_append(checks,marker);
      end if;
      upload_count:=coalesce(upload_count,0)+1;
      insert into statement_preview.limits(owner_id,period,used,uploads) values(uid,month_start,checks,upload_count)
        on conflict(owner_id) do update set period=excluded.period,used=excluded.used,uploads=excluded.uploads;
    end if;
    return jsonb_build_object('plus',false,'left',3-cardinality(checks),'id',uid,'uploads',coalesce(upload_count,0),
       'reset',to_char(month_start+interval '1 month','FMDD FMMonth YYYY'));
  end if;
  if op='check' then return '{"error":"conflict"}'::jsonb; end if;
  select v.version,v.sealed into rev,ciphertext from statement_preview.vault v where v.owner_id=uid;
  rev:=coalesce(rev,0);
  if op='save' then
    if payload->'version' is distinct from to_jsonb(rev) then return '{"error":"conflict"}'::jsonb; end if;
    ciphertext:=payload->>'sealed';
    if ciphertext is null or octet_length(ciphertext) not between 40 and 1048576
       or ciphertext ~ '[^a-zA-Z0-9+/=]' then return '{"error":"invalid"}'::jsonb; end if;
    insert into statement_preview.vault(owner_id,version,sealed) values(uid,rev+1,ciphertext)
      on conflict(owner_id) do update set version=excluded.version,sealed=excluded.sealed;
    return jsonb_build_object('ok',true,'version',rev+1);
  end if;
  return jsonb_build_object('plus',true,'id',uid,'version',rev,'sealed',ciphertext);
end
$rpc$;

reset role;
revoke create on schema statement_preview from sc_preview_app;
revoke sc_preview_app from postgres granted by postgres;

do $guard$
begin
  if has_schema_privilege('sc_preview_app','statement_preview','CREATE')
     or (pg_has_role('postgres','sc_preview_app','SET') and
         not (select rolsuper from pg_roles where rolname='postgres'))
     or has_schema_privilege('anon','statement_preview','USAGE') then
    raise exception 'Unexpected preview privileges';
  end if;
end
$guard$;
