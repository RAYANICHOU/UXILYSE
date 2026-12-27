-- Avis des utilisateurs : note d'un rapport précis (kind = report) ou satisfaction globale (kind = global).
create table if not exists feedback (
  id text primary key,
  kind text not null check (kind in ('report', 'global')),
  rating integer check (rating between 1 and 5),
  comment text not null default '',
  audit_id text,
  user_id text,
  audit_count integer,
  dismissed boolean not null default false,
  created_at timestamptz not null default current_timestamp
);

create unique index if not exists feedback_report_audit_idx on feedback (audit_id) where kind = 'report';
create index if not exists feedback_user_idx on feedback (user_id, created_at desc);
create index if not exists feedback_created_idx on feedback (created_at desc);
