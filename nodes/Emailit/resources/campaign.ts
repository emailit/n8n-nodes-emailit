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

const showOnlyForCampaign = {
	resource: ['campaign'],
};

export const campaignDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForCampaign },
		options: [
			{ name: 'Cancel', value: 'cancel', action: 'Cancel a campaign', description: 'Cancel a draft or sending campaign' },
			{ name: 'Create', value: 'create', action: 'Create a campaign', description: 'Create a draft marketing campaign' },
			{ name: 'Delete', value: 'delete', action: 'Delete a campaign', description: 'Permanently delete an unsent campaign' },
			{ name: 'Get', value: 'get', action: 'Get a campaign', description: 'Retrieve a campaign with content, recipients, and stats' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many campaigns', description: 'List campaigns optionally filtered by status or search' },
			{ name: 'Get Stats', value: 'getStats', action: 'Get campaign stats', description: 'Retrieve delivery, open, click, bounce, A/B, and revenue metrics' },
			{ name: 'Send or Schedule', value: 'send', action: 'Send or schedule a campaign', description: 'Send a campaign immediately or schedule it with a delivery strategy' },
			{ name: 'Update', value: 'update', action: 'Update a campaign', description: 'Update a draft campaign content, settings, or recipients' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Campaign',
		name: 'campaignId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: {
				...showOnlyForCampaign,
				operation: ['get', 'update', 'delete', 'send', 'cancel', 'getStats'],
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a campaign...',
				typeOptions: { searchListMethod: 'searchCampaigns', searchable: true },
			},
			{
				displayName: 'By ID or Name',
				name: 'id',
				type: 'string',
				placeholder: 'cmp_xxx',
			},
		],
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: { ...showOnlyForCampaign, operation: ['create'] },
		},
	},
	{
		displayName: 'Campaign Fields',
		name: 'campaignFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { ...showOnlyForCampaign, operation: ['create', 'update'] },
		},
		options: [
			{ displayName: 'Content', name: 'content', type: 'string', typeOptions: { rows: 6 }, default: '', description: 'HTML, plain text, or MJML body' },
			{
				displayName: 'Content Type',
				name: 'content_type',
				type: 'options',
				default: 'html',
				options: [
					{ name: 'HTML', value: 'html' },
					{ name: 'MJML', value: 'mjml' },
					{ name: 'Plain Text', value: 'text' },
				],
			},
			{ displayName: 'Exclude Unengaged', name: 'exclude_unengaged', type: 'boolean', default: false },
			{ displayName: 'From Email', name: 'from_email', type: 'string', default: '' },
			{ displayName: 'From Name', name: 'from_name', type: 'string', default: '' },
			{ displayName: 'Name (Update Only)', name: 'name', type: 'string', default: '' },
			{ displayName: 'Preview Text', name: 'preview_text', type: 'string', default: '' },
			{
				displayName: 'Recipients (JSON)',
				name: 'recipientsJson',
				type: 'json',
				default: '[]',
				description: 'Array of recipient targets, e.g. [{"audience_id":"aud_xxx"},{"segment_id":"seg_xxx","exclude":true}]',
			},
			{ displayName: 'Reply-To', name: 'reply_to', type: 'string', default: '' },
			{ displayName: 'Smart Sending Hours', name: 'smart_sending_hours', type: 'number', default: 16 },
			{ displayName: 'Subject', name: 'subject', type: 'string', default: '' },
			{ displayName: 'Tags (Comma-Separated)', name: 'tags', type: 'string', default: '' },
			{ displayName: 'Track Clicks', name: 'track_clicks', type: 'boolean', default: true },
			{ displayName: 'Track Opens', name: 'track_loads', type: 'boolean', default: true },
			{ displayName: 'UTM Tracking', name: 'utm_tracking', type: 'boolean', default: false },
		],
	},

	// ── Send / Schedule options ──────────────────────────────────────────────
	{
		displayName: 'Send Options',
		name: 'sendOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: { ...showOnlyForCampaign, operation: ['send'] },
		},
		options: [
			{
				displayName: 'Scheduled At',
				name: 'scheduled_at',
				type: 'string',
				default: '',
				placeholder: '2026-12-25T10:00:00Z',
				description: 'Future send time (ISO 8601 or natural language). Leave empty to send immediately.',
			},
			{
				displayName: 'Send Options (JSON)',
				name: 'sendOptionsJson',
				type: 'json',
				default: '{}',
				description: 'Strategy options such as {"per_hour":1000}, {"local_time":"2026-12-25T09:00","timezone":"UTC"}, or {"window_hours":24}',
			},
			{
				displayName: 'Send Strategy',
				name: 'send_strategy',
				type: 'options',
				default: 'immediate',
				options: [
					{ name: 'Immediate', value: 'immediate' },
					{ name: 'Recipient Local Time', value: 'local_time' },
					{ name: 'Smart Time (Best Engagement Hour)', value: 'smart_time' },
					{ name: 'Throttled', value: 'throttled' },
				],
			},
		],
	},

	// ── Get Many ─────────────────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForCampaign, operation: ['getMany'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForCampaign, operation: ['getMany'], returnAll: [false] } },
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { ...showOnlyForCampaign, operation: ['getMany'] } },
		options: [
			{ displayName: 'Search', name: 'search', type: 'string', default: '' },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'all',
				options: [
					{ name: 'All', value: 'all' },
					{ name: 'Archived', value: 'archived' },
					{ name: 'Draft', value: 'draft' },
					{ name: 'Scheduled', value: 'scheduled' },
					{ name: 'Sending', value: 'sending' },
					{ name: 'Sent', value: 'sent' },
				],
			},
		],
	},
];

function buildCampaignBody(
	context: IExecuteFunctions,
	itemIndex: number,
	fields: IDataObject,
): IDataObject {
	const { recipientsJson, tags, ...rest } = fields;
	const body: IDataObject = { ...rest };
	const parsedTags = parseCommaList(tags as string | undefined);
	if (parsedTags.length > 0) body.tags = parsedTags;
	if (recipientsJson) {
		const recipients = parseJsonParameter<IDataObject[]>(context, recipientsJson, 'Recipients', itemIndex);
		if (Array.isArray(recipients) && recipients.length > 0) body.recipients = recipients;
	}
	return cleanObject(body);
}

export async function executeCampaign(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const name = this.getNodeParameter('name', itemIndex) as string;
		const fields = this.getNodeParameter('campaignFields', itemIndex, {}) as IDataObject;
		const body = { ...buildCampaignBody(this, itemIndex, fields), name };
		return emailitApiRequest.call(this, { method: 'POST', endpoint: '/v2/campaigns', body });
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/campaigns',
			qs: cleanObject(filters),
			returnAll,
			limit,
		});
	}

	const rawId = extractResourceLocatorValue(this.getNodeParameter('campaignId', itemIndex));
	if (!rawId) {
		throw new NodeOperationError(this.getNode(), 'Campaign ID is required.', { itemIndex });
	}
	const campaignId = encodePathSegment(rawId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/campaigns/${campaignId}` });
	}
	if (operation === 'update') {
		const fields = this.getNodeParameter('campaignFields', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/campaigns/${campaignId}`,
			body: buildCampaignBody(this, itemIndex, fields),
		});
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/campaigns/${campaignId}` });
	}
	if (operation === 'send') {
		const opts = this.getNodeParameter('sendOptions', itemIndex, {}) as IDataObject;
		const sendOpts = parseJsonParameter<IDataObject>(this, opts.sendOptionsJson, 'Send Options', itemIndex);
		const body = cleanObject({
			scheduled_at: opts.scheduled_at,
			send_strategy: opts.send_strategy,
			send_options: sendOpts && Object.keys(sendOpts).length > 0 ? sendOpts : undefined,
		});
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/campaigns/${campaignId}/send`,
			body,
		});
	}
	if (operation === 'cancel') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/campaigns/${campaignId}/cancel` });
	}
	if (operation === 'getStats') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/campaigns/${campaignId}/stats` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported campaign operation: ${operation}`, { itemIndex });
}
