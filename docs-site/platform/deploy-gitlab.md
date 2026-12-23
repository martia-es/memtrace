# Deploy with GitLab

MemTrace can start the deployment of an assistant whose code is on **gitlab.com** with one button. It never builds or deploys anything itself: it starts a pipeline of your project and records how it ends. How the button and the evaluation gate work is in [Assistants catalog](./assistants#an-assistant-s-card). Self-managed GitLab is not supported.

## 1. The server key (once)

MemTrace stores the access token encrypted, so the API needs a key of 32 bytes in base64 in `MEMTRACE_SECRETS_KEY`. In the cluster of `make up`:

```bash
kubectl -n memtrace create secret generic api-secrets-key \
  --from-literal=MEMTRACE_SECRETS_KEY="$(openssl rand -base64 32)"
kubectl -n memtrace rollout restart deployment/api
```

With Helm, set `secrets.secretsKey`. Keep the key: if you change it you have to save every token again.

GitLab also has to reach the API to report how a pipeline ended. On your laptop use a tunnel, as explained in [the GitHub setup](./deploy-setup#_1-a-public-address-for-the-webhook).

## 2. The pipeline

Add this to `.gitlab-ci.yml` on the branches you deploy from. MemTrace sends three variables:

```yaml
deploy:
  rules:
    - if: $CI_PIPELINE_SOURCE == "api"
  script:
    - git checkout "$SHA"          # the commit that passed the evaluation
    # build with GIT_SHA=$SHA and deploy to $ENVIRONMENT
```

Two settings of gitlab.com can stop the pipeline before it starts:

- **Pipeline variables** are not allowed by default in new projects: in *Settings → CI/CD → Variables*, set *Minimum role to use pipeline variables* to the role of the token (Maintainer).
- New accounts must **verify their identity** before any pipeline runs.

## 3. The token and the webhook

1. Create an access token with the `api` scope. Prefer a **project** access token (Premium); a personal one works but reaches all your projects. Give it an expiry date.
2. In MemTrace, edit the assistant: provider **GitLab** and the project URL. Save, open the window again, paste the token and **Save token** (needs the governance permission). Copy the webhook secret: it is shown once.
3. In each environment of the assistant, set the branch or tag to deploy.
4. In GitLab, *Settings → Webhooks*: the URL `https://<your MemTrace API>/api/v1/webhooks/gitlab/<experimentId>` (shown in the same window), that secret as *Secret token*, and the **Pipeline events** trigger.

## Block merge requests that fail their evaluation

Turn on **Check the evaluation of every commit**: MemTrace publishes the commit status `memtrace/eval-gate` on the commit it evaluated, and GitLab shows it in the merge request. Report the last commit of the branch in the evaluation job (`MEMTRACE_GIT_SHA: $CI_COMMIT_SHA`).

## If something fails

| What you see | Why |
|---|---|
| "GitLab rejected the access token" | It expired or was revoked: save a new one |
| `Insufficient permissions to set pipeline variables` | Allow pipeline variables (step 2) |
| `Identity verification is required in order to run CI jobs` | Verify your account in gitlab.com |
| "The repository changed after the GitLab token was saved" | Save the token again |
| A deployment stays on *Deploying* | The webhook did not arrive: check the URL, the secret and the *Recent events* of the webhook |
| GitLab gets `401` | The secret token is not the one MemTrace showed when the token was saved |
