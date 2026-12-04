create table if not exists admin_credentials (
  id text primary key check (id = 'admin'),
  username text not null,
  password_hash text not null,
  password_salt text not null,
  updated_at timestamptz not null default current_timestamp
);
