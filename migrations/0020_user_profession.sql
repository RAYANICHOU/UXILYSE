-- Profession déclarée à l'inscription (vide pour les comptes existants et les connexions Google ou Facebook).
alter table app_users add column if not exists profession text not null default '';
