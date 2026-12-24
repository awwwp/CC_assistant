import axios from "axios";

import { api } from "./client";
import type { UserSettings, UserSettingsInput } from "@/types/settings";

export class SettingsNotConfiguredError extends Error {
  constructor() {
    super("Settings have not been configured");
    this.name = "SettingsNotConfiguredError";
  }
}

export async function getSettings(): Promise<UserSettings> {
  try {
    const { data } = await api.get<UserSettings>("/settings");
    return data;
  } catch (error) {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 404 &&
      error.response.data?.detail === "Settings not configured"
    ) {
      throw new SettingsNotConfiguredError();
    }
    throw error;
  }
}

export async function saveSettings(payload: UserSettingsInput): Promise<UserSettings> {
  const { data } = await api.put<UserSettings>("/settings", payload);
  return data;
}
