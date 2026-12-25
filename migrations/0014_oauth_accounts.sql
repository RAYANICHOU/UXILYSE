-- Connexion via Google ou Facebook : le compte garde l'identifiant fourni par le fournisseur.
alter table app_users add column if not exists provider text;
alter table app_users add column if not exists provider_id text;

create unique index if not exists app_users_provider_idx
  on app_users (provider, provider_id)
  where provider is not null;
