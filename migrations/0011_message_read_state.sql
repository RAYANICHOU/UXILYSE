alter table contact_requests
  add column if not exists read_at timestamptz;

alter table designer_contact_requests
  add column if not exists read_at timestamptz;
