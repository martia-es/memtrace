<script setup lang="ts">
import { computed, ref } from "vue";
import type { CurrentUser } from "@/application/identity-api";
import { ApiError } from "@/application/trace-api";
import { useIdentityApi } from "../composables/useIdentityApi";
import { toSquarePhoto } from "../composables/toSquarePhoto";
import { t } from "../i18n";
import Button from "./Button.vue";
import ErrorBanner from "./ErrorBanner.vue";
import Modal from "./Modal.vue";
import PersonAvatar from "./assistants/PersonAvatar.vue";

/** «Mi foto»: subir, cambiar o quitar. Con `reminder` es el aviso de que todavía no hay ninguna. */
const props = defineProps<{ user: CurrentUser; reminder?: boolean }>();
const emit = defineEmits<{ changed: []; close: [] }>();

const identityApi = useIdentityApi();
const input = ref<HTMLInputElement | null>(null);
const busy = ref(false);
const failure = ref<Error | null>(null);
const uploaded = computed(() => !!props.user.image?.startsWith("/api/v1/users/"));

async function save(action: () => Promise<unknown>) {
  busy.value = true;
  failure.value = null;
  try {
    await action();
    emit("changed");
    emit("close");
  } catch (error) {
    failure.value = error instanceof ApiError ? error : new Error(t("profilePhoto.invalid"));
  } finally {
    busy.value = false;
  }
}

function picked() {
  const file = input.value?.files?.[0];
  if (file) void save(async () => identityApi.uploadAvatar(await toSquarePhoto(file)));
  if (input.value) input.value.value = "";
}
</script>

<template>
  <Modal :title="reminder ? t('profilePhoto.reminderTitle') : t('profilePhoto.title')" @close="emit('close')">
    <div class="photo" data-testid="profile-photo">
      <PersonAvatar :name="user.name" :email="user.email" :image="user.image" :size="96" />
      <p>{{ reminder ? t("profilePhoto.reminderText") : t("profilePhoto.hint") }}</p>
    </div>
    <p v-if="uploaded" class="photo-note">{{ t("profilePhoto.removeHint") }}</p>
    <ErrorBanner v-if="failure" :error="failure" @retry="input?.click()" />
    <input ref="input" type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="photo-input" @change="picked" />
    <template #footer>
      <Button v-if="reminder" variant="link" data-testid="photo-later" @click="emit('close')">{{ t("profilePhoto.later") }}</Button>
      <Button v-else-if="uploaded" variant="link" :disabled="busy" data-testid="photo-remove" @click="save(() => identityApi.removeAvatar())">{{ t("profilePhoto.remove") }}</Button>
      <Button variant="primary" :loading="busy" data-testid="photo-choose" @click="input?.click()">{{ user.image ? t("profilePhoto.change") : t("profilePhoto.choose") }}</Button>
    </template>
  </Modal>
</template>

<style scoped>
.photo { display: flex; align-items: center; gap: 20px; }
.photo p { margin: 0; color: var(--mt-muted); line-height: 1.5; }
.photo-note { margin: 12px 0 0; color: var(--mt-muted); font-size: var(--mt-fs-sm); }
</style>
