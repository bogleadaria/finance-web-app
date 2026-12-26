<script setup lang="ts">
import type { CategoryView } from "~~/services/categoryService";

const { categories, error, create, update, remove } = useCategories();
const ICONS = [
  "🛒",
  "🐶",
  "🎮",
  "✈️",
  "🎁",
  "☕",
  "🏋️",
  "💊",
  "📱",
  "🎓",
  "🔧",
  "👕",
];
const COLORS = [
  "#ef4444",
  "#f59e0b",
  "#22c55e",
  "#14b8a6",
  "#0ea5e9",
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
];

const form = reactive({ name: "", color: COLORS[0]!, icon: ICONS[0]! });
const editingId = ref<string | null>(null);
const formError = ref("");
const toDelete = ref<CategoryView | null>(null);

function reset() {
  editingId.value = null;
  Object.assign(form, { name: "", color: COLORS[0], icon: ICONS[0] });
}
function startEdit(c: CategoryView) {
  editingId.value = c.id;
  Object.assign(form, { name: c.name, color: c.color, icon: c.icon });
}

async function submit() {
  formError.value = "";
  try {
    if (editingId.value) await update(editingId.value, { ...form });
    else await create({ ...form });
    reset();
  } catch (e) {
    formError.value = (e as Error).message;
  }
}
async function confirmDelete() {
  const c = toDelete.value;
  toDelete.value = null;
  if (!c) return;
  formError.value = "";
  try {
    await remove(c.id);
  } catch (e) {
    formError.value = (e as Error).message;
  }
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-2xl space-y-6 p-6">
      <h1 class="text-2xl font-semibold">Categories</h1>

      <form
        class="space-y-3 rounded-lg border border-white/10 bg-white/5 p-4"
        @submit.prevent="submit"
      >
        <h2 class="font-medium">
          {{ editingId ? "Edit category" : "New category" }}
        </h2>
        <input
          v-model="form.name"
          required
          maxlength="30"
          placeholder="Name"
          class="w-full rounded bg-white/10 px-3 py-2"
        />
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
          <button
            v-for="c in COLORS"
            :key="c"
            type="button"
            :aria-label="c"
            :aria-checked="form.color === c"
            role="radio"
            class="h-7 w-7 rounded-full border-2"
            :class="form.color === c ? 'border-white' : 'border-transparent'"
            :style="{ background: c }"
            @click="form.color = c"
          />
        </div>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
          <button
            v-for="i in ICONS"
            :key="i"
            type="button"
            role="radio"
            :aria-checked="form.icon === i"
            class="h-9 w-9 rounded border text-lg"
            :class="
              form.icon === i ? 'border-white bg-white/10' : 'border-white/10'
            "
            @click="form.icon = i"
          >
            {{ i }}
          </button>
        </div>
        <p v-if="formError || error" class="text-sm text-red-400" role="alert">
          {{ formError || error }}
        </p>
        <div class="flex gap-2">
          <button class="rounded bg-blue-600 px-4 py-2 font-medium">
            {{ editingId ? "Save" : "Add category" }}
          </button>
          <button
            v-if="editingId"
            type="button"
            class="rounded border border-white/20 px-4 py-2"
            @click="reset"
          >
            Cancel
          </button>
        </div>
      </form>

      <ul class="space-y-2">
        <li
          v-for="c in categories"
          :key="c.id"
          class="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3"
        >
          <p class="flex items-center gap-3">
            <span
              class="h-3 w-3 rounded-full"
              :style="{ background: c.color }"
            />
            <span v-if="!c.isDefault">{{ c.icon }}</span>
            {{ c.name }}
            <span v-if="c.isDefault" class="text-xs text-white/40"
              >default</span
            >
          </p>
          <div v-if="!c.isDefault" class="flex gap-2 text-sm">
            <button
              class="rounded border border-white/20 px-3 py-1"
              @click="startEdit(c)"
            >
              Edit
            </button>
            <button
              class="rounded border border-red-500/50 px-3 py-1 text-red-400"
              @click="toDelete = c"
            >
              Delete
            </button>
          </div>
        </li>
      </ul>
    </main>
    <div
      v-if="toDelete"
      class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        class="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-neutral-900 p-6"
      >
        <p>
          Delete the category <strong>{{ toDelete.name }}</strong
          >?
        </p>
        <div class="flex justify-end gap-2">
          <button
            class="rounded border border-white/20 px-4 py-2"
            @click="toDelete = null"
          >
            Keep it
          </button>
          <button
            class="rounded bg-red-600 px-4 py-2 font-medium"
            @click="confirmDelete"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
