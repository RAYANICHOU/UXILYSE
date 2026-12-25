-- Codes à usage unique envoyés par e-mail pour se connecter sans mot de passe.
-- Une seule ligne par adresse : un nouveau code remplace l'ancien. Seul le hachage est conservé.
create table if not exists login_codes (
  email text primary key,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
