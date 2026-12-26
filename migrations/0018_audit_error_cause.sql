-- Cause technique d'un audit échoué (affichée dans l'administration, jamais côté visiteur).
alter table audit_requests add column if not exists error_cause text;
alter table audit_requests add column if not exists error_detail text;
