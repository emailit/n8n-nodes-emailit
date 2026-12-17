import { describe, expect, it, vi } from 'vitest';
import type { IDataObject, IExecuteFunctions, IHookFunctions, ILoadOptionsFunctions, IWebhookFunctions } from 'n8n-workflow';
import { EmailitApi } from '../credentials/EmailitApi.credentials';
import { Emailit } from '../nodes/Emailit/Emailit.node';
import { EmailitTrigger } from '../nodes/Emailit/EmailitTrigger.node';
import {
	EMAILIT_SYSTEM_EVENTS,
	signWebhookPayload,
	unwrapWebhookPayload,
	verifyWebhookSignature,
} from '../nodes/Emailit/shared/events';
import {
	emailitApiRequestAllItems,
	formatEmailitApiError,
	normalizeBaseUrl,
	normalizeRelativeV2Path,
} from '../nodes/Emailit/shared/transport';

interface MockCall {
	credentialType: string;
	options: {
		method: string;
		url: string;
		body?: IDataObject;
		qs?: IDataObject;
		headers?: IDataObject;
		ignoreHttpStatusErrors?: boolean;
		returnFullResponse?: boolean;
	};
}

function createExecuteContext(
	params: Record<string, unknown>,
	mockResponder: (call: MockCall) => unknown,
	options?: {
		continueOnFail?: boolean;
		binary?: Record<string, { fileName: string; mimeType: string; buffer: Buffer }>;
	},
) {
	const calls: MockCall[] = [];
	const node = {
		id: 'node-1',
		name: 'Emailit',
		type: '@emailit/n8n-nodes-emailit.emailit',
		typeVersion: 1,
		position: [0, 0] as [number, number],
		parameters: params,
	};

	const ctx = {
		getNode: () => node,
		getInputData: () => [{ json: {} }],
		getCredentials: vi.fn().mockResolvedValue({
			apiKey: 'secret_test_key',
			baseUrl: 'https://api.emailit.com',
		}),
		getNodeParameter: (name: string, _index: number, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		continueOnFail: () => Boolean(options?.continueOnFail),
		helpers: {
			httpRequestWithAuthentication: vi.fn().mockImplementation(
				async function (this: unknown, credentialType: string, reqOpts: MockCall['options']) {
					const call: MockCall = { credentialType, options: reqOpts };
					calls.push(call);
					return mockResponder(call);
				},
			),
			assertBinaryData: (_index: number, propName: string) => {
				const entry = options?.binary?.[propName];
				if (!entry) throw new Error(`Missing binary property ${propName}`);
				return { fileName: entry.fileName, mimeType: entry.mimeType };
			},
			getBinaryDataBuffer: async (_index: number, propName: string) => {
				const entry = options?.binary?.[propName];
				if (!entry) throw new Error(`Missing binary property ${propName}`);
				return entry.buffer;
			},
		},
	} as unknown as IExecuteFunctions;

	return { ctx, calls };
}

describe('EmailitApi credentials', () => {
	it('defines Bearer auth and /v2/domains test request', () => {
		const cred = new EmailitApi();
		expect(cred.name).toBe('emailitApi');
		expect(cred.authenticate.properties.headers?.Authorization).toBe('=Bearer {{$credentials.apiKey}}');
		expect(cred.test.request.url).toBe('/v2/domains');
	});
});

describe('transport helpers', () => {
	it('normalizes base URLs and restricts custom paths to relative /v2 routes', () => {
		expect(normalizeBaseUrl('https://api.emailit.com///')).toBe('https://api.emailit.com');
		expect(normalizeBaseUrl('')).toBe('https://api.emailit.com');
		expect(normalizeRelativeV2Path('/v2/emails')).toBe('/v2/emails');
		expect(normalizeRelativeV2Path('contacts')).toBe('/v2/contacts');
		expect(() => normalizeRelativeV2Path('https://evil.example/steal')).toThrow(/relative/);
		expect(() => normalizeRelativeV2Path('//evil.example/steal')).toThrow(/relative/);
	});

	it('formats API error statuses clearly', () => {
		expect(formatEmailitApiError({ statusCode: 401, response: { body: { error: 'Invalid API key' } } })).toContain('401');
		expect(formatEmailitApiError({ statusCode: 402, response: { body: { message: 'Insufficient credits' } } })).toContain('402');
		expect(formatEmailitApiError({ statusCode: 403, response: { body: { error: 'Permission denied' } } })).toContain('403');
		expect(formatEmailitApiError({ statusCode: 429, response: { body: { error: 'Too many requests' } } })).toContain('429');
	});

	it('paginates across both next_page_url and current_page/total_pages endpoints', async () => {
		const pages = [
			{ data: [{ id: '1' }, { id: '2' }], next_page_url: '/v2/contacts?page=2&limit=2' },
			{ data: [{ id: '3' }], next_page_url: null },
		];
		let idx = 0;
		const { ctx } = createExecuteContext({}, () => pages[idx++]);
		const all = await emailitApiRequestAllItems.call(ctx, {
			endpoint: '/v2/contacts',
			returnAll: true,
			maxPageSize: 2,
		});
		expect(all.map((x) => x.id)).toEqual(['1', '2', '3']);

		const templatePages = [
			{ data: [{ id: 't1' }, { id: 't2' }], current_page: 1, total_pages: 2 },
			{ data: [{ id: 't3' }, { id: 't4' }], current_page: 2, total_pages: 2 },
		];
		let tIdx = 0;
		const { ctx: tCtx, calls } = createExecuteContext({}, () => templatePages[tIdx++]);
		const limited = await emailitApiRequestAllItems.call(tCtx, {
			endpoint: '/v2/templates',
			returnAll: false,
			limit: 3,
			pageSizeParam: 'per_page',
			maxPageSize: 2,
		});
		expect(limited.map((x) => x.id)).toEqual(['t1', 't2', 't3']);
		expect(calls[0].options.qs).toEqual({ page: 1, per_page: 2 });
		expect(calls[1].options.qs).toEqual({ page: 2, per_page: 1 });
	});
});

describe('webhook signature & payload helpers', () => {
	it('verifies valid HMAC-SHA256 signatures and rejects invalid or stale ones', () => {
		const signingKey = ['whsec', 'fixture', 'abc'].join('_');
		const rawBody = JSON.stringify([{ event_id: 'evt_1', type: 'email.delivered' }]);
		const now = 1_750_000_000;
		const sig = signWebhookPayload(signingKey, now, rawBody);

		expect(
			verifyWebhookSignature({ secret: signingKey, signature: sig, timestamp: String(now), rawBody, nowSeconds: now + 10 }),
		).toEqual({ valid: true });

		expect(
			verifyWebhookSignature({ secret: signingKey, signature: '0'.repeat(64), timestamp: String(now), rawBody, nowSeconds: now }),
		).toMatchObject({ valid: false });

		expect(
			verifyWebhookSignature({
				secret: signingKey,
				signature: sig,
				timestamp: String(now - 600),
				rawBody,
				toleranceSeconds: 300,
				nowSeconds: now,
			}),
		).toMatchObject({ valid: false });
	});

	it('unwraps both array batches and single objects', () => {
		expect(unwrapWebhookPayload([{ event_id: '1' }, { event_id: '2' }])).toHaveLength(2);
		expect(unwrapWebhookPayload({ event_id: '1' })).toHaveLength(1);
		expect(unwrapWebhookPayload(null)).toEqual([]);
	});

	it('exposes all 57 public Emailit system webhook events sorted alphabetically', () => {
		expect(EMAILIT_SYSTEM_EVENTS).toHaveLength(57);
		const names = EMAILIT_SYSTEM_EVENTS.map((e) => e.name);
		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
	});
});

describe('Emailit action node', () => {
	const node = new Emailit();

	it('exposes usableAsTool for n8n AI Agents and all 17 resources', () => {
		expect(node.description.usableAsTool).toBe(true);
		const resourceProp = node.description.properties.find((p) => p.name === 'resource');
		expect(resourceProp?.options).toHaveLength(17);
	});

	it('sends an email with binary attachments and Idempotency-Key', async () => {
		const { ctx, calls } = createExecuteContext(
			{
				resource: 'email',
				operation: 'send',
				from: 'Acme <hello@mail.acme.com>',
				to: 'alice@example.com, bob@example.com',
				subject: 'Invoice #42',
				emailFormat: 'html',
				html: '<p>Attached.</p>',
				additionalFields: {
					binaryAttachments: 'invoice',
					idempotencyKey: 'inv-42',
					metaJson: '{"invoice_id":"42"}',
					trackLoads: true,
					trackClicks: false,
				},
			},
			() => ({ object: 'email', id: 'em_123', status: 'accepted' }),
			{
				binary: {
					invoice: {
						fileName: 'invoice-42.pdf',
						mimeType: 'application/pdf',
						buffer: Buffer.from('%PDF-1.4'),
					},
				},
			},
		);

		const result = await node.execute.call(ctx);
		expect(result[0][0].json).toEqual({ object: 'email', id: 'em_123', status: 'accepted' });
		expect(calls[0].options.method).toBe('POST');
		expect(calls[0].options.url).toBe('https://api.emailit.com/v2/emails');
		expect(calls[0].options.headers?.['Idempotency-Key']).toBe('inv-42');
		expect(calls[0].options.body).toMatchObject({
			from: 'Acme <hello@mail.acme.com>',
			to: ['alice@example.com', 'bob@example.com'],
			subject: 'Invoice #42',
			html: '<p>Attached.</p>',
			meta: { invoice_id: '42' },
			tracking: { loads: true, clicks: false },
			attachments: [
				{
					filename: 'invoice-42.pdf',
					content: Buffer.from('%PDF-1.4').toString('base64'),
					content_type: 'application/pdf',
				},
			],
		});
	});

	it('upserts a contact transparently on 409 conflict using POST /v2/contacts/:id', async () => {
		const { ctx, calls } = createExecuteContext(
			{
				resource: 'contact',
				operation: 'upsert',
				email: 'jane@example.com',
				contactFields: {
					first_name: 'Jane',
					tags: 'vip, customer',
				},
			},
			(call) => {
				if (call.options.url.endsWith('/v2/contacts')) {
					return {
						statusCode: 409,
						body: {
							error: 'Contact with this email already exists',
							existing: { id: 'con_existing_1', email: 'jane@example.com' },
						},
					};
				}
				return { id: 'con_existing_1', email: 'jane@example.com', first_name: 'Jane', tags: ['vip', 'customer'] };
			},
		);

		const result = await node.execute.call(ctx);
		expect(calls).toHaveLength(2);
		expect(calls[1].options.method).toBe('POST');
		expect(calls[1].options.url).toBe('https://api.emailit.com/v2/contacts/con_existing_1');
		expect(result[0][0].json.first_name).toBe('Jane');
	});

	it('adds a subscriber idempotently when 409 is returned', async () => {
		const { ctx } = createExecuteContext(
			{
				resource: 'audience',
				operation: 'addSubscriber',
				audienceId: { mode: 'id', value: 'aud_123' },
				email: 'sub@example.com',
				subscriberFields: { first_name: 'Sam', ignoreConflict: true },
			},
			() => ({
				statusCode: 409,
				body: {
					error: 'Contact is already subscribed to this audience',
					existing: { id: 'sub_1', email: 'sub@example.com', subscribed: true },
				},
			}),
		);

		const result = await node.execute.call(ctx);
		expect(result[0][0].json).toMatchObject({ id: 'sub_1', already_subscribed: true });
	});

	it('verifies an email address in full mode', async () => {
		const { ctx, calls } = createExecuteContext(
			{
				resource: 'emailVerification',
				operation: 'verifyEmail',
				email: 'check@example.com',
				mode: 'full',
			},
			() => ({ id: 'ev_1', email: 'check@example.com', result: 'safe', score: 95, risk: 'low' }),
		);

		const result = await node.execute.call(ctx);
		expect(calls[0].options.url).toBe('https://api.emailit.com/v2/email-verifications');
		expect(calls[0].options.body).toEqual({ email: 'check@example.com', mode: 'full' });
		expect(result[0][0].json.result).toBe('safe');
	});

	it('auto-prefixes custom event names with c: while preserving w:', async () => {
		const { ctx, calls } = createExecuteContext(
			{
				resource: 'event',
				operation: 'track',
				eventType: 'checkout.completed',
				email: 'buyer@example.com',
				propertiesJson: '{"total":99}',
			},
			() => ({ id: 'evt_1', type: 'c:checkout.completed' }),
		);
		await node.execute.call(ctx);
		expect(calls[0].options.body).toEqual({
			type: 'c:checkout.completed',
			email: 'buyer@example.com',
			properties: { total: 99 },
		});
	});

	it('triggers and exits contacts from automations', async () => {
		const { ctx, calls } = createExecuteContext(
			{
				resource: 'automation',
				operation: 'exitContact',
				automationId: { mode: 'id', value: 'aut_123' },
				contactIdentifier: 'jane@example.com',
				unsubscribeFromAutomation: true,
				reason: 'Purchased plan',
			},
			() => ({ data: { automation_id: 'aut_123', unsubscribed: true } }),
		);
		await node.execute.call(ctx);
		expect(calls[0].options.url).toBe('https://api.emailit.com/v2/automations/aut_123/exit');
		expect(calls[0].options.body).toEqual({
			email: 'jane@example.com',
			unsubscribe: true,
			reason: 'Purchased plan',
		});
	});

	it('supports dynamic listSearch methods for resource locators', async () => {
		const mockCtx = {
			getNode: () => ({ name: 'Emailit' }),
			getCredentials: vi.fn().mockResolvedValue({ apiKey: 'secret_k', baseUrl: 'https://api.emailit.com' }),
			helpers: {
				httpRequestWithAuthentication: vi.fn().mockResolvedValue({
					data: [{ id: 'aud_1', name: 'Newsletter' }],
					next_page_url: null,
				}),
			},
		} as unknown as ILoadOptionsFunctions;

		const res = await node.methods.listSearch.searchAudiences.call(mockCtx, 'News');
		expect(res.results).toEqual([{ name: 'Newsletter (aud_1)', value: 'aud_1' }]);
		expect(res.paginationToken).toBeUndefined();
	});

	it('covers campaign, segment, template/MJML, suppression, commerce, domain/DMARC, form, webhook, globalValue, apiKey, and customApi resources', async () => {
		const cases: Array<{ params: Record<string, unknown>; expectedMethod: string; expectedUrl: string }> = [
			{
				params: { resource: 'campaign', operation: 'send', campaignId: { mode: 'id', value: 'cmp_1' }, sendOptions: { send_strategy: 'smart_time' } },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/campaigns/cmp_1/send',
			},
			{
				params: { resource: 'segment', operation: 'preview', segmentOptions: { conditionsJson: '{"match":"all","rules":[]}' } },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/segments/preview',
			},
			{
				params: { resource: 'template', operation: 'renderMjml', mjmlSource: '<mjml></mjml>', mjmlVariablesJson: '{"first_name":"Ada"}' },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/mjml/render',
			},
			{
				params: { resource: 'suppression', operation: 'delete', suppressionId: 'blocked@example.com' },
				expectedMethod: 'DELETE',
				expectedUrl: 'https://api.emailit.com/v2/suppressions/blocked%40example.com',
			},
			{
				params: { resource: 'commerce', operation: 'upsertOrder', orderId: 'ord-1001', orderFields: { email: 'buyer@example.com', total: 63 } },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/orders',
			},
			{
				params: { resource: 'commerce', operation: 'getContactProfile', contactId: 'buyer@example.com' },
				expectedMethod: 'GET',
				expectedUrl: 'https://api.emailit.com/v2/contacts/buyer%40example.com/commerce',
			},
			{
				params: { resource: 'domain', operation: 'verify', domainId: { mode: 'id', value: 'dom_1' } },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/domains/dom_1/verify',
			},
			{
				params: { resource: 'domain', operation: 'getDmarcStats', domainId: { mode: 'id', value: 'dom_1' }, dmarcRange: { from: '2026-01-01' } },
				expectedMethod: 'GET',
				expectedUrl: 'https://api.emailit.com/v2/domains/dom_1/dmarc/stats',
			},
			{
				params: { resource: 'form', operation: 'publish', formId: { mode: 'id', value: 'frm_1' } },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/forms/frm_1/publish',
			},
			{
				params: { resource: 'webhook', operation: 'sendTest', webhookId: { mode: 'id', value: 'wh_1' }, testEventType: 'email.delivered' },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/webhooks/wh_1/test',
			},
			{
				params: { resource: 'globalValue', operation: 'create', key: 'webinar_date', valueFields: { type: 'date', value: '2026-12-20' } },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/global-values',
			},
			{
				params: { resource: 'apiKey', operation: 'regenerate', keyId: 'key_1' },
				expectedMethod: 'POST',
				expectedUrl: 'https://api.emailit.com/v2/api-keys/key_1/regenerate',
			},
			{
				params: { resource: 'customApi', operation: 'request', httpMethod: 'GET', endpointPath: '/v2/commerce/settings' },
				expectedMethod: 'GET',
				expectedUrl: 'https://api.emailit.com/v2/commerce/settings',
			},
		];

		for (const testCase of cases) {
			const { ctx, calls } = createExecuteContext(testCase.params, () => ({ ok: true }));
			const res = await node.execute.call(ctx);
			expect(res[0][0].json).toEqual({ ok: true });
			expect(calls[0].options.method).toBe(testCase.expectedMethod);
			expect(calls[0].options.url).toBe(testCase.expectedUrl);
		}
	});

	it('returns an error item when continueOnFail is enabled', async () => {
		const { ctx } = createExecuteContext(
			{
				resource: 'customApi',
				operation: 'request',
				httpMethod: 'GET',
				endpointPath: 'https://evil.com/leak',
			},
			() => ({}),
			{ continueOnFail: true },
		);

		const result = await node.execute.call(ctx);
		expect(result[0][0].json.error).toContain('relative');
	});
});

describe('EmailitTrigger node', () => {
	const trigger = new EmailitTrigger();

	it('registers, checks, and deletes webhooks cleanly via Emailit API', async () => {
		const staticData: IDataObject = {};
		const calls: MockCall[] = [];

		const hookCtx = {
			getNode: () => ({ name: 'Emailit Trigger' }),
			getCredentials: vi.fn().mockResolvedValue({ apiKey: 'secret_k', baseUrl: 'https://api.emailit.com' }),
			getWorkflowStaticData: () => staticData,
			getNodeWebhookUrl: () => 'https://n8n.example.com/webhook/abc',
			getNodeParameter: (name: string, fallback?: unknown) => {
				const map: Record<string, unknown> = {
					allEvents: false,
					events: ['email.delivered', 'email.bounced'],
					extraEvents: 'c:order.completed',
					options: { audienceId: 'aud_1', namePrefix: 'n8n' },
				};
				return name in map ? map[name] : fallback;
			},
			helpers: {
				httpRequestWithAuthentication: vi.fn().mockImplementation(async (_cred: string, reqOpts: MockCall['options']) => {
					calls.push({ credentialType: _cred, options: reqOpts });
					if (reqOpts.method === 'GET' && reqOpts.url.endsWith('/v2/webhooks')) {
						return { data: [] };
					}
					if (reqOpts.method === 'POST') {
						return { id: 'wh_created_1', secret: 'whsec_abc' };
					}
					if (reqOpts.method === 'GET' && reqOpts.url.endsWith('/v2/webhooks/wh_created_1')) {
						return { statusCode: 200, body: { id: 'wh_created_1', url: 'https://n8n.example.com/webhook/abc', secret: 'whsec_abc' } };
					}
					if (reqOpts.method === 'DELETE') {
						return { statusCode: 200, body: { deleted: true } };
					}
					return {};
				}),
			},
		} as unknown as IHookFunctions;

		expect(await trigger.webhookMethods.default.checkExists.call(hookCtx)).toBe(false);
		expect(await trigger.webhookMethods.default.create.call(hookCtx)).toBe(true);
		expect(staticData.webhookId).toBe('wh_created_1');
		expect(staticData.webhookSecret).toBe('whsec_abc');

		const createCall = calls.find((c) => c.options.method === 'POST')!;
		expect(createCall.options.body).toMatchObject({
			url: 'https://n8n.example.com/webhook/abc',
			all_events: false,
			enabled: true,
			events: ['email.delivered', 'email.bounced', 'c:order.completed'],
			filter: {
				match: 'all',
				rules: [{ field: 'audience.id', operator: 'equals', value: 'aud_1' }],
			},
		});

		expect(await trigger.webhookMethods.default.checkExists.call(hookCtx)).toBe(true);
		expect(await trigger.webhookMethods.default.delete.call(hookCtx)).toBe(true);
		expect(staticData.webhookId).toBeUndefined();
	});

	it('verifies HMAC signature and unwraps batched webhook arrays into individual workflow items', async () => {
		const signingKey = ['whsec', 'fixture', 'live'].join('_');
		const batch = [
			{ event_id: 'evt_1', type: 'email.delivered', object: { id: 'em_1' } },
			{ event_id: 'evt_2', type: 'email.bounced', object: { id: 'em_2' } },
		];
		const rawBody = JSON.stringify(batch);
		const timestamp = String(Math.floor(Date.now() / 1000));
		const signature = signWebhookPayload(signingKey, timestamp, rawBody);

		const makeWebhookCtx = (sig: string) => {
			const statusFn = vi.fn().mockReturnValue({ json: vi.fn() });
			const ctx = {
				getWorkflowStaticData: () => ({ webhookSecret: signingKey }),
				getNodeParameter: (_name: string, fallback?: unknown) => ({ verifySignature: true, ...(fallback as object) }),
				getHeaderData: () => ({ 'x-emailit-signature': sig, 'x-emailit-timestamp': timestamp }),
				getRequestObject: () => ({ rawBody }),
				getBodyData: () => batch,
				getResponseObject: () => ({ status: statusFn }),
				helpers: {
					returnJsonArray: (rows: IDataObject[]) => rows.map((json) => ({ json })),
				},
			} as unknown as IWebhookFunctions;
			return { ctx, statusFn };
		};

		const valid = makeWebhookCtx(signature);
		const res = await trigger.webhook.call(valid.ctx);
		expect(res.workflowData?.[0]).toHaveLength(2);
		expect(res.workflowData?.[0][0].json.event_id).toBe('evt_1');
		expect(res.workflowData?.[0][1].json.event_id).toBe('evt_2');

		const invalid = makeWebhookCtx('deadbeef');
		const rejected = await trigger.webhook.call(invalid.ctx);
		expect(rejected.noWebhookResponse).toBe(true);
		expect(invalid.statusFn).toHaveBeenCalledWith(401);
	});
});
