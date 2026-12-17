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

const showOnlyForSegment = {
	resource: ['segment'],
};

export const segmentDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForSegment },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a segment', description: 'Create a dynamic contact segment' },
			{ name: 'Delete', value: 'delete', action: 'Delete a segment', description: 'Delete a segment' },
			{ name: 'Get', value: 'get', action: 'Get a segment', description: 'Retrieve a segment with its contact counts' },
			{ name: 'Get Contacts', value: 'getContacts', action: 'List contacts in a segment', description: 'List all contacts currently matching a segment' },
			{ name: 'Get Growth', value: 'getGrowth', action: 'Get segment growth', description: 'Retrieve daily joins, leaves, and totals of a tracked segment' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many segments', description: 'List segments in the workspace' },
			{ name: 'List Fields', value: 'listFields', action: 'List segment fields', description: 'List available fields and operators for segment rules' },
			{ name: 'Preview', value: 'preview', action: 'Preview a segment', description: 'Count and sample contacts matching filter conditions without saving' },
			{ name: 'Update', value: 'update', action: 'Update a segment', description: 'Update a segment name, description, source audiences, or conditions' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Segment',
		name: 'segmentId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: { ...showOnlyForSegment, operation: ['get', 'update', 'delete', 'getContacts', 'getGrowth'] },
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a segment...',
				typeOptions: { searchListMethod: 'searchSegments', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'seg_xxx',
			},
		],
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { ...showOnlyForSegment, operation: ['create'] } },
	},
	{
		displayName: 'Segment Options',
		name: 'segmentOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { ...showOnlyForSegment, operation: ['create', 'update', 'preview'] } },
		options: [
			{ displayName: 'Audience IDs (Comma-Separated)', name: 'audience_ids', type: 'string', default: '', description: 'Leave empty to include all workspace contacts' },
			{
				displayName: 'Conditions (JSON)',
				name: 'conditionsJson',
				type: 'json',
				default: '{}',
				description: 'Segment filter rules, e.g. {"match":"all","rules":[{"field":"email_domain","operator":"equals","value":"acme.com"}]}',
			},
			{ displayName: 'Description', name: 'description', type: 'string', default: '' },
			{ displayName: 'Name (Update Only)', name: 'name', type: 'string', default: '' },
			{ displayName: 'Preview Sample Limit', name: 'previewLimit', type: 'number', default: 10 },
			{ displayName: 'Tracked (Create Only)', name: 'tracked', type: 'boolean', default: false, description: 'Whether to track joins/leaves as events for webhooks and automations' },
		],
	},
	{
		displayName: 'Days',
		name: 'days',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 365 },
		default: 30,
		displayOptions: { show: { ...showOnlyForSegment, operation: ['getGrowth'] } },
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForSegment, operation: ['getMany', 'getContacts'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForSegment, operation: ['getMany', 'getContacts'], returnAll: [false] } },
	},
	{
		displayName: 'Include Contact Counts',
		name: 'withCounts',
		type: 'boolean',
		default: false,
		displayOptions: { show: { ...showOnlyForSegment, operation: ['getMany'] } },
	},
];

export async function executeSegment(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'listFields') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: '/v2/segments/fields' });
	}
	if (operation === 'preview' || operation === 'create') {
		const opts = this.getNodeParameter('segmentOptions', itemIndex, {}) as IDataObject;
		const audienceIds = parseCommaList(opts.audience_ids as string | undefined);
		const conditions = parseJsonParameter<IDataObject>(this, opts.conditionsJson, 'Conditions', itemIndex);
		const body = cleanObject({
			...(operation === 'create' ? { name: this.getNodeParameter('name', itemIndex) as string } : {}),
			description: opts.description,
			audience_ids: audienceIds.length > 0 ? audienceIds : undefined,
			conditions: conditions && Object.keys(conditions).length > 0 ? conditions : undefined,
			tracked: operation === 'create' ? opts.tracked : undefined,
			limit: operation === 'preview' ? opts.previewLimit : undefined,
		});
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: operation === 'preview' ? '/v2/segments/preview' : '/v2/segments',
			body,
		});
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const withCounts = this.getNodeParameter('withCounts', itemIndex, false) as boolean;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/segments',
			qs: withCounts ? { with_counts: 'true' } : {},
			returnAll,
			limit,
		});
	}

	const rawId = extractResourceLocatorValue(this.getNodeParameter('segmentId', itemIndex));
	if (!rawId) throw new NodeOperationError(this.getNode(), 'Segment ID is required.', { itemIndex });
	const segmentId = encodePathSegment(rawId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/segments/${segmentId}` });
	}
	if (operation === 'update') {
		const opts = this.getNodeParameter('segmentOptions', itemIndex, {}) as IDataObject;
		const audienceIds = parseCommaList(opts.audience_ids as string | undefined);
		const conditions = parseJsonParameter<IDataObject>(this, opts.conditionsJson, 'Conditions', itemIndex);
		const body = cleanObject({
			name: opts.name,
			description: opts.description,
			audience_ids: audienceIds.length > 0 ? audienceIds : undefined,
			conditions: conditions && Object.keys(conditions).length > 0 ? conditions : undefined,
		});
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/segments/${segmentId}`, body });
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/segments/${segmentId}` });
	}
	if (operation === 'getContacts') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, {
			endpoint: `/v2/segments/${segmentId}/contacts`,
			returnAll,
			limit,
		});
	}
	if (operation === 'getGrowth') {
		const days = this.getNodeParameter('days', itemIndex, 30) as number;
		return emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/segments/${segmentId}/growth`,
			qs: { days },
		});
	}

	throw new NodeOperationError(this.getNode(), `Unsupported segment operation: ${operation}`, { itemIndex });
}
