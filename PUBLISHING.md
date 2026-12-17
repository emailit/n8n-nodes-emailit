# Publishing & Submitting `@emailit/n8n-nodes-emailit` (n8n Verified Community Nodes)

This guide covers publishing `@emailit/n8n-nodes-emailit` to npm with provenance and submitting it for **n8n Verified Community Node** status (available on n8n Cloud and searchable inside n8n's node panel).

## Listing Metadata

| Field | Value |
| --- | --- |
| Package name | `@emailit/n8n-nodes-emailit` |
| Display names | **Emailit** (action & AI agent tool node), **Emailit Trigger** (real-time webhook trigger) |
| Repository | `https://github.com/emailit/n8n-nodes-emailit` |
| Homepage | `https://emailit.com` |
| Documentation URL | `https://emailit.com/docs/api-reference/authentication/` |
| License | `MIT` |
| Categories | `Communication`, `Marketing & Content`, `Sales` |
| AI Agent Tool Support | `usableAsTool: true` enabled on `Emailit` |
| Contact | `support@emailit.com` |

### Short Description

> Official Emailit nodes for n8n — send transactional emails, manage contacts, audiences, campaigns, automations, segments, eCommerce, forms, templates, suppressions, domains, webhooks, custom events, and verify email addresses with real-time HMAC-verified triggers.

## n8n Verified Community Node Checklist

All automated n8n verification requirements are already satisfied and enforced in CI:

- [x] Package name follows n8n convention (`@emailit/n8n-nodes-emailit`)
- [x] Keyword `n8n-community-node-package` in `package.json`
- [x] Zero runtime `dependencies` (n8n Cloud requirement)
- [x] `peerDependencies` contains only `"n8n-workflow": "*"`
- [x] `MIT` license in `package.json` and `LICENSE` file
- [x] Light + dark themed SVG icons (`emailit.svg`, `emailit.dark.svg`) on credentials and both nodes
- [x] `usableAsTool: true` on the action node
- [x] `n8n-node lint` passes with 0 errors and 0 warnings
- [x] Complete `webhookMethods` lifecycle (`checkExists`, `create`, `delete`) with no silent error swallowing
- [x] Constant-time HMAC-SHA256 webhook signature verification (`X-Emailit-Signature` + `X-Emailit-Timestamp`)
- [x] Declarative `ICredentialTestRequest` (`GET /v2/domains?limit=1`)
- [x] Only standard n8n `httpRequestWithAuthentication` helpers (no deprecated `helpers.request`, no restricted globals)

## Step 1: Publish to npm with Provenance

n8n Verified Community Nodes require npm provenance (published from a public GitHub repository via GitHub Actions OIDC).

1. Sync `integrations/n8n` to the public repository `emailit/n8n-nodes-emailit`.
2. In npmjs.com -> `@emailit/n8n-nodes-emailit` -> Settings -> **Trusted Publisher** (or configure `NPM_TOKEN` secret on `emailit/n8n-nodes-emailit`), add GitHub repository `emailit/n8n-nodes-emailit` and workflow `publish.yml`.
3. Add `.github/workflows/publish.yml` to `emailit/n8n-nodes-emailit`:

```yaml
name: Publish to npm
on:
  release:
    types: [published]
permissions:
  contents: read
  id-token: write
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          registry-url: https://registry.npmjs.org
      - run: npm ci
      - run: npm run typecheck && npm run build && npm run lint && npm test
      - run: npm publish --provenance --access public
```

4. Tag a release (e.g., `v2.0.0`) on `emailit/n8n-nodes-emailit` to publish.

## Step 2: Local QA Before Submitting

```bash
cd integrations/n8n
npm ci
npm run typecheck && npm run build && npm run lint && npm test
npm run dev
```

Verify in the local n8n editor:
1. Create an **Emailit API** credential with a full-access API key -> click **Test** -> green success banner.
2. Add **Emailit** node -> **Email -> Send** -> send a test email with a binary attachment.
3. Add **Emailit** node -> **Contact -> Create or Update** -> run twice with the same email -> confirms transparent 409 upsert.
4. Add **Emailit** node -> **Email Verification -> Verify Email** -> verify an email in `full` mode.
5. Add **Emailit Trigger** node -> select `email.delivered` and `subscriber.created` -> activate workflow -> confirm webhook appears in Emailit Dashboard -> trigger test event -> confirm batched array unwraps cleanly -> deactivate workflow -> confirm webhook is deleted cleanly.
6. Attach **Emailit** node to an **AI Agent** node -> verify tool discovery works (`usableAsTool: true`).

## Step 3: Submit to n8n Creator Portal

1. Sign in to the [n8n Creator Portal](https://creators.n8n.io) with an Emailit staff account.
2. Submit `@emailit/n8n-nodes-emailit` for verification with:
   - npm package URL: `https://www.npmjs.com/package/@emailit/n8n-nodes-emailit`
   - GitHub repository: `https://github.com/emailit/n8n-nodes-emailit`
   - Reviewer test credentials (see `integrations/submissions/reviewer-account.md` for creating a seeded workspace API key).
