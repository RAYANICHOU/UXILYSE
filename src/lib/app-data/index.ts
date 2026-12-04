/**
 * Façade publique de la couche app-data.
 * Les écrans doivent importer depuis ce point plutôt que connaître les détails
 * des connecteurs, de leurs erreurs ou de leur cycle de readiness.
 */
export {
  CONNECTOR_TOKEN_HEADER,
  ConnectorType,
  GoogleCalendarTools,
  GoogleDriveTools,
} from "./types.ts";
export type { CallToolOptions, CallToolResult, ConnectorTypeName, ToolArgs } from "./types.ts";
export { isConnectorPending, isLoginRequired, redirectToLoginIfRequired } from "./login.ts";
export { classifyCallToolError } from "./errors.ts";
export type { CallToolErrorKind, CallToolErrorState } from "./errors.ts";
export { useRefetchWhenConnectorReady } from "./use-connector-readiness.ts";
export type { ConnectorWaitStatus } from "./use-connector-readiness.ts";
