-- Separate login provisioned by an operator. No passwords in migrations.
create schema statement_preview;
revoke all on schema statement_preview from public;
grant usage on schema statement_preview to sc_preview_app;

create table statement_preview.challenges (
  address text primary key, proof text not null, nonce text not null,
  attempts smallint not null default 0, expires timestamptz not null
);
create table statement_preview.throttle (
  bucket text primary key, hits integer not null, expires timestamptz not null
);
create table statement_preview.sessions (
  ticket text primary key, address text not null, expires timestamptz not null
);
create table statement_preview.members (
  address text primary key, id uuid unique not null default gen_random_uuid(),
  plus boolean not null default false
);
create table statement_preview.limits (
  owner_id uuid primary key references statement_preview.members(id) on delete cascade,
  period date not null, used text[] not null default '{}', check(cardinality(used)<=3)
);
create table statement_preview.vault (
  owner_id uuid primary key references statement_preview.members(id) on delete cascade,
  version integer not null, sealed text not null check(octet_length(sealed) <= 1048576)
);
create index on statement_preview.sessions(expires);
create index on statement_preview.challenges(expires);
create index on statement_preview.throttle(expires);

-- The runtime is a non-owner, scoped per transaction, including with transaction pooling.
do $schema$
declare t text; field text; setting text;
begin
  for t, field, setting in values
    ('members','address','sc.address'),('sessions','ticket','sc.ticket'),
    ('challenges','address','sc.address'),('throttle','bucket','sc.bucket'),
    ('limits','owner_id','sc.owner'),('vault','owner_id','sc.owner')
  loop
    execute format('alter table statement_preview.%I enable row level security',t);
    execute format('create policy own on statement_preview.%I for all to sc_preview_app
      using (%I::text = current_setting(%L,true)) with check (%I::text = current_setting(%L,true))',t,field,setting,field,setting);
    if t in ('sessions','challenges','throttle') then
      execute format('create policy expired_read on statement_preview.%I for select to sc_preview_app using (expires <= now())',t);
      execute format('create policy expired_delete on statement_preview.%I for delete to sc_preview_app using (expires <= now())',t);
    end if;
  end loop;
end
$schema$;
grant select,insert,update,delete on statement_preview.throttle, statement_preview.challenges to sc_preview_app;
grant select,insert,delete on statement_preview.sessions to sc_preview_app;
grant select, insert(address), update(plus) on statement_preview.members to sc_preview_app;
grant select,insert,update on statement_preview.limits, statement_preview.vault to sc_preview_app;
