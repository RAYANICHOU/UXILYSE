delete from audit_requests;

alter table contact_requests
  add column if not exists sales_status text not null default 'new',
  add column if not exists sales_note text not null default '';

alter table designer_contact_requests
  add column if not exists sales_status text not null default 'new',
  add column if not exists sales_note text not null default '';
