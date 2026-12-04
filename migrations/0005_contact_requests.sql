create table if not exists contact_requests (
  id text primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default current_timestamp
);

create index if not exists contact_requests_created_idx
  on contact_requests (created_at desc);
