import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { EMAILIT_SYSTEM_EVENTS } from '../shared/events';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	extractResourceLocatorValue,
	parseCommaList,
	parseJsonParameter,
} from '../shared/transport';

const showOnlyForWebhook = {
	resource: ['webhook'],
};

export const webhookDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForWebhook },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a webhook', description: 'Create a webhook subscription and return its signing secret' },
			{ name: 'Delete', value: 'delete', action: 'Delete a webhook', description: 'Permanently delete a webhook' },
			{ name: 'Get', value: 'get', action: 'Get a webhook', description: 'Retrieve a webhook with its subscribed events and signing secret' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many webhooks', description: 'List webhooks in the workspace' },
			{ name: 'Reset Secret', value: 'resetSecret', action: 'Reset webhook signing secret', description: 'Rotate the HMAC signing secret of a webhook' },
			{ name: 'Retry Failed Requests', value: 'retryFailed', action: 'Retry failed webhook deliveries', description: 'Retry all permanently failed deliveries from the last 7 days' },
			{ name: 'Send Test', value: 'sendTest', action: 'Send a test webhook event', description: 'Send a sample event payload to the webhook URL' },
			{ name: 'Update', value: 'update', action: 'Update a webhook', description: 'Update a webhook URL, name, events, enabled status, or filter' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Webhook',
		name: 'webhookId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: {
				...showOnlyForWebhook,
				operation: ['get', 'update', 'delete', 'sendTest', 'resetSecret', 'retryFailed'],
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a webhook...',
				typeOptions: { searchListMethod: 'searchWebhooks', searchable: true },
			},
			{ displayName: 'By ID or Name', name: 'id', type: 'string', placeholder: 'wh_xxx' },
		],
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { ...showOnlyForWebhook, operation: ['create'] } },
	},
	{
		displayName: 'URL',
		name: 'url',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://example.com/webhooks/emailit',
		displayOptions: { show: { ...showOnlyForWebhook, operation: ['create'] } },
	},
	{
		displayName: 'Test Event Type',
		name: 'testEventType',
		type: 'string',
		required: true,
		default: 'email.delivered',
		placeholder: 'email.delivered or c:order.completed',
		displayOptions: { show: { ...showOnlyForWebhook, operation: ['sendTest'] } },
	},
	{
		displayName: 'Webhook Settings',
		name: 'webhookSettings',
		type: 'collection',
		placeholder: 'Add Setting',
		default: {},
		displayOptions: { show: { ...showOnlyForWebhook, operation: ['create', 'update'] } },
		options: [
			{ displayName: 'All System Events', name: 'all_events', type: 'boolean', default: false },
			{ displayName: 'Custom / Workspace Events (Comma-Separated)', name: 'extraEvents', type: 'string', default: '', placeholder: 'w:signup, c:purchase' },
			{ displayName: 'Enabled', name: 'enabled', type: 'boolean', default: true },
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				default: [],
				options: EMAILIT_SYSTEM_EVENTS,
			},
			{ displayName: 'Filter (JSON)', name: 'filterJson', type: 'json', default: '{}' },
			{ displayName: 'Name (Update Only)', name: 'name', type: 'string', default: '' },
			{ displayName: 'URL (Update Only)', name: 'url', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForWebhook, operation: ['getMany'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForWebhook, operation: ['getMany'], returnAll: [false] } },
	},
];

function buildWebhookBody(
	context: IExecuteFunctions,
	itemIndex: number,
	settings: IDataObject,
): IDataObject {
	const selected = Array.isArray(settings.events) ? (settings.events as string[]) : [];
	const extra = parseCommaList(settings.extraEvents as string | undefined);
	const mergedEvents = [...new Set([...selected, ...extra])];
	const filter = parseJsonParameter<IDataObject>(context, settings.filterJson, 'Filter', itemIndex);

	return cleanObject({
		name: settings.name,
		url: settings.url,
		all_events: settings.all_events,
		enabled: settings.enabled,
		events: mergedEvents.length > 0 ? mergedEvents : undefined,
		filter: filter && Object.keys(filter).length > 0 ? filter : undefined,
	});
}

export async function executeWebhook(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const name = this.getNodeParameter('name', itemIndex) as string;
		const url = this.getNodeParameter('url', itemIndex) as string;
		const settings = this.getNodeParameter('webhookSettings', itemIndex, {}) as IDataObject;
		const body = { ...buildWebhookBody(this, itemIndex, settings), name, url };
		return emailitApiRequest.call(this, { method: 'POST', endpoint: '/v2/webhooks', body });
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/webhooks', returnAll, limit });
	}

	const rawId = extractResourceLocatorValue(this.getNodeParameter('webhookId', itemIndex));
	if (!rawId) throw new NodeOperationError(this.getNode(), 'Webhook ID is required.', { itemIndex });
	const webhookId = encodePathSegment(rawId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/webhooks/${webhookId}` });
	}
	if (operation === 'update') {
		const settings = this.getNodeParameter('webhookSettings', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/webhooks/${webhookId}`,
			body: buildWebhookBody(this, itemIndex, settings),
		});
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/webhooks/${webhookId}` });
	}
	if (operation === 'sendTest') {
		const type = this.getNodeParameter('testEventType', itemIndex) as string;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/webhooks/${webhookId}/test`,
			body: { type },
		});
	}
	if (operation === 'resetSecret') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/webhooks/${webhookId}/reset-secret` });
	}
	if (operation === 'retryFailed') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/webhooks/${webhookId}/retry-failed` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported webhook operation: ${operation}`, { itemIndex });
}
