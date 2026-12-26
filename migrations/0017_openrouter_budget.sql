-- Budget mensuel OpenRouter (en dollars) affiché dans les statistiques de l'administration.
alter table admin_workspace_settings add column if not exists monthly_budget_usd numeric(10, 2);
