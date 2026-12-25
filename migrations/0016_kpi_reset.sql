-- Remise à zéro des compteurs du tableau de bord : les audits restent en base,
-- seuls ceux créés après cette date sont comptés dans les indicateurs.
alter table admin_workspace_settings add column if not exists kpi_reset_at timestamptz;
