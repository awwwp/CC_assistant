import { api } from "./client";
import type { EventCreate, EventRead, EventUpdate } from "@/types/event";

export async function createEvent(payload: EventCreate): Promise<EventRead> {
  const { data } = await api.post<EventRead>("/events", payload);
  return data;
}

export async function updateEvent(
  id: number,
  payload: EventUpdate,
): Promise<EventRead> {
  const { data } = await api.patch<EventRead>(`/events/${id}`, payload);
  return data;
}

export async function deleteEvent(id: number): Promise<void> {
  await api.delete(`/events/${id}`);
}
