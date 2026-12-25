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

/** Date de la dernière remise à zéro des compteurs (null : jamais, tout est compté). */
export async function getKpiResetAt(query: AdminWorkspaceSettingsQuery): Promise<string | null> {
  const [row] = await query<{ kpi_reset_at: string | null }>(
    `select kpi_reset_at::text from admin_workspace_settings where id = 'default'`,
  );
  return row?.kpi_reset_at ?? null;
}

export async function setKpiResetAt(
  query: AdminWorkspaceSettingsQuery,
  reset: boolean,
): Promise<string | null> {
  const [row] = await query<{ kpi_reset_at: string | null }>(
    `insert into admin_workspace_settings (id, contact_form_enabled, kpi_reset_at)
     values ('default', false, case when $1::boolean then current_timestamp end)
     on conflict (id) do update
       set kpi_reset_at = case when $1::boolean then current_timestamp end,
           updated_at = current_timestamp
     returning kpi_reset_at::text`,
    [reset],
  );
  return row?.kpi_reset_at ?? null;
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
