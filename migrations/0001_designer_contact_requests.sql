create table if not exists designer_contact_requests (
  id text primary key,
  user_id text not null,
  session_id text,
  designer_id text not null,
  message text not null,
  created_at timestamptz not null default current_timestamp
);

create index if not exists designer_contact_requests_user_created_idx
  on designer_contact_requests (user_id, created_at desc);
