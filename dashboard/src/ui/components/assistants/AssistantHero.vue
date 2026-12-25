<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { AssistantCardDto } from "@contract";
import { ROLE_LABEL, headline, personLabel, productionDeployment } from "@/domain/assistants";
import { canTalkTo } from "@/domain/chat-dock";
import { RISK_LABEL, RISK_TONE, levelOf } from "@/domain/risk";
import { useChatDock } from "../../composables/useChatDock";
import { settingsLocation } from "../../composables/useSettingsModal";
import { t } from "../../i18n";
import Button from "../Button.vue";
import Menu from "../Menu.vue";
import MenuItem from "../MenuItem.vue";
import Pill from "../Pill.vue";
import SideDrawer from "../SideDrawer.vue";
import StatusChip from "../StatusChip.vue";
import CiSetup from "./CiSetup.vue";
import PersonAvatar from "./PersonAvatar.vue";

/** Cabecera de la ficha: quién es el asistente, cómo hablar con él y, en el slot, sus entornos. Lo secundario va en el menú. */
const props = defineProps<{ card: AssistantCardDto; canManage: boolean; canManagePeople: boolean; organizationId: string | null | undefined }>();
const emit = defineEmits<{ edit: [] }>();

const route = useRoute();
const router = useRouter();
const chatDock = useChatDock();
const ciOpen = ref(false);

// producción si se puede hablar con ella; si no, el primer entorno que lo permita
const talkable = computed(() => {
  const free = props.card.deployments.filter((d) => canTalkTo(props.card, d));
  const pro = productionDeployment(props.card);
  return free.find((d) => d.id === pro?.id) ?? free[0] ?? null;
});
function talk() {
  const d = talkable.value;
  if (d) chatDock.open({ experimentId: props.card.experimentId, deploymentId: d.id, agentName: props.card.name, environmentLabel: d.environment.label });
}
const status = computed(() => headline(props.card));
const people = computed(() => props.card.members.preview.map((m) => `${personLabel(m)} (${ROLE_LABEL[m.role] ?? m.role})`).join(", "));
const openTraces = () => void router.push({ name: "overview", params: { experimentId: props.card.experimentId } });
const managePeople = () => void router.push(settingsLocation(route.query, { scope: "exp", id: props.card.experimentId, section: "members" }));
</script>

<template>
  <section class="hero">
    <div class="who">
      <span class="face" aria-hidden="true"><q-icon name="smart_toy" size="34px" /></span>
      <div class="id">
        <h1>{{ card.name }}</h1>
        <p v-if="card.description" class="desc">{{ card.description }}</p>
        <ul class="facts">
          <li><StatusChip :tone="status.tone" :label="status.label" /></li>
          <li data-testid="owner">
            <template v-if="card.owner"><PersonAvatar :name="card.owner.name" :email="card.owner.email" :image="card.owner.image" :size="28" /><span class="sr">{{ t("assistantDetailPage.owner") }}: </span>{{ personLabel(card.owner) }}</template>
            <template v-else>{{ t("assistantDetailPage.owner") }}: {{ t("assistantDetailPage.nobody_yet") }}</template>
          </li>
          <li data-testid="risk">
            <span>{{ t("assistantDetailPage.risk") }}</span>
            <router-link v-if="organizationId" :to="settingsLocation(route.query, { scope: 'org', id: organizationId, section: 'risk' })" :title="t('assistantDetailPage.manage_in_settings')" data-testid="manage-risk"><Pill :tone="RISK_TONE[levelOf(card.risk)]">{{ RISK_LABEL[levelOf(card.risk)] }}</Pill></router-link>
            <Pill v-else :tone="RISK_TONE[levelOf(card.risk)]">{{ RISK_LABEL[levelOf(card.risk)] }}</Pill>
          </li>
          <li v-if="card.members.total > 0" class="people" role="img" :aria-label="t('assistantHero.people', { names: people })" :title="people" data-testid="people">
            <PersonAvatar v-for="m in card.members.preview" :key="m.userId" :name="m.name" :email="m.email" :image="m.image" :size="28" />
            <span v-if="card.members.total > card.members.preview.length">{{ t("assistantDetailPage.more", { count: card.members.total - card.members.preview.length }) }}</span>
          </li>
        </ul>
      </div>
      <div class="actions">
        <Button v-if="talkable" class="chat" data-testid="chat-main" @click="talk"><q-icon name="chat_bubble_outline" size="16px" />{{ t("assistantHero.chat") }}</Button>
        <Button variant="icon" class="more" :aria-label="t('assistantHero.more')" aria-haspopup="menu" data-testid="assistant-menu">
          <q-icon name="more_horiz" size="20px" />
          <Menu auto-close anchor="bottom right" self="top right" :offset="[0, 6]">
            <MenuItem v-if="canManage" data-testid="edit-assistant" @click="emit('edit')">{{ t("assistantDetailPage.edit_details") }}</MenuItem>
            <MenuItem data-testid="open-traces" :title="`${t('assistantDetailPage.traces_service')}: ${card.serviceName}`" @click="openTraces">{{ t("assistantDetailPage.open_traces") }} {{ card.serviceName }}</MenuItem>
            <MenuItem v-if="card.repo" :href="card.repo.url" data-testid="repo">{{ t("assistantDetailPage.repository") }}: {{ card.repo.url.replace(/^https:\/\//, "") }}</MenuItem>
            <MenuItem v-if="canManagePeople" data-testid="manage-people" @click="managePeople">{{ t("assistantDetailPage.manage_people") }}</MenuItem>
            <MenuItem data-testid="open-ci" @click="ciOpen = true">{{ t("ciSetup.show_the_code_version_on_every") }}</MenuItem>
          </Menu>
        </Button>
      </div>
    </div>
    <slot />
    <SideDrawer v-if="ciOpen" :title="t('ciSetup.show_the_code_version_on_every')" @close="ciOpen = false"><CiSetup :repo="card.repo" open /></SideDrawer>
  </section>
</template>

<style scoped>
.hero { box-sizing: border-box; min-width: 0; display: flex; flex-direction: column; gap: 22px; padding: 24px; border-radius: var(--mt-radius); background: var(--mt-hero-bg); color: var(--mt-hero-ink); font-size: var(--mt-fs-md); }
.who { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 16px; }
.face { width: 60px; height: 60px; flex: none; display: grid; place-items: center; border-radius: var(--mt-radius); background: var(--mt-highlight); color: var(--mt-hero-bg); }
.id { flex: 1 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
h1 { margin: 0; font-size: var(--mt-fs-kpi); font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.desc { margin: 0; max-width: 72ch; line-height: 1.5; color: var(--mt-hero-muted); }
.facts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; margin: 0; padding: 0; list-style: none; color: var(--mt-hero-muted); }
.facts li { display: inline-flex; align-items: center; gap: 7px; }
.facts a { display: inline-flex; }
.people :deep(.person + .person) { margin-left: -11px; }
.facts :deep(.person) { border-color: var(--mt-hero-bg); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.actions { display: flex; align-items: center; gap: 8px; }
.actions .chat, .actions .chat:hover { background: var(--mt-hero-ink); border-color: var(--mt-hero-ink); color: #00403d; }
.actions .more, .actions .more:hover { background: var(--mt-hero-soft); color: var(--mt-hero-ink); }
</style>
