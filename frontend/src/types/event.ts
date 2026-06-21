import type { Tag } from "./tag";

export interface EventRead {
  id: number;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string | null;
  is_all_day: boolean;
  tags: Tag[];
  created_at: string;
  updated_at: string;
}

export interface EventCreate {
  title: string;
  description?: string | null;
  start_at: string;
  end_at?: string | null;
  is_all_day: boolean;
  tag_ids: number[];
}

// PATCH: omit a field to leave it unchanged. tag_ids omitted = tags untouched;
// [] = clear; list = replace (matches backend semantics).
export interface EventUpdate {
  title?: string;
  description?: string | null;
  start_at?: string;
  end_at?: string | null;
  is_all_day?: boolean;
  tag_ids?: number[];
}
