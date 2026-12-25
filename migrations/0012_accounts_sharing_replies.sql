-- Comptes utilisateurs, historique des audits, liens de partage et réponses aux messages.

create table if not exists app_users (
  id text primary key,
  email text not null,
  name text not null,
  password_hash text not null,
  password_salt text not null,
  created_at timestamptz not null default current_timestamp
);

create unique index if not exists app_users_email_idx on app_users (lower(email));

create table if not exists app_sessions (
  token_hash text primary key,
  user_id text not null references app_users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default current_timestamp
);

create index if not exists app_sessions_user_idx on app_sessions (user_id);

-- Historique conservé avec le compte (indépendant de la purge à 30 jours des audits).
create table if not exists user_audits (
  id text primary key,
  user_id text not null references app_users (id) on delete cascade,
  url text,
  image_count integer not null default 0,
  product_name text,
  score integer,
  report jsonb not null,
  site jsonb,
  created_at timestamptz not null default current_timestamp
);

create index if not exists user_audits_user_idx on user_audits (user_id, created_at desc);

-- Copie figée d'un rapport accessible via /r/<token> ; elle survit à la purge des audits.
create table if not exists shared_reports (
  token text primary key,
  audit_id text not null,
  user_id text,
  url text,
  image_count integer not null default 0,
  report jsonb not null,
  site jsonb,
  created_at timestamptz not null default current_timestamp,
  revoked_at timestamptz
);

create unique index if not exists shared_reports_audit_idx on shared_reports (audit_id);

-- Réponses envoyées depuis l'espace admin.
create table if not exists message_replies (
  id text primary key,
  source text not null check (source in ('contact', 'designer')),
  message_id text not null,
  to_email text not null,
  subject text not null,
  body text not null,
  status text not null check (status in ('sent', 'failed', 'saved')),
  error text,
  created_at timestamptz not null default current_timestamp
);

create index if not exists message_replies_message_idx
  on message_replies (source, message_id, created_at);
