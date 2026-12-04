create table if not exists audit_requests (
  id text primary key,
  url text,
  image_count integer not null default 0,
  status text not null check (status in ('pending', 'succeeded', 'failed')),
  duration_ms integer,
  score integer,
  product_name text,
  report jsonb,
  site jsonb,
  error_kind text,
  error_message text,
  created_at timestamptz not null default current_timestamp
);

create index if not exists audit_requests_created_idx
  on audit_requests (created_at desc);
