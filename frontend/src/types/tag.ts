export interface Tag {
  id: number;
  name: string;
  color: string;
  icon: string | null;
  description: string | null;
  created_at: string;
}

export interface TagCreate {
  name: string;
  color: string;
  icon?: string | null;
  description?: string | null;
}

export interface TagUpdate {
  name?: string;
  color?: string;
  icon?: string | null;
  description?: string | null;
}
