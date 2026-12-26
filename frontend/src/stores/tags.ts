import { defineStore } from "pinia";
import { ref } from "vue";

import * as tagsApi from "@/api/tags";
import type { Tag, TagCreate, TagUpdate } from "@/types/tag";

// Tags are referenced by both the event form and the tag manager, so they
// live in a shared store with a simple cache. Call ensureLoaded() from any
// consumer; mutations keep the local list in sync without a refetch.
export const useTagsStore = defineStore("tags", () => {
  const tags = ref<Tag[]>([]);
  const loaded = ref(false);
  const loading = ref(false);
  const error = ref("");

  async function load(): Promise<void> {
    if (loading.value) return;
    loading.value = true;
    error.value = "";
    try {
      tags.value = await tagsApi.listTags();
      loaded.value = true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      loading.value = false;
    }
  }

  async function ensureLoaded(): Promise<void> {
    if (!loaded.value && !loading.value) await load();
  }

  async function create(payload: TagCreate): Promise<Tag> {
    const tag = await tagsApi.createTag(payload);
    tags.value.push(tag);
    return tag;
  }

  async function update(id: number, payload: TagUpdate): Promise<Tag> {
    const updated = await tagsApi.updateTag(id, payload);
    const i = tags.value.findIndex((t) => t.id === id);
    if (i !== -1) tags.value[i] = updated;
    return updated;
  }

  async function remove(id: number): Promise<void> {
    await tagsApi.deleteTag(id);
    tags.value = tags.value.filter((t) => t.id !== id);
  }

  return { tags, loaded, loading, error, load, ensureLoaded, create, update, remove };
});
