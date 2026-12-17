import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { cleanObject, emailitApiRequest, encodePathSegment } from '../shared/transport';

const showOnlyForGlobalValue = {
	resource: ['globalValue'],
};

export const globalValueDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForGlobalValue },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a global value', description: 'Create a workspace global value usable as {{global.&lt;key&gt;}}' },
			{ name: 'Delete', value: 'delete', action: 'Delete a global value', description: 'Delete a global value' },
			{ name: 'Get', value: 'get', action: 'Get a global value', description: 'Retrieve a global value by ID or key' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many global values', description: 'List all workspace global values' },
			{ name: 'Update', value: 'update', action: 'Update a global value', description: 'Update a global value' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Key',
		name: 'key',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'webinar_date',
		description: 'Lowercase letters, digits, and underscores starting with a letter',
		displayOptions: { show: { ...showOnlyForGlobalValue, operation: ['create'] } },
	},
	{
		displayName: 'Global Value ID or Key',
		name: 'valueId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'gv_xxx or webinar_date',
		displayOptions: { show: { ...showOnlyForGlobalValue, operation: ['get', 'update', 'delete'] } },
	},
	{
		displayName: 'Value Fields',
		name: 'valueFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { ...showOnlyForGlobalValue, operation: ['create', 'update'] } },
		options: [
			{ displayName: 'Description', name: 'description', type: 'string', default: '' },
			{ displayName: 'Display Name', name: 'name', type: 'string', default: '' },
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				default: 'text',
				options: [
					{ name: 'Boolean', value: 'boolean' },
					{ name: 'Date', value: 'date' },
					{ name: 'Date & Time', value: 'datetime' },
					{ name: 'Number', value: 'number' },
					{ name: 'Text', value: 'text' },
					{ name: 'URL', value: 'url' },
				],
			},
			{ displayName: 'Value', name: 'value', type: 'string', default: '' },
		],
	},
];

export async function executeGlobalValue(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'getMany') {
		const res = await emailitApiRequest.call(this, { method: 'GET', endpoint: '/v2/global-values' });
		return Array.isArray(res.data) ? (res.data as IDataObject[]) : res;
	}
	if (operation === 'create') {
		const key = this.getNodeParameter('key', itemIndex) as string;
		const fields = this.getNodeParameter('valueFields', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/global-values',
			body: cleanObject({ ...fields, key }),
		});
	}

	const id = encodePathSegment(this.getNodeParameter('valueId', itemIndex) as string);
	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/global-values/${id}` });
	}
	if (operation === 'update') {
		const fields = this.getNodeParameter('valueFields', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/global-values/${id}`,
			body: cleanObject(fields),
		});
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/global-values/${id}` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported global value operation: ${operation}`, {
		itemIndex,
	});
}
