-- Mesure anonyme de l'entonnoir de conversion et contacts qui reçoivent leur rapport par e-mail.

create table if not exists funnel_events (
  id bigserial primary key,
  session_id text not null,
  name text not null,
  props jsonb,
  created_at timestamptz not null default current_timestamp
);

create index if not exists funnel_events_name_created_idx on funnel_events (name, created_at desc);
create index if not exists funnel_events_created_idx on funnel_events (created_at desc);

create table if not exists report_leads (
  id text primary key,
  email text not null,
  audit_id text not null,
  url text,
  score integer,
  follow_up boolean not null default false,
  status text not null check (status in ('sent', 'saved', 'failed')),
  created_at timestamptz not null default current_timestamp
);

create index if not exists report_leads_created_idx on report_leads (created_at desc);
