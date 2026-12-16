export type AdminWorkspaceSettingsQuery = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

export async function getContactFormEnabled(query: AdminWorkspaceSettingsQuery): Promise<boolean> {
  const [settings] = await query<{ contact_form_enabled: boolean }>(
    `select contact_form_enabled
    from admin_workspace_settings
    where id = 'default'`,
  );
  return settings?.contact_form_enabled ?? false;
}

export async function setContactFormEnabled(
  query: AdminWorkspaceSettingsQuery,
  enabled: boolean,
): Promise<boolean> {
  const [settings] = await query<{ contact_form_enabled: boolean }>(
    `insert into admin_workspace_settings (id, contact_form_enabled)
    values ('default', $1)
    on conflict (id) do update
      set contact_form_enabled = excluded.contact_form_enabled,
          updated_at = current_timestamp
    returning contact_form_enabled`,
    [enabled],
  );
  if (!settings) throw new Error("Impossible d’enregistrer le réglage du formulaire.");
  return settings.contact_form_enabled;
}
