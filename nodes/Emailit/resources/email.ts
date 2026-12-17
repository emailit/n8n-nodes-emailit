import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	extractResourceLocatorValue,
	parseCommaList,
	parseJsonParameter,
} from '../shared/transport';

const showOnlyForEmail = {
	resource: ['email'],
};

export const emailDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForEmail },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				action: 'Cancel an email',
				description: 'Cancel a scheduled, accepted, or attempted email',
			},
			{
				name: 'Forward',
				value: 'forward',
				action: 'Forward an email',
				description: 'Forward an outgoing email to a new recipient',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get an email',
				description: 'Retrieve a single email with delivery status and bounce reason',
			},
			{
				name: 'Get Attachments',
				value: 'getAttachments',
				action: 'Get email attachments',
				description: 'Retrieve attachments of an email',
			},
			{
				name: 'Get Body',
				value: 'getBody',
				action: 'Get email body',
				description: 'Retrieve parsed HTML and plain-text body of an email',
			},
			{
				name: 'Get Deliveries',
				value: 'getDeliveries',
				action: 'Get email deliveries',
				description: 'List every SMTP delivery attempt of an email',
			},
			{
				name: 'Get Many',
				value: 'getMany',
				action: 'Get many emails',
				description: 'List sent and received emails with filters',
			},
			{
				name: 'Get Metadata',
				value: 'getMeta',
				action: 'Get email metadata',
				description: 'Retrieve email metadata and headers',
			},
			{
				name: 'Get Raw MIME',
				value: 'getRaw',
				action: 'Get raw MIME message',
				description: 'Retrieve the full raw MIME source of an email',
			},
			{
				name: 'Reschedule',
				value: 'reschedule',
				action: 'Reschedule an email',
				description: 'Change the scheduled send time of an email',
			},
			{
				name: 'Retry',
				value: 'retry',
				action: 'Retry an email',
				description: 'Retry delivery of a failed, bounced, suppressed, or held email',
			},
			{
				name: 'Send',
				value: 'send',
				action: 'Send an email',
				description: 'Send a transactional email with HTML, plain text, or attachments',
			},
			{
				name: 'Send Template',
				value: 'sendTemplate',
				action: 'Send a template email',
				description: 'Send a transactional email using a published Emailit template',
			},
		],
		default: 'send',
	},

	// ── Send & Send Template shared required fields ──────────────────────────
	{
		displayName: 'From',
		name: 'from',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'Acme <hello@mail.acme.com>',
		description: 'Sender address in RFC format on a verified Emailit domain',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['send'],
			},
		},
	},
	{
		displayName: 'From (Optional Override)',
		name: 'fromOptional',
		type: 'string',
		default: '',
		placeholder: 'Acme <hello@mail.acme.com>',
		description: 'Override the default sender configured on the template',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['sendTemplate'],
			},
		},
	},
	{
		displayName: 'To',
		name: 'to',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'recipient@example.com, second@example.com',
		description: 'One or more recipient email addresses (comma-separated, max 50)',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['send', 'sendTemplate'],
			},
		},
	},
	{
		displayName: 'Template',
		name: 'templateId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description: 'Emailit template ID (tem_xxx) or published alias',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['sendTemplate'],
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a template...',
				typeOptions: {
					searchListMethod: 'searchTemplates',
					searchable: true,
				},
			},
			{
				displayName: 'By ID or Alias',
				name: 'id',
				type: 'string',
				placeholder: 'tem_xxx or welcome-email',
			},
		],
	},
	{
		displayName: 'Template Variables (JSON)',
		name: 'variablesJson',
		type: 'json',
		default: '{}',
		description: 'JSON object of template variables available as {{variable}} in the template',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['sendTemplate'],
			},
		},
	},
	{
		displayName: 'Subject',
		name: 'subject',
		type: 'string',
		required: true,
		default: '',
		description: 'Subject line of the email',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['send'],
			},
		},
	},
	{
		displayName: 'Email Format',
		name: 'emailFormat',
		type: 'options',
		default: 'html',
		options: [
			{ name: 'Both HTML and Plain Text', value: 'both' },
			{ name: 'HTML', value: 'html' },
			{ name: 'Plain Text', value: 'text' },
		],
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['send'],
			},
		},
	},
	{
		displayName: 'HTML Body',
		name: 'html',
		type: 'string',
		typeOptions: { rows: 6 },
		default: '',
		description: 'HTML content of the email',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['send'],
				emailFormat: ['html', 'both'],
			},
		},
	},
	{
		displayName: 'Plain Text Body',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 5 },
		default: '',
		description: 'Plain-text content of the email',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['send'],
				emailFormat: ['text', 'both'],
			},
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['send', 'sendTemplate'],
			},
		},
		options: [
			{
				displayName: 'Attachments (Binary Properties)',
				name: 'binaryAttachments',
				type: 'string',
				default: '',
				placeholder: 'data, invoice',
				description: 'Comma-separated names of binary properties from the input item to attach',
			},
			{
				displayName: 'Attachments (JSON)',
				name: 'attachmentsJson',
				type: 'json',
				default: '[]',
				description: 'JSON array of attachment objects: [{"filename":"doc.pdf","URL":"https://..."}] or {"filename":"a.txt","content":"&lt;base64&gt;","content_type":"text/plain"}',
			},
			{
				displayName: 'BCC',
				name: 'bcc',
				type: 'string',
				default: '',
				description: 'Comma-separated BCC recipient email addresses',
			},
			{
				displayName: 'CC',
				name: 'cc',
				type: 'string',
				default: '',
				description: 'Comma-separated CC recipient email addresses',
			},
			{
				displayName: 'Custom Headers (JSON)',
				name: 'headersJson',
				type: 'json',
				default: '{}',
				description: 'JSON object of custom SMTP headers',
			},
			{
				displayName: 'Idempotency Key',
				name: 'idempotencyKey',
				type: 'string',
				default: '',
				description: 'Unique key (Idempotency-Key header) to prevent duplicate sends on retry',
			},
			{
				displayName: 'Metadata (JSON)',
				name: 'metaJson',
				type: 'json',
				default: '{}',
				description: 'Key-value metadata returned in events and webhooks',
			},
			{
				displayName: 'Reply-To',
				name: 'replyTo',
				type: 'string',
				default: '',
				description: 'Comma-separated Reply-To email address(es)',
			},
			{
				displayName: 'Scheduled At',
				name: 'scheduledAt',
				type: 'string',
				default: '',
				placeholder: '2026-12-25T09:00:00Z or tomorrow at 9am',
				description: 'ISO 8601 timestamp or natural language time to schedule delivery',
			},
			{
				displayName: 'Subject Override',
				name: 'subjectOverride',
				type: 'string',
				default: '',
				description: 'Override the template subject line (for Send Template)',
			},
			{
				displayName: 'Track Clicks',
				name: 'trackClicks',
				type: 'boolean',
				default: true,
				description: 'Whether to enable link click tracking for this email',
			},
			{
				displayName: 'Track Opens',
				name: 'trackLoads',
				type: 'boolean',
				default: true,
				description: 'Whether to enable open (load) tracking for this email',
			},
		],
	},

	// ── Single Email ID operations ───────────────────────────────────────────
	{
		displayName: 'Email ID',
		name: 'emailId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'em_xxx',
		description: 'The ID of the email (em_xxx)',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: [
					'get',
					'getBody',
					'getRaw',
					'getAttachments',
					'getDeliveries',
					'getMeta',
					'reschedule',
					'cancel',
					'retry',
					'forward',
				],
			},
		},
	},
	{
		displayName: 'New Scheduled Time',
		name: 'newScheduledAt',
		type: 'string',
		required: true,
		default: '',
		placeholder: '2026-12-25T15:00:00Z',
		description: 'New ISO 8601 send time for the scheduled email',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['reschedule'],
			},
		},
	},

	// ── Forward Email fields ─────────────────────────────────────────────────
	{
		displayName: 'Forward To',
		name: 'forwardTo',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'colleague@example.com',
		description: 'New recipient email address(es), comma-separated',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['forward'],
			},
		},
	},
	{
		displayName: 'Forward Options',
		name: 'forwardOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['forward'],
			},
		},
		options: [
			{
				displayName: 'Comment',
				name: 'comment',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				description: 'Note prepended when Include Forwarded Headers is enabled',
			},
			{
				displayName: 'From Override',
				name: 'from',
				type: 'string',
				default: '',
				description: 'Optional sender override on a verified domain',
			},
			{
				displayName: 'Include Forwarded Headers',
				name: 'includeHeaders',
				type: 'boolean',
				default: false,
				description: 'Whether to prepend forwarded headers and optional comment instead of plain resend',
			},
			{
				displayName: 'Subject Override',
				name: 'subject',
				type: 'string',
				default: '',
				description: 'Optional subject line override',
			},
		],
	},

	// ── Get Many Emails ──────────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['getMany'],
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['getMany'],
				returnAll: [false],
			},
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: {
				...showOnlyForEmail,
				operation: ['getMany'],
			},
		},
		options: [
			{
				displayName: 'Date From',
				name: 'date_from',
				type: 'string',
				default: '',
				placeholder: '2026-01-01',
				description: 'ISO date (inclusive)',
			},
			{
				displayName: 'Date To',
				name: 'date_to',
				type: 'string',
				default: '',
				placeholder: '2026-12-31',
				description: 'ISO date (inclusive)',
			},
			{
				displayName: 'Direction',
				name: 'type',
				type: 'options',
				default: 'outbound',
				options: [
					{ name: 'Inbound', value: 'inbound' },
					{ name: 'Outbound', value: 'outbound' },
				],
			},
			{
				displayName: 'Recipient Contains',
				name: 'rcpt_to',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Sender Contains',
				name: 'mail_from',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Sending Domain ID',
				name: 'sending_domain_id',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'delivered',
				options: [
					{ name: 'Accepted', value: 'accepted' },
					{ name: 'Attempted', value: 'attempted' },
					{ name: 'Bounced', value: 'bounced' },
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Clicked', value: 'clicked' },
					{ name: 'Complained', value: 'complained' },
					{ name: 'Delivered', value: 'delivered' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Held', value: 'held' },
					{ name: 'Loaded', value: 'loaded' },
					{ name: 'Received', value: 'received' },
					{ name: 'Rejected', value: 'rejected' },
					{ name: 'Scheduled', value: 'scheduled' },
					{ name: 'Suppressed', value: 'suppressed' },
				],
			},
			{
				displayName: 'Subject Contains',
				name: 'subject',
				type: 'string',
				default: '',
			},
		],
	},
];

async function buildAttachments(
	context: IExecuteFunctions,
	itemIndex: number,
	additionalFields: IDataObject,
): Promise<IDataObject[] | undefined> {
	const attachments: IDataObject[] = [];

	if (additionalFields.attachmentsJson) {
		const parsed = parseJsonParameter<IDataObject[]>(
			context,
			additionalFields.attachmentsJson,
			'Attachments (JSON)',
			itemIndex,
		);
		if (Array.isArray(parsed)) {
			attachments.push(...parsed);
		}
	}

	const binaryPropNames = parseCommaList(additionalFields.binaryAttachments as string | undefined);
	for (const propName of binaryPropNames) {
		const binaryData = context.helpers.assertBinaryData(itemIndex, propName);
		const buffer = await context.helpers.getBinaryDataBuffer(itemIndex, propName);
		attachments.push({
			filename: binaryData.fileName || `${propName}.bin`,
			content: buffer.toString('base64'),
			content_type: binaryData.mimeType || 'application/octet-stream',
		});
	}

	return attachments.length > 0 ? attachments : undefined;
}

export async function executeEmail(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'send' || operation === 'sendTemplate') {
		const toRaw = parseCommaList(this.getNodeParameter('to', itemIndex) as string);
		if (toRaw.length === 0) {
			throw new NodeOperationError(this.getNode(), 'At least one recipient email address is required.', {
				itemIndex,
			});
		}

		const additionalFields = this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject;
		const body: IDataObject = {
			to: toRaw.length === 1 ? toRaw[0] : toRaw,
		};

		if (operation === 'send') {
			body.from = this.getNodeParameter('from', itemIndex) as string;
			body.subject = this.getNodeParameter('subject', itemIndex) as string;
			const format = this.getNodeParameter('emailFormat', itemIndex) as string;
			if (format === 'html' || format === 'both') {
				body.html = this.getNodeParameter('html', itemIndex) as string;
			}
			if (format === 'text' || format === 'both') {
				body.text = this.getNodeParameter('text', itemIndex) as string;
			}
		} else {
			const template = extractResourceLocatorValue(this.getNodeParameter('templateId', itemIndex));
			if (!template) {
				throw new NodeOperationError(this.getNode(), 'Template ID or alias is required.', { itemIndex });
			}
			body.template = template;
			const fromOpt = this.getNodeParameter('fromOptional', itemIndex, '') as string;
			if (fromOpt) body.from = fromOpt;
			if (additionalFields.subjectOverride) body.subject = additionalFields.subjectOverride;
			const variables = parseJsonParameter<IDataObject>(
				this,
				this.getNodeParameter('variablesJson', itemIndex, '{}'),
				'Template Variables',
				itemIndex,
			);
			if (variables && Object.keys(variables).length > 0) {
				body.variables = variables;
			}
		}

		const cc = parseCommaList(additionalFields.cc as string | undefined);
		if (cc.length > 0) body.cc = cc.length === 1 ? cc[0] : cc;

		const bcc = parseCommaList(additionalFields.bcc as string | undefined);
		if (bcc.length > 0) body.bcc = bcc.length === 1 ? bcc[0] : bcc;

		const replyTo = parseCommaList(additionalFields.replyTo as string | undefined);
		if (replyTo.length > 0) body.reply_to = replyTo.length === 1 ? replyTo[0] : replyTo;

		if (additionalFields.scheduledAt) body.scheduled_at = additionalFields.scheduledAt;

		const headersMap = parseJsonParameter<IDataObject>(
			this,
			additionalFields.headersJson,
			'Custom Headers',
			itemIndex,
		);
		if (headersMap && Object.keys(headersMap).length > 0) body.headers = headersMap;

		const metaMap = parseJsonParameter<IDataObject>(
			this,
			additionalFields.metaJson,
			'Metadata',
			itemIndex,
		);
		if (metaMap && Object.keys(metaMap).length > 0) body.meta = metaMap;

		if (additionalFields.trackLoads !== undefined || additionalFields.trackClicks !== undefined) {
			body.tracking = cleanObject({
				loads: additionalFields.trackLoads,
				clicks: additionalFields.trackClicks,
			});
		}

		const attachments = await buildAttachments(this, itemIndex, additionalFields);
		if (attachments) body.attachments = attachments;

		const reqHeaders: IDataObject = {};
		if (additionalFields.idempotencyKey) {
			reqHeaders['Idempotency-Key'] = String(additionalFields.idempotencyKey);
		}

		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/emails',
			body: cleanObject(body),
			headers: reqHeaders,
		});
	}

	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/emails',
			qs: cleanObject(filters),
			returnAll,
			limit,
		});
	}

	const emailId = encodePathSegment(this.getNodeParameter('emailId', itemIndex) as string);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/emails/${emailId}` });
	}
	if (operation === 'getBody') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/emails/${emailId}/body` });
	}
	if (operation === 'getRaw') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/emails/${emailId}/raw` });
	}
	if (operation === 'getAttachments') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/emails/${emailId}/attachments` });
	}
	if (operation === 'getDeliveries') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/emails/${emailId}/deliveries` });
	}
	if (operation === 'getMeta') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/emails/${emailId}/meta` });
	}
	if (operation === 'reschedule') {
		const scheduledAt = this.getNodeParameter('newScheduledAt', itemIndex) as string;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/emails/${emailId}`,
			body: { scheduled_at: scheduledAt },
		});
	}
	if (operation === 'cancel') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/emails/${emailId}/cancel` });
	}
	if (operation === 'retry') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/emails/${emailId}/retry` });
	}
	if (operation === 'forward') {
		const toList = parseCommaList(this.getNodeParameter('forwardTo', itemIndex) as string);
		const options = this.getNodeParameter('forwardOptions', itemIndex, {}) as IDataObject;
		const body = cleanObject({
			to: toList.length === 1 ? toList[0] : toList,
			include_headers: options.includeHeaders,
			comment: options.comment,
			from: options.from,
			subject: options.subject,
		});
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/emails/${emailId}/forward`,
			body,
		});
	}

	throw new NodeOperationError(this.getNode(), `Unsupported email operation: ${operation}`, { itemIndex });
}
