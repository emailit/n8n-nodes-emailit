import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	parseCommaList,
	parseJsonParameter,
} from '../shared/transport';

const showOnlyForContact = {
	resource: ['contact'],
};

export const contactDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForContact },
		options: [
			{ name: 'Add Tags', value: 'addTags', action: 'Add tags to a contact', description: 'Add one or more tags to a contact' },
			{ name: 'Bulk Action', value: 'bulk', action: 'Run bulk action on contacts', description: 'Add/remove audience, unsubscribe, resubscribe, or delete up to 100 contacts' },
			{ name: 'Create', value: 'create', action: 'Create a contact', description: 'Create a new contact' },
			{ name: 'Create or Update', value: 'upsert', action: 'Create or update a contact', description: 'Create a new record, or update the current one if it already exists (upsert)' },
			{ name: 'Delete', value: 'delete', action: 'Delete a contact', description: 'Permanently delete a contact by ID or email' },
			{ name: 'Get', value: 'get', action: 'Get a contact', description: 'Retrieve a contact by ID or email address' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many contacts', description: 'List contacts with search, audience, tag, and score filters' },
			{ name: 'List Tags', value: 'listTags', action: 'List contact tags', description: 'List all tags used in the workspace with contact counts' },
			{ name: 'Remove Tags', value: 'removeTags', action: 'Remove tags from a contact', description: 'Remove one or more tags from a contact' },
			{ name: 'Update', value: 'update', action: 'Update a contact', description: 'Update contact fields, custom fields, tags, score, or subscription status' },
			{ name: 'Update Score', value: 'updateScore', action: 'Update contact lead score', description: 'Add to, subtract from, or set a contact lead score' },
		],
		default: 'upsert',
	},

	// ── Create / Upsert email ────────────────────────────────────────────────
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'jane@example.com',
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['create', 'upsert'] },
		},
	},
	{
		displayName: 'Contact ID or Email',
		name: 'contactId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'con_xxx or jane@example.com',
		description: 'Contact ID (con_xxx) or email address',
		displayOptions: {
			show: {
				...showOnlyForContact,
				operation: ['get', 'update', 'delete', 'addTags', 'removeTags', 'updateScore'],
			},
		},
	},
	{
		displayName: 'Contact Fields',
		name: 'contactFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['create', 'upsert', 'update'] },
		},
		options: [
			{
				displayName: 'Add Tags (Update Only)',
				name: 'add_tags',
				type: 'string',
				default: '',
				description: 'Comma-separated tags to add without replacing existing tags',
			},
			{
				displayName: 'Audience Names or IDs',
				name: 'audiences',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getAudiences' },
				default: [],
				description: 'Audiences to subscribe the contact to. Choose from the list, or specify IDs using an expression. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Custom Fields (JSON)',
				name: 'customFieldsJson',
				type: 'json',
				default: '{}',
				description: 'JSON object of custom field key-value pairs',
			},
			{
				displayName: 'Email (New Address on Update)',
				name: 'newEmail',
				type: 'string',
				default: '',
				description: 'Change the contact email address when updating',
			},
			{
				displayName: 'First Name',
				name: 'first_name',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Last Name',
				name: 'last_name',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Lead Score',
				name: 'score',
				type: 'number',
				default: 0,
				description: 'Set the contact lead score (integer)',
			},
			{
				displayName: 'Remove Tags (Update Only)',
				name: 'remove_tags',
				type: 'string',
				default: '',
				description: 'Comma-separated tags to remove',
			},
			{
				displayName: 'Tags (Comma-Separated)',
				name: 'tags',
				type: 'string',
				default: '',
				description: 'Comma-separated tags (replaces existing tags on update)',
			},
			{
				displayName: 'Unsubscribed',
				name: 'unsubscribed',
				type: 'boolean',
				default: false,
				description: 'Whether the contact is globally unsubscribed from marketing emails',
			},
		],
	},

	// ── Add / Remove Tags ────────────────────────────────────────────────────
	{
		displayName: 'Tags',
		name: 'tags',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'vip, customer, trial',
		description: 'Comma-separated tag names (stored lowercase, max 50)',
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['addTags', 'removeTags'] },
		},
	},

	// ── Update Score ─────────────────────────────────────────────────────────
	{
		displayName: 'Score Operation',
		name: 'scoreOperation',
		type: 'options',
		default: 'add',
		options: [
			{ name: 'Add', value: 'add' },
			{ name: 'Set', value: 'set' },
			{ name: 'Subtract', value: 'subtract' },
		],
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['updateScore'] },
		},
	},
	{
		displayName: 'Score Value',
		name: 'scoreValue',
		type: 'number',
		required: true,
		default: 10,
		description: 'Integer amount to add, subtract, or set',
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['updateScore'] },
		},
	},

	// ── Bulk Action ──────────────────────────────────────────────────────────
	{
		displayName: 'Bulk Action',
		name: 'bulkAction',
		type: 'options',
		required: true,
		default: 'add_to_audience',
		options: [
			{ name: 'Add to Audience', value: 'add_to_audience' },
			{ name: 'Delete', value: 'delete' },
			{ name: 'Remove From Audience', value: 'remove_from_audience' },
			{ name: 'Resubscribe', value: 'resubscribe' },
			{ name: 'Unsubscribe', value: 'unsubscribe' },
		],
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['bulk'] },
		},
	},
	{
		displayName: 'Contact IDs',
		name: 'bulkIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'con_1, con_2',
		description: 'Comma-separated contact IDs (up to 100)',
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['bulk'] },
		},
	},
	{
		displayName: 'Audience ID',
		name: 'bulkAudienceId',
		type: 'string',
		default: '',
		placeholder: 'aud_xxx',
		description: 'Required when Bulk Action is Add to Audience or Remove from Audience',
		displayOptions: {
			show: {
				...showOnlyForContact,
				operation: ['bulk'],
				bulkAction: ['add_to_audience', 'remove_from_audience'],
			},
		},
	},

	// ── Get Many / List Tags ─────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['getMany'] },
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
			show: { ...showOnlyForContact, operation: ['getMany'], returnAll: [false] },
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['getMany'] },
		},
		options: [
			{ displayName: 'Audience ID', name: 'audience_id', type: 'string', default: '' },
			{ displayName: 'Max Score', name: 'max_score', type: 'number', default: 100 },
			{ displayName: 'Min Score', name: 'min_score', type: 'number', default: 0 },
			{ displayName: 'Search', name: 'search', type: 'string', default: '', description: 'Match email, first name, or last name' },
			{ displayName: 'Tag', name: 'tag', type: 'string', default: '', description: 'Filter by tag (comma-separate multiple for any match)' },
			{ displayName: 'Unsubscribed', name: 'unsubscribed', type: 'boolean', default: false },
		],
	},
	{
		displayName: 'Tag Search',
		name: 'tagSearch',
		type: 'string',
		default: '',
		description: 'Optional substring filter for tags',
		displayOptions: {
			show: { ...showOnlyForContact, operation: ['listTags'] },
		},
	},
];

function buildContactPayload(
	context: IExecuteFunctions,
	itemIndex: number,
	fields: IDataObject,
	isUpdate: boolean,
): IDataObject {
	const body: IDataObject = {};
	if (fields.first_name !== undefined && fields.first_name !== '') body.first_name = fields.first_name;
	if (fields.last_name !== undefined && fields.last_name !== '') body.last_name = fields.last_name;
	if (fields.unsubscribed !== undefined) body.unsubscribed = fields.unsubscribed;
	if (fields.score !== undefined && fields.score !== '') body.score = Number(fields.score);
	if (Array.isArray(fields.audiences) && fields.audiences.length > 0) {
		body.audiences = fields.audiences;
	}
	if (fields.customFieldsJson) {
		const cf = parseJsonParameter<IDataObject>(
			context,
			fields.customFieldsJson,
			'Custom Fields',
			itemIndex,
		);
		if (cf && Object.keys(cf).length > 0) body.custom_fields = cf;
	}
	const tags = parseCommaList(fields.tags as string | undefined);
	if (tags.length > 0) body.tags = tags;

	if (isUpdate) {
		if (fields.newEmail) body.email = fields.newEmail;
		const addTags = parseCommaList(fields.add_tags as string | undefined);
		if (addTags.length > 0) body.add_tags = addTags;
		const removeTags = parseCommaList(fields.remove_tags as string | undefined);
		if (removeTags.length > 0) body.remove_tags = removeTags;
	}
	return body;
}

export async function executeContact(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const email = this.getNodeParameter('email', itemIndex) as string;
		const fields = this.getNodeParameter('contactFields', itemIndex, {}) as IDataObject;
		const body = { email, ...buildContactPayload(this, itemIndex, fields, false) };
		return emailitApiRequest.call(this, { method: 'POST', endpoint: '/v2/contacts', body });
	}

	if (operation === 'upsert') {
		const email = this.getNodeParameter('email', itemIndex) as string;
		const fields = this.getNodeParameter('contactFields', itemIndex, {}) as IDataObject;
		const createBody = { email, ...buildContactPayload(this, itemIndex, fields, false) };

		const response = await emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/contacts',
			body: createBody,
			ignoreHttpStatusCodes: true,
			returnFullResponse: true,
		});

		const statusCode = Number(response.statusCode ?? 200);
		const body = (response.body ?? {}) as IDataObject;

		if (statusCode === 409) {
			const existing = body.existing as IDataObject | undefined;
			const targetId = encodePathSegment(String(existing?.id || email));
			const updateBody = buildContactPayload(this, itemIndex, fields, true);
			if (Object.keys(updateBody).length === 0 && existing) {
				return existing;
			}
			return emailitApiRequest.call(this, {
				method: 'POST',
				endpoint: `/v2/contacts/${targetId}`,
				body: Object.keys(updateBody).length > 0 ? updateBody : { email },
			});
		}

		if (statusCode >= 400) {
			throw new NodeOperationError(
				this.getNode(),
				`Emailit API error (${statusCode}): ${String(body.error || body.message || 'Request failed')}`,
				{ itemIndex },
			);
		}

		return body;
	}

	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/contacts',
			qs: cleanObject(filters),
			returnAll,
			limit,
		});
	}

	if (operation === 'listTags') {
		const search = this.getNodeParameter('tagSearch', itemIndex, '') as string;
		const res = await emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: '/v2/contacts/tags',
			qs: cleanObject({ search }),
		});
		return Array.isArray(res.data) ? (res.data as IDataObject[]) : res;
	}

	if (operation === 'bulk') {
		const action = this.getNodeParameter('bulkAction', itemIndex) as string;
		const ids = parseCommaList(this.getNodeParameter('bulkIds', itemIndex) as string);
		const audienceId =
			action === 'add_to_audience' || action === 'remove_from_audience'
				? (this.getNodeParameter('bulkAudienceId', itemIndex) as string)
				: undefined;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/contacts/bulk',
			body: cleanObject({ action, ids, audience_id: audienceId }),
		});
	}

	const contactId = encodePathSegment(this.getNodeParameter('contactId', itemIndex) as string);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/contacts/${contactId}` });
	}
	if (operation === 'update') {
		const fields = this.getNodeParameter('contactFields', itemIndex, {}) as IDataObject;
		const body = buildContactPayload(this, itemIndex, fields, true);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/contacts/${contactId}`,
			body,
		});
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/contacts/${contactId}` });
	}
	if (operation === 'addTags') {
		const tags = parseCommaList(this.getNodeParameter('tags', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/contacts/${contactId}/tags`,
			body: { tags },
		});
	}
	if (operation === 'removeTags') {
		const tags = parseCommaList(this.getNodeParameter('tags', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: 'DELETE',
			endpoint: `/v2/contacts/${contactId}/tags`,
			body: { tags },
		});
	}
	if (operation === 'updateScore') {
		const scoreOperation = this.getNodeParameter('scoreOperation', itemIndex) as string;
		const value = this.getNodeParameter('scoreValue', itemIndex) as number;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/contacts/${contactId}/score`,
			body: { operation: scoreOperation, value },
		});
	}

	throw new NodeOperationError(this.getNode(), `Unsupported contact operation: ${operation}`, { itemIndex });
}
