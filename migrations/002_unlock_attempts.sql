create table if not exists unlock_attempts (
  id text primary key,
  client_key text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists unlock_attempts_client_time
  on unlock_attempts (client_key, attempted_at);
