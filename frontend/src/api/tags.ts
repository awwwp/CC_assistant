import { api } from "./client";
import type { Tag, TagCreate, TagUpdate } from "@/types/tag";

export async function listTags(): Promise<Tag[]> {
  const { data } = await api.get<Tag[]>("/tags");
  return data;
}

export async function createTag(payload: TagCreate): Promise<Tag> {
  const { data } = await api.post<Tag>("/tags", payload);
  return data;
}

export async function updateTag(id: number, payload: TagUpdate): Promise<Tag> {
  const { data } = await api.patch<Tag>(`/tags/${id}`, payload);
  return data;
}

export async function deleteTag(id: number): Promise<void> {
  await api.delete(`/tags/${id}`);
}
