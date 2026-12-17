import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	parseJsonParameter,
} from '../shared/transport';

const showOnlyForEvent = {
	resource: ['event'],
};

export const eventDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForEvent },
		options: [
			{ name: 'Create Definition', value: 'createDefinition', action: 'Create a workspace event definition', description: 'Define a typed workspace event (w:&lt;name&gt;)' },
			{ name: 'Delete Definition', value: 'deleteDefinition', action: 'Delete a workspace event definition', description: 'Delete a workspace event definition' },
			{ name: 'Get', value: 'get', action: 'Get an event', description: 'Retrieve a single event with its full payload' },
			{ name: 'Get Definition', value: 'getDefinition', action: 'Get a workspace event definition', description: 'Retrieve one workspace event definition' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many events', description: 'List workspace events filtered by type or scope' },
			{ name: 'Get Many Definitions', value: 'getManyDefinitions', action: 'Get many workspace event definitions', description: 'List all workspace event definitions (w:&lt;name&gt;)' },
			{ name: 'Track', value: 'track', action: 'Track a custom or workspace event', description: 'Record a custom (c:&lt;name&gt;) or workspace (w:&lt;name&gt;) event for a contact' },
			{ name: 'Track Batch', value: 'trackBatch', action: 'Track a batch of events', description: 'Record up to 100 workspace or custom events in one request' },
			{ name: 'Update Definition', value: 'updateDefinition', action: 'Update a workspace event definition', description: 'Update a workspace event definition title, description, or properties' },
		],
		default: 'track',
	},

	// ── Track Single Event ───────────────────────────────────────────────────
	{
		displayName: 'Event Type',
		name: 'eventType',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'c:order.completed or w:trial_started',
		description: 'Workspace event (w:&lt;name&gt;) or custom event (c:&lt;name&gt;). If no prefix is provided, c: is prepended automatically.',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['track'] } },
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		default: '',
		placeholder: 'jane@example.com',
		description: 'Contact email address to attribute this event to',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['track'] } },
	},
	{
		displayName: 'Contact ID',
		name: 'contactId',
		type: 'string',
		default: '',
		placeholder: 'con_xxx',
		description: 'Optional Contact ID (alternative to Email)',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['track'] } },
	},
	{
		displayName: 'Properties (JSON)',
		name: 'propertiesJson',
		type: 'json',
		default: '{}',
		description: 'JSON object of event properties',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['track'] } },
	},
	{
		displayName: 'Occurred At',
		name: 'occurredAt',
		type: 'string',
		default: '',
		placeholder: '2026-12-13T18:00:00Z',
		description: 'Optional ISO 8601 timestamp when the event happened (defaults to now)',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['track'] } },
	},

	// ── Track Batch ──────────────────────────────────────────────────────────
	{
		displayName: 'Events (JSON Array)',
		name: 'eventsBatchJson',
		type: 'json',
		required: true,
		default: '[{"type":"c:signup","email":"jane@example.com","properties":{"plan":"pro"}}]',
		description: 'JSON array of up to 100 event objects',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['trackBatch'] } },
	},

	// ── Get Single Event ─────────────────────────────────────────────────────
	{
		displayName: 'Event ID',
		name: 'eventId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'evt_xxx',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['get'] } },
	},

	// ── Workspace Event Definition CRUD ──────────────────────────────────────
	{
		displayName: 'Definition ID or Name',
		name: 'definitionId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'etp_xxx or trial_started',
		displayOptions: {
			show: { ...showOnlyForEvent, operation: ['getDefinition', 'updateDefinition', 'deleteDefinition'] },
		},
	},
	{
		displayName: 'Event Name',
		name: 'definitionName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'trial_started',
		description: 'Event name without the w: prefix',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['createDefinition'] } },
	},
	{
		displayName: 'Definition Fields',
		name: 'definitionFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { ...showOnlyForEvent, operation: ['createDefinition', 'updateDefinition'] },
		},
		options: [
			{ displayName: 'Description', name: 'description', type: 'string', default: '' },
			{ displayName: 'Name (Update Only)', name: 'name', type: 'string', default: '' },
			{
				displayName: 'Properties Schema (JSON)',
				name: 'propertiesSchemaJson',
				type: 'json',
				default: '[]',
				description: 'Array of property definitions: [{"name":"amount","type":"number","required":true}]',
			},
			{ displayName: 'Title', name: 'title', type: 'string', default: '' },
		],
	},

	// ── Pagination & Filters ─────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['getMany', 'getManyDefinitions'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: { ...showOnlyForEvent, operation: ['getMany', 'getManyDefinitions'], returnAll: [false] },
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { ...showOnlyForEvent, operation: ['getMany'] } },
		options: [
			{ displayName: 'Include Data', name: 'include_data', type: 'boolean', default: true },
			{
				displayName: 'Scope',
				name: 'scope',
				type: 'options',
				default: 'system',
				options: [
					{ name: 'Custom (c:)', value: 'custom' },
					{ name: 'System', value: 'system' },
					{ name: 'Workspace (w:)', value: 'workspace' },
				],
			},
			{ displayName: 'Type (Comma-Separated)', name: 'type', type: 'string', default: '', placeholder: 'email.bounced,email.complained' },
		],
	},
	{
		displayName: 'Search',
		name: 'definitionSearch',
		type: 'string',
		default: '',
		displayOptions: { show: { ...showOnlyForEvent, operation: ['getManyDefinitions'] } },
	},
];

function normalizeCustomEventType(raw: string): string {
	const trimmed = raw.trim();
	if (trimmed.startsWith('w:') || trimmed.startsWith('c:')) {
		return trimmed;
	}
	return `c:${trimmed}`;
}

export async function executeEvent(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'track') {
		const rawType = this.getNodeParameter('eventType', itemIndex) as string;
		const email = this.getNodeParameter('email', itemIndex, '') as string;
		const contactId = this.getNodeParameter('contactId', itemIndex, '') as string;
		const occurredAt = this.getNodeParameter('occurredAt', itemIndex, '') as string;
		const properties = parseJsonParameter<IDataObject>(
			this,
			this.getNodeParameter('propertiesJson', itemIndex, '{}'),
			'Properties',
			itemIndex,
		);
		const body = cleanObject({
			type: normalizeCustomEventType(rawType),
			email,
			contact_id: contactId,
			occurred_at: occurredAt,
			properties: properties && Object.keys(properties).length > 0 ? properties : undefined,
		});
		return emailitApiRequest.call(this, { method: 'POST', endpoint: '/v2/events', body });
	}
	if (operation === 'trackBatch') {
		const events = parseJsonParameter<IDataObject[]>(
			this,
			this.getNodeParameter('eventsBatchJson', itemIndex),
			'Events',
			itemIndex,
		);
		if (!Array.isArray(events) || events.length === 0) {
			throw new NodeOperationError(this.getNode(), 'Events must be a non-empty JSON array.', { itemIndex });
		}
		const normalized = events.map((entry) => ({
			...entry,
			...(typeof entry.type === 'string' ? { type: normalizeCustomEventType(entry.type) } : {}),
		}));
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/events/batch',
			body: { events: normalized },
		});
	}
	if (operation === 'get') {
		const eventId = encodePathSegment(this.getNodeParameter('eventId', itemIndex) as string);
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/events/${eventId}` });
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		const qs = cleanObject({
			type: filters.type,
			scope: filters.scope,
			include_data: filters.include_data !== undefined ? String(filters.include_data) : 'true',
		});
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/events',
			qs,
			returnAll,
			limit,
		});
	}
	if (operation === 'getManyDefinitions') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const search = this.getNodeParameter('definitionSearch', itemIndex, '') as string;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/workspace/events',
			qs: cleanObject({ search }),
			returnAll,
			limit,
			maxPageSize: 250,
		});
	}
	if (operation === 'createDefinition') {
		const name = this.getNodeParameter('definitionName', itemIndex) as string;
		const fields = this.getNodeParameter('definitionFields', itemIndex, {}) as IDataObject;
		const properties = parseJsonParameter<IDataObject[]>(
			this,
			fields.propertiesSchemaJson,
			'Properties Schema',
			itemIndex,
		);
		const body = cleanObject({
			name,
			title: fields.title,
			description: fields.description,
			properties: Array.isArray(properties) && properties.length > 0 ? properties : undefined,
		});
		return emailitApiRequest.call(this, { method: 'POST', endpoint: '/v2/workspace/events', body });
	}

	const defId = encodePathSegment(this.getNodeParameter('definitionId', itemIndex) as string);
	if (operation === 'getDefinition') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/workspace/events/${defId}` });
	}
	if (operation === 'updateDefinition') {
		const fields = this.getNodeParameter('definitionFields', itemIndex, {}) as IDataObject;
		const properties = parseJsonParameter<IDataObject[]>(
			this,
			fields.propertiesSchemaJson,
			'Properties Schema',
			itemIndex,
		);
		const body = cleanObject({
			name: fields.name,
			title: fields.title,
			description: fields.description,
			properties: Array.isArray(properties) && properties.length > 0 ? properties : undefined,
		});
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/workspace/events/${defId}`, body });
	}
	if (operation === 'deleteDefinition') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/workspace/events/${defId}` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported event operation: ${operation}`, { itemIndex });
}
