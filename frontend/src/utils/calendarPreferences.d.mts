import type { UserSettingsInput } from "../types/settings";

type Draft = Pick<UserSettingsInput, "time_zone" | "week_starts_on" | "block_minutes" | "weekly_capacity_minutes">;
type DraftInput = Omit<Draft, "block_minutes" | "weekly_capacity_minutes"> & {
  block_minutes: number | "";
  weekly_capacity_minutes: number | "" | null;
};
type SettingsField = keyof Draft;

export function calendarNow(now: Date, timeZone?: string): string | Date;
export function inclusiveCalendarEnd(exclusiveEnd: string): string;
export function validateSettingsDraft(draft: DraftInput, capacityInputInvalid?: boolean): SettingsField | null;
export function describeSettings(value: DraftInput): Array<[string, string]>;
