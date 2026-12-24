export interface UserSettings {
  id: 1;
  time_zone: string;
  week_starts_on: 1 | 7;
  block_minutes: number;
  weekly_capacity_minutes: number | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface UserSettingsInput {
  time_zone: string;
  week_starts_on: 1 | 7;
  block_minutes: number;
  weekly_capacity_minutes: number | null;
  version: number | null;
}
