<script setup lang="ts">
import { computed, reactive } from "vue";
import type { LessonContentDto } from "@contract";
import Button from "./Button.vue";
import FormField from "./FormField.vue";
import Modal from "./Modal.vue";
import TextInput from "./TextInput.vue";
import { t } from "../i18n";

/** Formulario de una regla: para escribirla, revisar un borrador del modelo o editarla. */
const props = defineProps<{ initial?: Partial<LessonContentDto>; note?: string | null; warning?: string | null; saving?: boolean; error?: string | null }>();
const emit = defineEmits<{ close: []; save: [content: LessonContentDto] }>();

const join = (items?: string[]) => (items ?? []).join(", ");
const split = (value: string) => value.split(",").map((s) => s.trim()).filter(Boolean);
const form = reactive({
  title: props.initial?.title ?? "",
  guidance: props.initial?.guidance ?? "",
  situation: props.initial?.situation ?? "",
  failure: props.initial?.failure ?? "",
  tools: join(props.initial?.match?.tools),
  errorCategories: join(props.initial?.match?.errorCategories),
  intents: join(props.initial?.match?.intents),
});
const match = computed(() => {
  const out: LessonContentDto["match"] = {};
  for (const key of ["tools", "errorCategories", "intents"] as const) {
    const items = split(form[key]);
    if (items.length > 0) out[key] = items;
  }
  return out;
});
const hasTrigger = computed(() => Object.keys(match.value).length > 0);
const valid = computed(() => !!form.title.trim() && !!form.guidance.trim() && hasTrigger.value);

function save(): void {
  if (valid.value) emit("save", { title: form.title, guidance: form.guidance, situation: form.situation, failure: form.failure, match: match.value });
}
</script>

<template>
  <Modal :title="t('learning.formTitle')" medium @close="emit('close')">
    <div class="lesson-form" data-testid="lesson-form">
      <p v-if="note" class="note">{{ note }}</p>
      <p v-if="warning" class="note">{{ warning }}</p>
      <FormField :label="t('learning.title')"><TextInput v-model="form.title" data-testid="lesson-title" /></FormField>
      <FormField :label="t('learning.guidance')" :hint="t('learning.guidanceHint')"><TextInput v-model="form.guidance" multiline :rows="3" data-testid="lesson-guidance" /></FormField>
      <FormField :label="t('learning.situation')"><TextInput v-model="form.situation" multiline :rows="2" /></FormField>
      <FormField :label="t('learning.failure')"><TextInput v-model="form.failure" multiline :rows="2" /></FormField>
      <FormField :label="t('learning.tools')"><TextInput v-model="form.tools" mono data-testid="lesson-tools" /></FormField>
      <FormField :label="t('learning.errorCategories')"><TextInput v-model="form.errorCategories" mono /></FormField>
      <FormField :label="t('learning.intents')" :error="hasTrigger ? null : t('learning.triggerRequired')"><TextInput v-model="form.intents" /></FormField>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <Button @click="emit('close')">{{ t('learning.cancel') }}</Button>
      <Button variant="primary" :disabled="!valid" :loading="saving" data-testid="lesson-save" @click="save">{{ t('learning.save') }}</Button>
    </template>
  </Modal>
</template>

<style scoped>
.lesson-form { display: flex; flex-direction: column; gap: 12px; }
.note { margin: 0; color: var(--mt-muted); }
.error { margin: 0; color: var(--mt-err); }
</style>
