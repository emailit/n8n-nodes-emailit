import { randomBytes } from 'crypto';
import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import {
	DEFAULT_SIGNATURE_TOLERANCE_SECONDS,
	EMAILIT_SYSTEM_EVENTS,
	unwrapWebhookPayload,
	verifyWebhookSignature,
} from './shared/events';
import {
	cleanObject,
	emailitApiRequest,
	encodePathSegment,
	parseCommaList,
	parseJsonParameter,
} from './shared/transport';

function buildTriggerFilter(context: IHookFunctions): IDataObject | undefined {
	const options = context.getNodeParameter('options', {}) as IDataObject;
	if (options.filterJson) {
		const parsed = parseJsonParameter<IDataObject>(context, options.filterJson, 'Webhook Filter');
		if (parsed && Object.keys(parsed).length > 0) {
			return parsed;
		}
	}

	const rules: IDataObject[] = [];
	if (options.audienceId) {
		rules.push({ field: 'audience.id', operator: 'equals', value: String(options.audienceId).trim() });
	}
	if (options.segmentId) {
		rules.push({ field: 'segment.id', operator: 'equals', value: String(options.segmentId).trim() });
	}
	if (options.formId) {
		rules.push({ field: 'form.id', operator: 'equals', value: String(options.formId).trim() });
	}

	if (rules.length === 0) return undefined;
	return { match: 'all', rules };
}

function getHeaderCaseInsensitive(headers: IDataObject, name: string): string | undefined {
	const target = name.toLowerCase();
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === target && value !== undefined && value !== null) {
			return Array.isArray(value) ? String(value[0]) : String(value);
		}
	}
	return undefined;
}

export class EmailitTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Emailit Trigger',
		name: 'emailitTrigger',
		icon: { light: 'file:emailit.svg', dark: 'file:emailit.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["allEvents"] ? "All system events" : ($parameter["events"] || []).join(", ")}}',
		description:
			'Receive real-time Emailit events via webhooks (email delivery, bounces, opens, clicks, inbound emails, contacts, subscribers, forms, segments, campaigns, eCommerce, suppressions, verifications, and custom events)',
		defaults: {
			name: 'Emailit Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'emailitApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'All System Events',
				name: 'allEvents',
				type: 'boolean',
				required: true,
				default: false,
				description:
					'Whether to subscribe to every Emailit system event (except opt-in site tracking events product.viewed and cart.updated)',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				default: ['email.delivered'],
				options: EMAILIT_SYSTEM_EVENTS,
				description: 'System events that trigger this workflow',
				displayOptions: {
					show: {
						allEvents: [false],
					},
				},
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Audience ID Filter',
						name: 'audienceId',
						type: 'string',
						default: '',
						placeholder: 'aud_xxx',
						description: 'Only trigger for subscriber events matching this audience ID (requires webhook filters on your plan)',
					},
					{
						displayName: 'Custom Filter (JSON)',
						name: 'filterJson',
						type: 'json',
						default: '{}',
						description: 'Optional Emailit webhook filter object: {"match":"all","rules":[{"field":"to","operator":"ends_with","value":"@acme.com"}]}',
					},
					{
						displayName: 'Custom or Workspace Events',
						name: 'extraEvents',
						type: 'string',
						default: '',
						placeholder: 'w:trial_started, c:order.completed, w:*, c:*',
						description: 'Optional comma-separated workspace events (w:&lt;name&gt; or w:*), custom events (c:&lt;name&gt; or c:*), or opt-in site events (product.viewed, cart.updated)',
					},
					{
						displayName: 'Form ID Filter',
						name: 'formId',
						type: 'string',
						default: '',
						placeholder: 'frm_xxx',
						description: 'Only trigger for form.submitted events matching this form ID',
					},
					{
						displayName: 'Segment ID Filter',
						name: 'segmentId',
						type: 'string',
						default: '',
						placeholder: 'seg_xxx',
						description: 'Only trigger for segment events matching this segment ID',
					},
					{
						displayName: 'Signature Tolerance (Seconds)',
						name: 'signatureToleranceSeconds',
						type: 'number',
						default: DEFAULT_SIGNATURE_TOLERANCE_SECONDS,
						description: 'Maximum age of X-Emailit-Timestamp before rejecting a webhook as stale (0 disables timestamp age check)',
					},
					{
						displayName: 'Verify Webhook Signature',
						name: 'verifySignature',
						type: 'boolean',
						default: true,
						description: 'Whether to verify the X-Emailit-Signature HMAC-SHA256 header using the webhook secret',
					},
					{
						displayName: 'Webhook Name Prefix',
						name: 'namePrefix',
						type: 'string',
						default: 'n8n',
						description: 'Prefix for the automatically created webhook name in Emailit',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const webhookData = this.getWorkflowStaticData('node');
				const webhookUrl = this.getNodeWebhookUrl('default');

				if (webhookData.webhookId) {
					const response = await emailitApiRequest.call(this, {
						method: 'GET',
						endpoint: `/v2/webhooks/${encodePathSegment(String(webhookData.webhookId))}`,
						ignoreHttpStatusCodes: true,
						returnFullResponse: true,
					});
					const statusCode = Number(response.statusCode ?? 0);
					const body = (response.body ?? {}) as IDataObject;
					if (statusCode === 200 && body.url === webhookUrl) {
						if (body.secret) {
							webhookData.webhookSecret = String(body.secret);
						}
						return true;
					}
					delete webhookData.webhookId;
					delete webhookData.webhookSecret;
				}

				const listRes = await emailitApiRequest.call(this, {
					method: 'GET',
					endpoint: '/v2/webhooks',
					qs: { limit: 100 },
				});
				const hooks = Array.isArray(listRes.data) ? (listRes.data as IDataObject[]) : [];
				const match = hooks.find((hook) => hook.url === webhookUrl);
				if (match && match.id) {
					webhookData.webhookId = String(match.id);
					const detail = await emailitApiRequest.call(this, {
						method: 'GET',
						endpoint: `/v2/webhooks/${encodePathSegment(String(match.id))}`,
					});
					if (detail.secret) {
						webhookData.webhookSecret = String(detail.secret);
					}
					return true;
				}

				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const webhookUrl = this.getNodeWebhookUrl('default');
				if (!webhookUrl) {
					throw new NodeOperationError(this.getNode(), 'Could not determine n8n webhook URL.');
				}

				const allEvents = this.getNodeParameter('allEvents', false) as boolean;
				const selectedEvents = allEvents
					? []
					: ((this.getNodeParameter('events', []) as string[]) || []);
				const options = this.getNodeParameter('options', {}) as IDataObject;
				const extraEvents = parseCommaList((options.extraEvents as string | undefined) ?? '');
				const events = [...new Set([...selectedEvents, ...extraEvents])];

				if (!allEvents && events.length === 0) {
					throw new NodeOperationError(
						this.getNode(),
						'Select at least one event or enable "All System Events".',
					);
				}

				const prefix = String(options.namePrefix || 'n8n').trim() || 'n8n';
				const suffix = randomBytes(4).toString('hex');
				const label = allEvents ? 'all_events' : events.slice(0, 2).join(',');
				const name = `${prefix} - ${label} (${suffix})`.slice(0, 120);
				const filter = buildTriggerFilter(this);

				const body = cleanObject({
					name,
					url: webhookUrl,
					all_events: allEvents,
					enabled: true,
					events: events.length > 0 ? events : undefined,
					filter,
				});

				const created = await emailitApiRequest.call(this, {
					method: 'POST',
					endpoint: '/v2/webhooks',
					body,
				});

				const webhookData = this.getWorkflowStaticData('node');
				webhookData.webhookId = String(created.id || '');
				if (created.secret) {
					webhookData.webhookSecret = String(created.secret);
				}
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const webhookData = this.getWorkflowStaticData('node');
				if (!webhookData.webhookId) {
					return true;
				}

				const response = await emailitApiRequest.call(this, {
					method: 'DELETE',
					endpoint: `/v2/webhooks/${encodePathSegment(String(webhookData.webhookId))}`,
					ignoreHttpStatusCodes: true,
					returnFullResponse: true,
				});
				const statusCode = Number(response.statusCode ?? 200);
				if (statusCode >= 400 && statusCode !== 404) {
					const body = (response.body ?? {}) as IDataObject;
					throw new NodeOperationError(
						this.getNode(),
						`Failed to delete Emailit webhook (${statusCode}): ${String(body.error || body.message || 'Unknown error')}`,
					);
				}

				delete webhookData.webhookId;
				delete webhookData.webhookSecret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const headers = (this.getHeaderData() || {}) as IDataObject;
		const options = this.getNodeParameter('options', {}) as IDataObject;
		const verifySig = options.verifySignature !== false;
		const webhookData = this.getWorkflowStaticData('node');

		if (verifySig && webhookData.webhookSecret) {
			const signature = getHeaderCaseInsensitive(headers, 'x-emailit-signature');
			const timestamp = getHeaderCaseInsensitive(headers, 'x-emailit-timestamp');
			const rawBody =
				typeof (req as unknown as { rawBody?: Buffer | string }).rawBody === 'string'
					? ((req as unknown as { rawBody: string }).rawBody)
					: Buffer.isBuffer((req as unknown as { rawBody?: Buffer }).rawBody)
						? ((req as unknown as { rawBody: Buffer }).rawBody).toString('utf8')
						: JSON.stringify(this.getBodyData());

			const tolerance =
				options.signatureToleranceSeconds !== undefined
					? Number(options.signatureToleranceSeconds)
					: DEFAULT_SIGNATURE_TOLERANCE_SECONDS;

			const check = verifyWebhookSignature({
				secret: String(webhookData.webhookSecret),
				signature,
				timestamp,
				rawBody,
				toleranceSeconds: tolerance,
			});

			if (!check.valid) {
				const res = this.getResponseObject();
				res.status(401).json({ error: check.reason || 'Invalid webhook signature' });
				return { noWebhookResponse: true };
			}
		}

		const events = unwrapWebhookPayload(this.getBodyData());
		if (events.length === 0) {
			return {};
		}

		return {
			workflowData: [this.helpers.returnJsonArray(events)],
		};
	}
}
