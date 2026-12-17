# @emailit/n8n-nodes-emailit

Official [n8n](https://n8n.io) community nodes for [Emailit](https://emailit.com) — transactional email, marketing campaigns, contacts, audiences, automations, segments, eCommerce, forms, templates & MJML, suppressions, domains & DMARC, webhooks, custom events, and real-time email verification.

Built to n8n Verified Community Node standards: zero runtime dependencies, MIT license, light & dark icons, `usableAsTool: true` for n8n AI Agents, resource locators with live search dropdowns, and HMAC-SHA256 verified real-time webhook triggers.

## Installation

In n8n: **Settings -> Community Nodes -> Install** -> enter `@emailit/n8n-nodes-emailit`.

Or install locally for self-hosted n8n:

```bash
npm install @emailit/n8n-nodes-emailit
```

## Credentials

Create an **Emailit API** credential in n8n:

- **API Key**: From Emailit **Dashboard -> Credentials** (`secret_...`).
  - Use a `full` scope key for all operations and triggers.
  - Use a `sending` scope key for sending/managing transactional emails only.
  - Use an `events` scope key for tracking custom/workspace events and syncing commerce products, orders, and carts.
- **Base URL**: `https://api.emailit.com` (default).

## Nodes Included

### 1. Emailit (Action Node — AI Agent Tool Enabled)

Supports **17 resources** and **100+ operations**:

- **Email**: Send (HTML, plain text, binary & URL attachments, CC/BCC/Reply-To, headers, metadata, tracking, scheduling, `Idempotency-Key`), Send Template, Get, Get Many, Get Body, Get Raw MIME, Get Attachments, Get Deliveries, Get Metadata, Reschedule, Cancel, Retry, Forward.
- **Contact**: Create, Create or Update (Upsert), Get, Get Many, Update, Delete, Add Tags, Remove Tags, List Tags, Update Score, Bulk Action.
- **Audience**: Create, Get, Get Many, Update, Delete, Merge, Add or Update Subscriber (with double opt-in & confirmation email), Get Subscriber, Get Many Subscribers, Update Subscriber, Remove Subscriber, Bulk Update Subscribers.
- **Campaign**: Create, Get, Get Many, Update, Send or Schedule (immediate, throttled, recipient local time, smart time), Cancel, Get Stats, Delete.
- **Automation**: Trigger, Remove Contact (Exit / Unsubscribe), Resubscribe Contact, Start, Pause, Stop, Get, Get Many, List Runs, Get Run, Cancel Run, Get Stats.
- **Event**: Track (`c:<name>` or `w:<name>`), Track Batch (up to 100), Get, Get Many, Workspace Event Definition CRUD.
- **Email Verification**: Verify Email (`fast` or `full` SMTP check), Create Verification List (up to 10,000 addresses), Get List, Get Many Lists, Get List Results.
- **Segment**: Create, Get, Get Many, Update, Delete, Get Contacts, Preview, Get Growth, List Fields.
- **Template**: Create, Get, Get Many, Update, Publish, Delete, Validate MJML, Render MJML.
- **Suppression**: Create (idempotent), Get, Get Many, Update, Delete.
- **Commerce**: Upsert/Batch/Get/List/Delete Products, Upsert/Update Status/Get/List/Delete Orders, Upsert/Get/List/Delete Carts, Create/Get/List/Delete Coupons & Add/Generate Coupon Codes, Get Contact Purchase Profile, Get Commerce Overview.
- **Domain**: Create, Get, Get Many, Update, Verify DNS, Delete, List DMARC Reports, Get DMARC Stats, List DMARC Sources.
- **Form**: Create, Get, Get Many, Update, Publish, Unpublish, Get Stats, Delete.
- **Webhook**: Create, Get, Get Many, Update, Delete, Send Test, Reset Secret, Retry Failed Requests.
- **Global Value**: Create, Get, Get Many, Update, Delete.
- **API Key**: Create, Get, Get Many, Update, Regenerate, Delete.
- **Custom API Call**: Authenticated request to any relative `/v2/...` endpoint.

### 2. Emailit Trigger (Real-Time Webhook Trigger)

Automatically registers and cleans up an Emailit webhook when you activate/deactivate the workflow:

- Supports all **57 public Emailit system events**, **All System Events** mode, **Workspace Events (`w:<name>`, `w:*`)**, and **Custom Events (`c:<name>`, `c:*`)**.
- Supports optional **Audience ID**, **Segment ID**, **Form ID**, or raw **Emailit Webhook Filter JSON**.
- Verifies **`X-Emailit-Signature`** and **`X-Emailit-Timestamp`** (HMAC-SHA256 with constant-time comparison and configurable replay tolerance).
- Automatically unwraps Emailit's batched JSON array webhook deliveries into individual workflow items.

## Development

```bash
npm install
npm run typecheck
npm run build
npm run lint
npm test
```

## License

MIT
