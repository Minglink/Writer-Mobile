import type {
  AccountStatus,
  CustomModelConfig,
  PersistedAppState,
} from "./types";

type Accounts = Pick<PersistedAppState, "models" | "defaultModelId">;
export type AccountFilter = "all" | AccountStatus;

export function isActiveAccount(account: CustomModelConfig) {
  return (account.status ?? "active") === "active";
}

export function resolveAccount(state: Accounts, id = state.defaultModelId) {
  return state.models.find((m) => m.id === id && isActiveAccount(m));
}

export function changeAccountStatus<T extends Accounts>(
  state: T,
  id: string,
  status: AccountStatus
): T {
  const account = state.models.find((m) => m.id === id);
  if (!account || (account.status === "trashed" && status === "active"))
    return state;
  return {
    ...state,
    models: state.models.map((m) => (m.id === id ? { ...m, status } : m)),
    defaultModelId:
      id === state.defaultModelId && status !== "active"
        ? null
        : state.defaultModelId,
  };
}

export function filterAccounts(
  accounts: CustomModelConfig[],
  filter: AccountFilter,
  query: string,
  group: string
) {
  const needle = query.trim().toLowerCase();
  return accounts.filter((m) => {
    const status = m.status ?? "active";
    if (filter === "all" ? status === "trashed" : status !== filter)
      return false;
    if (group && m.group !== group) return false;
    return (
      !needle ||
      [m.label, m.provider, m.modelId, m.group, m.note].some((value) =>
        value?.toLowerCase().includes(needle)
      )
    );
  });
}
