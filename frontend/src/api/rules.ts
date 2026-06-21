import { api } from "./client";

// Check in a recurring-task occurrence. `date` is the occurrence date
// (YYYY-MM-DD). Backend appends to the completion log and is idempotent-safe
// (409 if already checked in or withdrawn).
export async function checkinTask(
  ruleId: number,
  date: string,
  notes?: string,
): Promise<void> {
  await api.post(
    `/rules/${ruleId}/instances/${date}/checkin`,
    notes ? { notes } : {},
  );
}

// Undo a check-in. This is terminal on the backend — a withdrawn occurrence
// cannot be re-checked-in. Confirm with the user before calling.
export async function undoTask(ruleId: number, date: string): Promise<void> {
  await api.post(`/rules/${ruleId}/instances/${date}/undo`);
}
