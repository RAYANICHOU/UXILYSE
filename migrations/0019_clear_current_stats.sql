-- Remise à neuf des statistiques, à la demande de l'administrateur : on efface les
-- événements de l'entonnoir déjà mesurés et on repart d'une base de compteurs vierge
-- (les audits, comptes, messages et contacts de rapport sont conservés).
delete from funnel_events;
alter table admin_workspace_settings add column if not exists kpi_reset_at timestamptz;
insert into admin_workspace_settings (id, contact_form_enabled, kpi_reset_at)
values ('default', true, current_timestamp)
on conflict (id) do update set kpi_reset_at = current_timestamp;
