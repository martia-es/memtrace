<script setup lang="ts">
import { onMounted, ref } from "vue";
import { fetchCsrfToken, fetchDemoLoginEnabled, fetchOidcProviderName, postDemoLogin } from "@/adapters/outbound/browser-auth";
import { t } from "../i18n";

const DOCS_URL = "https://github.com/martia-es/memtrace/blob/main/docs-site/library/quickstart.md";

// Only the Docker Compose demo turns this on; everywhere else the button stays hidden.
const demoEnabled = ref(false);
const oidcName = ref<string | null>(null);
onMounted(async () => {
  [demoEnabled.value, oidcName.value] = await Promise.all([fetchDemoLoginEnabled(), fetchOidcProviderName()]);
});

// Auth.js sends rejected sign-ins back here with ?error=<code>.
const errorCode = new URLSearchParams(window.location.search).get("error");

async function enterDemo() {
  if (await postDemoLogin()) window.location.assign("/");
}

// Auth.js doesn't start the provider on a GET with ?provider=: its /api/auth/signin page
// only lists options. To skip straight to it, the csrfToken must be POSTed to
// /api/auth/signin/{provider} (the same thing its button does internally), so the user
// never sees an intermediate screen.
async function signIn(provider: "google" | "microsoft" | "oidc") {
  const csrfToken = await fetchCsrfToken();

  const form = document.createElement("form");
  form.method = "POST";
  form.action = `/api/auth/signin/${provider}`;
  form.style.display = "none";

  const fields = { csrfToken, callbackUrl: window.location.origin };
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}
</script>

<template>
  <div class="login">
    <header class="top">
      <div class="brand">
        <svg width="30" height="30" viewBox="0 0 22 22" aria-hidden="true">
          <rect x="1" y="3" width="12" height="4.5" rx="2.25" fill="var(--mt-brand)" />
          <rect x="6" y="9" width="15" height="4.5" rx="2.25" fill="var(--mt-highlight)" />
          <rect x="3" y="15" width="9" height="4.5" rx="2.25" fill="var(--mt-brand)" opacity="0.5" />
        </svg>
        <span>MemTrace</span>
      </div>
      <a class="docs-link" :href="DOCS_URL" target="_blank" rel="noopener" data-testid="docs-link">{{ t("loginPage.connect_your_agent") }} →</a>
    </header>

    <main class="hero">
      <h1 class="title">
        {{ t("loginPage.your_agents_learn") }}<br />
        {{ t("loginPage.from") }} <span class="mark">{{ t("loginPage.every_failure") }}<span class="underline" /></span>
      </h1>
      <p class="sub">{{ t("loginPage.every_step_cost_and_quality") }}</p>
      <p v-if="errorCode" class="hint login-error" role="alert" data-testid="login-error">
        {{ errorCode === "AccessDenied" ? t("loginPage.account_not_allowed") : errorCode === "OAuthAccountNotLinked" ? t("loginPage.email_uses_another_provider") : t("loginPage.sign_in_failed") }}
      </p>
      <div class="actions">
        <button class="signin-btn primary" type="button" @click="signIn('google')">
          <span class="provider-icon">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84c-.21 1.13-.85 2.09-1.81 2.73v2.27h2.92c1.7-1.57 2.69-3.88 2.69-6.64z"/>
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.17l-2.92-2.27c-.81.54-1.84.87-3.04.87-2.34 0-4.32-1.58-5.03-3.7H.9v2.34C2.38 15.98 5.44 18 9 18z"/>
              <path fill="#FBBC05" d="M3.97 10.73a5.4 5.4 0 0 1 0-3.46V4.93H.9a8.99 8.99 0 0 0 0 8.14l3.07-2.34z"/>
              <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0 5.44 0 2.38 2.02.9 4.93l3.07 2.34C4.68 5.16 6.66 3.58 9 3.58z"/>
            </svg>
          </span>
          {{ t("loginPage.sign_in_with_google") }}
        </button>
        <button class="signin-btn" type="button" @click="signIn('microsoft')">
          <span class="provider-icon">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <rect x="1" y="1" width="7.5" height="7.5" fill="#F35325"/>
              <rect x="9.5" y="1" width="7.5" height="7.5" fill="#81BC06"/>
              <rect x="1" y="9.5" width="7.5" height="7.5" fill="#05A6F0"/>
              <rect x="9.5" y="9.5" width="7.5" height="7.5" fill="#FFBA08"/>
            </svg>
          </span>
          {{ t("loginPage.sign_in_with_microsoft") }}
        </button>
        <button v-if="oidcName" class="signin-btn" type="button" data-testid="oidc-login" @click="signIn('oidc')">
          {{ t("loginPage.sign_in_with") + " " + oidcName }}
        </button>
        <template v-if="demoEnabled">
          <p class="hint demo-hint">{{ t("loginPage.demo_mode_no_account_needed") }}</p>
          <button class="signin-btn primary" type="button" data-testid="demo-login" @click="enterDemo">
            {{ t("loginPage.try_the_demo") }}
          </button>
        </template>
      </div>
    </main>

    <div class="story" aria-hidden="true">
      <div class="trace">
        <div class="trace-head">
          <span>{{ t("loginPage.example_flight_booking") }}</span>
          <span class="swap">
            <span class="hidden-still anim-err err">● {{ t("loginPage.one_error") }}</span>
            <span class="anim-ok ok">● {{ t("loginPage.all_good") }}</span>
          </span>
        </div>
        <div class="span-row">
          <span class="span-name">agent</span>
          <span class="track"><span class="bar anim-g1 agent" /></span>
          <span class="meta">1.2 s</span>
        </div>
        <div class="span-row">
          <span class="span-name child">llm · plan</span>
          <span class="track"><span class="bar anim-g2 llm" /></span>
          <span class="meta">380 ms</span>
        </div>
        <div class="span-row">
          <span class="span-name child">search_flights</span>
          <span class="track"><span class="bar anim-g3 search"><span class="fill anim-fix" /></span></span>
          <span class="meta swap">
            <span class="hidden-still anim-err err">✕ {{ t("loginPage.bad_date") }}</span>
            <span class="anim-ok ok">✓ 312 ms</span>
          </span>
        </div>
        <div class="span-row">
          <span class="span-name child">book_ticket</span>
          <span class="track"><span class="bar anim-g4 book" /></span>
          <span class="meta"><span class="anim-ok">✓</span></span>
        </div>
      </div>
      <div class="rule anim-pop">
        <div class="rule-label">{{ t("loginPage.proposed_rule") }}</div>
        <div class="rule-text">{{ t("loginPage.send_dates_as_iso") }}</div>
        <div class="approve swap anim-tap">
          <span class="hidden-still anim-before">{{ t("loginPage.approve") }}</span>
          <span class="anim-after">✓ {{ t("loginPage.approved") }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login {
  min-height: 100vh;
  overflow-x: hidden;
  padding: 0 24px 48px;
  background: var(--mt-card);
  color: var(--mt-ink);
}
.top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 24px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: var(--mt-fs-xl);
  font-weight: 800;
  letter-spacing: -0.02em;
}
.docs-link {
  font-size: var(--mt-fs-md);
  font-weight: 700;
  color: var(--mt-accent);
  text-decoration: none;
}
.hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.title {
  margin: 8px 0 0;
  font-size: clamp(36px, 6vw, 82px);
  line-height: 1.04;
  letter-spacing: -0.05em;
  font-weight: 800;
}
.mark {
  position: relative;
  display: inline-block;
}
.underline {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -4px;
  height: 8px;
  border-radius: 5px;
  background: var(--mt-highlight);
  transform-origin: left;
}
.sub {
  margin: 24px 0 0;
  font-size: var(--mt-fs-xl);
  color: var(--mt-muted);
}
.hint {
  color: var(--mt-muted);
  font-size: var(--mt-fs-md);
  font-weight: 500;
}
.login-error {
  margin: 16px 0 0;
  color: var(--mt-warn-ink);
}
.demo-hint {
  width: 100%;
  margin: 8px 0 0;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 28px;
}
.signin-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 52px;
  padding: 0 24px;
  border: 1px solid var(--mt-line);
  border-radius: 999px;
  background: var(--mt-card);
  color: var(--mt-ink);
  font: inherit;
  font-size: var(--mt-fs-read);
  font-weight: 700;
  cursor: pointer;
}
.signin-btn:hover {
  border-color: var(--mt-accent);
}
.signin-btn.primary {
  background: var(--mt-ink);
  border-color: var(--mt-ink);
  color: var(--mt-card);
}
.signin-btn.primary:hover {
  background: var(--mt-accent);
  border-color: var(--mt-accent);
  color: var(--mt-accent-ink);
}
.provider-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #ffffff;
}

/* Example story: a step fails, a rule is approved, the trace turns green. Without motion it shows the final state. */
.story {
  position: relative;
  max-width: 1240px;
  margin: 56px auto 0;
  padding: 0 276px 40px 0;
}
.trace,
.rule {
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-lg);
  background: var(--mt-card);
  box-shadow: var(--mt-shadow-float);
}
.trace {
  padding: 18px 28px 30px;
}
.trace-head,
.span-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.trace-head {
  padding-bottom: 12px;
  font-size: var(--mt-fs-md);
  font-weight: 700;
  color: var(--mt-muted);
}
.span-row {
  height: 46px;
  border-top: 1px solid var(--mt-line-2);
  font-family: var(--mt-mono);
  font-size: var(--mt-fs-md);
}
.span-name {
  flex: 0 0 180px;
}
.span-name.child {
  box-sizing: border-box;
  padding-left: 20px;
}
.track {
  position: relative;
  flex: 1;
  height: 18px;
}
.bar {
  position: absolute;
  height: 18px;
  border-radius: 9px;
  transform-origin: left;
}
.fill {
  display: block;
  height: 100%;
  border-radius: 9px;
  background: var(--mt-brand);
}
.agent { left: 0; width: 96%; background: var(--mt-ink); }
.llm { left: 2%; width: 28%; background: var(--mt-line); }
.search { left: 31%; width: 42%; }
.book { left: 74%; width: 22%; background: var(--mt-brand); }
.meta {
  flex: 0 0 160px;
  text-align: right;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
  white-space: nowrap;
}
.meta.swap {
  justify-items: end;
}
/* Two states stacked in one cell, so nothing jumps when they swap. */
.swap {
  display: inline-grid;
}
.swap > span {
  grid-area: 1 / 1;
}
.err { color: var(--mt-err-ink); }
.ok { color: var(--mt-ok-ink); }
.hidden-still { opacity: 0; }
.rule {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 300px;
  padding: 20px;
}
.rule-label {
  font-size: var(--mt-fs-sm);
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--mt-accent);
}
.rule-text {
  margin: 8px 0 16px;
  font-size: var(--mt-fs-lg);
  font-weight: 700;
  line-height: 1.35;
}
.approve {
  width: 100%;
  padding: 12px 0;
  border-radius: 999px;
  background: var(--mt-accent);
  color: var(--mt-accent-ink);
  text-align: center;
  font-weight: 800;
}

/* vista compacta (<900px): ver docs/ui-conventions.md */
@media (max-width: 899px) {
  .login { padding: 0 12px 32px; }
  .top { padding: 16px 4px; }
  .actions { flex-direction: column; align-self: stretch; max-width: 340px; width: 100%; margin-left: auto; margin-right: auto; }
  .story { padding: 0; margin-top: 32px; }
  .trace { padding: 14px 14px 18px; }
  .span-name { flex-basis: 118px; font-size: var(--mt-fs-sm); }
  .meta { flex-basis: 56px; }
  .meta .err { display: none; }
    .rule { position: static; width: auto; margin-top: 12px; }
}

@media (prefers-reduced-motion: no-preference) {
  .anim-g1 { animation: g1 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes g1 {
    0%, 2% { transform: scaleX(0); }
    14%, 95% { transform: scaleX(1); }
    100% { transform: scaleX(0); }
  }
  .anim-g2 { animation: g2 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes g2 {
    0%, 6% { transform: scaleX(0); }
    16%, 95% { transform: scaleX(1); }
    100% { transform: scaleX(0); }
  }
  .anim-g3 { animation: g3 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes g3 {
    0%, 14% { transform: scaleX(0); }
    28%, 95% { transform: scaleX(1); }
    100% { transform: scaleX(0); }
  }
  .anim-g4 { animation: g4 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes g4 {
    0%, 62% { transform: scaleX(0); }
    74%, 95% { transform: scaleX(1); }
    100% { transform: scaleX(0); }
  }
  .anim-fix { animation: fix 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes fix {
    0%, 30% { background: var(--mt-highlight); transform: none; }
    31% { transform: translateX(-10px); }
    32.5% { transform: translateX(10px); }
    34% { transform: translateX(-6px); }
    35.5%, 56% { background: var(--mt-highlight); transform: none; }
    62%, 100% { background: var(--mt-brand); transform: none; }
  }
  .anim-err { animation: err 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes err {
    0%, 29% { opacity: 0; }
    32%, 54% { opacity: 1; }
    58%, 100% { opacity: 0; }
  }
  .anim-ok { animation: ok 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes ok {
    0%, 59% { opacity: 0; }
    63%, 95% { opacity: 1; }
    100% { opacity: 0; }
  }
  .anim-pop { animation: pop 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes pop {
    0%, 38% { opacity: 0; transform: translateY(40px) scale(0.85); }
    43% { opacity: 1; transform: translateY(-6px) scale(1.03); }
    46%, 95% { opacity: 1; transform: none; }
    100% { opacity: 0; transform: none; }
  }
  .anim-before { animation: before 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes before {
    0%, 52% { opacity: 1; }
    54%, 100% { opacity: 0; }
  }
  .anim-after { animation: after 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes after {
    0%, 52% { opacity: 0; }
    54%, 100% { opacity: 1; }
  }
  .anim-tap { animation: tap 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes tap {
    0%, 50%, 56%, 100% { transform: none; }
    53% { transform: scale(0.92); }
  }
  .underline { animation: draw 9s cubic-bezier(0.3, 0.7, 0.2, 1) infinite; }
  @keyframes draw {
    0%, 56% { transform: scaleX(0); }
    68%, 95% { transform: scaleX(1); }
    100% { transform: scaleX(0); }
  }
}
</style>
