alter table admin_credentials
  add column if not exists session_version integer not null default 1
  check (session_version > 0);

create table if not exists admin_workspace_settings (
  id text primary key check (id = 'default'),
  contact_form_enabled boolean not null default true,
  updated_at timestamptz not null default current_timestamp
);

insert into admin_workspace_settings (id, contact_form_enabled)
values ('default', true)
on conflict (id) do nothing;
