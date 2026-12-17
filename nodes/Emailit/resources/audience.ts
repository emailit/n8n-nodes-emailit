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

const showOnlyForAudience = {
	resource: ['audience'],
};

export const audienceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForAudience },
		options: [
			{ name: 'Add or Update Subscriber', value: 'addSubscriber', action: 'Add or update an audience subscriber', description: 'Subscribe an email address to an audience (creates or updates contact)' },
			{ name: 'Bulk Update Subscribers', value: 'bulkSubscribers', action: 'Bulk update audience subscribers', description: 'Subscribe, unsubscribe, or delete many subscribers in an audience' },
			{ name: 'Create', value: 'create', action: 'Create an audience', description: 'Create a new mailing list audience' },
			{ name: 'Delete', value: 'delete', action: 'Delete an audience', description: 'Permanently delete an audience (contacts are kept)' },
			{ name: 'Get', value: 'get', action: 'Get an audience', description: 'Retrieve an audience with counts and settings' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many audiences', description: 'List audiences in the workspace' },
			{ name: 'Get Many Subscribers', value: 'getManySubscribers', action: 'Get many audience subscribers', description: 'List subscribers of an audience' },
			{ name: 'Get Subscriber', value: 'getSubscriber', action: 'Get an audience subscriber', description: 'Retrieve a subscriber by subscriber ID or email' },
			{ name: 'Merge', value: 'merge', action: 'Merge audiences', description: 'Merge other audiences into a target audience' },
			{ name: 'Remove Subscriber', value: 'removeSubscriber', action: 'Remove an audience subscriber', description: 'Remove a subscriber from an audience (contact is kept)' },
			{ name: 'Update', value: 'update', action: 'Update an audience', description: 'Update an audience name or settings' },
			{ name: 'Update Subscriber', value: 'updateSubscriber', action: 'Update an audience subscriber', description: 'Update subscriber details or subscribed status' },
		],
		default: 'addSubscriber',
	},

	// ── Audience Locator ─────────────────────────────────────────────────────
	{
		displayName: 'Audience',
		name: 'audienceId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: {
				...showOnlyForAudience,
				operation: [
					'get',
					'update',
					'delete',
					'merge',
					'addSubscriber',
					'getSubscriber',
					'getManySubscribers',
					'updateSubscriber',
					'removeSubscriber',
					'bulkSubscribers',
				],
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select an audience...',
				typeOptions: {
					searchListMethod: 'searchAudiences',
					searchable: true,
				},
			},
			{
				displayName: 'By ID or Name',
				name: 'id',
				type: 'string',
				placeholder: 'aud_xxx',
			},
		],
	},

	// ── Audience Create / Update ─────────────────────────────────────────────
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['create'] },
		},
	},
	{
		displayName: 'Audience Settings',
		name: 'audienceSettings',
		type: 'collection',
		placeholder: 'Add Setting',
		default: {},
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['create', 'update'] },
		},
		options: [
			{ displayName: 'Archived', name: 'archived', type: 'boolean', default: false },
			{ displayName: 'Name', name: 'name', type: 'string', default: '', description: 'New audience name (for Update)' },
			{ displayName: 'Public Description', name: 'public_description', type: 'string', default: '' },
			{ displayName: 'Public Name', name: 'public_name', type: 'string', default: '' },
			{
				displayName: 'Visibility',
				name: 'visibility',
				type: 'options',
				default: 'private',
				options: [
					{ name: 'Private', value: 'private' },
					{ name: 'Public', value: 'public' },
				],
			},
		],
	},

	// ── Merge Audiences ──────────────────────────────────────────────────────
	{
		displayName: 'Source Audience IDs',
		name: 'sourceIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'aud_1, aud_2',
		description: 'Comma-separated audience IDs to merge into the target audience',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['merge'] },
		},
	},
	{
		displayName: 'Delete Source Audiences',
		name: 'deleteSources',
		type: 'boolean',
		default: false,
		description: 'Whether to delete the merged source audiences afterwards',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['merge'] },
		},
	},

	// ── Subscriber fields ────────────────────────────────────────────────────
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'subscriber@example.com',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['addSubscriber'] },
		},
	},
	{
		displayName: 'Subscriber ID or Email',
		name: 'subscriberId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'sub_xxx or subscriber@example.com',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['getSubscriber', 'updateSubscriber', 'removeSubscriber'] },
		},
	},
	{
		displayName: 'Subscriber Fields',
		name: 'subscriberFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['addSubscriber', 'updateSubscriber'] },
		},
		options: [
			{ displayName: 'Custom Fields (JSON)', name: 'customFieldsJson', type: 'json', default: '{}' },
			{
				displayName: 'Double Opt-In',
				name: 'double_opt_in',
				type: 'boolean',
				default: false,
				description: 'Whether to send a double opt-in confirmation email (requires double opt-in enabled on the audience)',
			},
			{ displayName: 'First Name', name: 'first_name', type: 'string', default: '' },
			{
				displayName: 'Ignore Already Subscribed (409)',
				name: 'ignoreConflict',
				type: 'boolean',
				default: true,
				description: 'Whether to return the existing updated subscriber cleanly if already subscribed',
			},
			{ displayName: 'Last Name', name: 'last_name', type: 'string', default: '' },
			{
				displayName: 'Send Confirmation Email',
				name: 'send_confirmation_email',
				type: 'boolean',
				default: false,
				description: 'Whether to send the audience confirmation email when enabled',
			},
			{
				displayName: 'Subscribed',
				name: 'subscribed',
				type: 'boolean',
				default: true,
				description: 'Whether the subscriber is subscribed (for Update Subscriber)',
			},
		],
	},

	// ── Bulk Subscribers ─────────────────────────────────────────────────────
	{
		displayName: 'Action',
		name: 'bulkSubAction',
		type: 'options',
		required: true,
		default: 'unsubscribe',
		options: [
			{ name: 'Delete (Remove From Audience)', value: 'delete' },
			{ name: 'Subscribe', value: 'subscribe' },
			{ name: 'Unsubscribe', value: 'unsubscribe' },
		],
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['bulkSubscribers'] },
		},
	},
	{
		displayName: 'Subscriber IDs',
		name: 'bulkSubIds',
		type: 'string',
		default: '',
		placeholder: 'sub_1, sub_2',
		description: 'Comma-separated subscriber IDs (leave empty if using All Matching)',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['bulkSubscribers'] },
		},
	},
	{
		displayName: 'Apply to All Matching',
		name: 'allMatching',
		type: 'boolean',
		default: false,
		description: 'Whether to apply the bulk action to every subscriber matching the filters',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['bulkSubscribers'] },
		},
	},

	// ── Pagination & Filters ─────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['getMany', 'getManySubscribers'] },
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
				...showOnlyForAudience,
				operation: ['getMany', 'getManySubscribers'],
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
			show: { ...showOnlyForAudience, operation: ['getMany'] },
		},
		options: [
			{
				displayName: 'Archived',
				name: 'archived',
				type: 'options',
				default: 'false',
				options: [
					{ name: 'All', value: 'all' },
					{ name: 'Archived Only', value: 'true' },
					{ name: 'Active Only', value: 'false' },
				],
			},
			{ displayName: 'Search', name: 'search', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Subscriber Filters',
		name: 'subscriberFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: { ...showOnlyForAudience, operation: ['getManySubscribers', 'bulkSubscribers'] },
		},
		options: [
			{
				displayName: 'Engagement',
				name: 'engagement',
				type: 'options',
				default: 'engaged',
				options: [
					{ name: 'Engaged', value: 'engaged' },
					{ name: 'Unengaged', value: 'unengaged' },
				],
			},
			{ displayName: 'Search', name: 'search', type: 'string', default: '' },
			{ displayName: 'Subscribed', name: 'subscribed', type: 'boolean', default: true },
		],
	},
];

export async function executeAudience(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const name = this.getNodeParameter('name', itemIndex) as string;
		const settings = this.getNodeParameter('audienceSettings', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/audiences',
			body: cleanObject({ ...settings, name }),
		});
	}

	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/audiences',
			qs: cleanObject(filters),
			returnAll,
			limit,
		});
	}

	const rawAudienceId = extractResourceLocatorValue(this.getNodeParameter('audienceId', itemIndex));
	if (!rawAudienceId) {
		throw new NodeOperationError(this.getNode(), 'Audience ID is required.', { itemIndex });
	}
	const audienceId = encodePathSegment(rawAudienceId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/audiences/${audienceId}` });
	}
	if (operation === 'update') {
		const settings = this.getNodeParameter('audienceSettings', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/audiences/${audienceId}`,
			body: cleanObject(settings),
		});
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/audiences/${audienceId}` });
	}
	if (operation === 'merge') {
		const sourceIds = parseCommaList(this.getNodeParameter('sourceIds', itemIndex) as string);
		const deleteSources = this.getNodeParameter('deleteSources', itemIndex) as boolean;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/audiences/${audienceId}/merge`,
			body: { source_ids: sourceIds, delete_sources: deleteSources },
		});
	}
	if (operation === 'getManySubscribers') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('subscriberFilters', itemIndex, {}) as IDataObject;
		const qs = cleanObject({
			search: filters.search,
			engagement: filters.engagement,
			subscribed: filters.subscribed !== undefined ? String(filters.subscribed) : undefined,
		});
		return emailitApiRequestAllItems.call(this, {
			endpoint: `/v2/audiences/${audienceId}/subscribers`,
			qs,
			returnAll,
			limit,
		});
	}
	if (operation === 'addSubscriber') {
		const email = this.getNodeParameter('email', itemIndex) as string;
		const fields = this.getNodeParameter('subscriberFields', itemIndex, {}) as IDataObject;
		const ignoreConflict = fields.ignoreConflict !== false;
		const customFields = parseJsonParameter<IDataObject>(
			this,
			fields.customFieldsJson,
			'Custom Fields',
			itemIndex,
		);
		const body = cleanObject({
			email,
			first_name: fields.first_name,
			last_name: fields.last_name,
			custom_fields: customFields && Object.keys(customFields).length > 0 ? customFields : undefined,
			double_opt_in: fields.double_opt_in,
			send_confirmation_email: fields.send_confirmation_email,
		});

		const response = await emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/audiences/${audienceId}/subscribers`,
			body,
			ignoreHttpStatusCodes: true,
			returnFullResponse: true,
		});
		const statusCode = Number(response.statusCode ?? 200);
		const resBody = (response.body ?? {}) as IDataObject;

		if (statusCode === 409 && ignoreConflict && resBody.existing) {
			return { ...(resBody.existing as IDataObject), already_subscribed: true };
		}
		if (statusCode >= 400) {
			throw new NodeOperationError(
				this.getNode(),
				`Emailit API error (${statusCode}): ${String(resBody.error || resBody.message || 'Request failed')}`,
				{ itemIndex },
			);
		}
		return resBody;
	}
	if (operation === 'bulkSubscribers') {
		const action = this.getNodeParameter('bulkSubAction', itemIndex) as string;
		const ids = parseCommaList(this.getNodeParameter('bulkSubIds', itemIndex, '') as string);
		const allMatching = this.getNodeParameter('allMatching', itemIndex) as boolean;
		const filters = this.getNodeParameter('subscriberFilters', itemIndex, {}) as IDataObject;
		const body = cleanObject({
			action,
			ids: ids.length > 0 ? ids : undefined,
			all_matching: allMatching || undefined,
			engagement: filters.engagement,
			subscribed: filters.subscribed,
			search: filters.search,
		});
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/audiences/${audienceId}/subscribers/bulk`,
			body,
		});
	}

	const subscriberId = encodePathSegment(this.getNodeParameter('subscriberId', itemIndex) as string);
	if (operation === 'getSubscriber') {
		return emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/audiences/${audienceId}/subscribers/${subscriberId}`,
		});
	}
	if (operation === 'updateSubscriber') {
		const fields = this.getNodeParameter('subscriberFields', itemIndex, {}) as IDataObject;
		const customFields = parseJsonParameter<IDataObject>(
			this,
			fields.customFieldsJson,
			'Custom Fields',
			itemIndex,
		);
		const body = cleanObject({
			first_name: fields.first_name,
			last_name: fields.last_name,
			custom_fields: customFields && Object.keys(customFields).length > 0 ? customFields : undefined,
			subscribed: fields.subscribed,
		});
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/audiences/${audienceId}/subscribers/${subscriberId}`,
			body,
		});
	}
	if (operation === 'removeSubscriber') {
		return emailitApiRequest.call(this, {
			method: 'DELETE',
			endpoint: `/v2/audiences/${audienceId}/subscribers/${subscriberId}`,
		});
	}

	throw new NodeOperationError(this.getNode(), `Unsupported audience operation: ${operation}`, { itemIndex });
}
