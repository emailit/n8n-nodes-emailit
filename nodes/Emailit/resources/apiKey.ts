import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
} from '../shared/transport';

const showOnlyForApiKey = {
	resource: ['apiKey'],
};

export const apiKeyDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForApiKey },
		options: [
			{ name: 'Create', value: 'create', action: 'Create an API key', description: 'Create a workspace API key' },
			{ name: 'Delete', value: 'delete', action: 'Delete an API key', description: 'Revoke and permanently delete an API key' },
			{ name: 'Get', value: 'get', action: 'Get an API key', description: 'Retrieve API key metadata (without secret)' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many API keys', description: 'List workspace API keys' },
			{ name: 'Regenerate', value: 'regenerate', action: 'Regenerate an API key', description: 'Issue a new secret for an API key and invalidate the old one' },
			{ name: 'Update', value: 'update', action: 'Rename an API key', description: 'Rename an API key' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Key ID',
		name: 'keyId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { ...showOnlyForApiKey, operation: ['get', 'update', 'delete', 'regenerate'] } },
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { ...showOnlyForApiKey, operation: ['create', 'update'] } },
	},
	{
		displayName: 'Scope',
		name: 'scope',
		type: 'options',
		default: 'full',
		options: [
			{ name: 'Events', value: 'events' },
			{ name: 'Full Access', value: 'full' },
			{ name: 'Sending Only', value: 'sending' },
		],
		displayOptions: { show: { ...showOnlyForApiKey, operation: ['create'] } },
	},
	{
		displayName: 'Sending Domain ID',
		name: 'sendingDomainId',
		type: 'string',
		default: '',
		description: 'Optional domain ID to restrict a sending-scope key to one domain',
		displayOptions: { show: { ...showOnlyForApiKey, operation: ['create'] } },
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForApiKey, operation: ['getMany'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForApiKey, operation: ['getMany'], returnAll: [false] } },
	},
];

export async function executeApiKey(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const name = this.getNodeParameter('name', itemIndex) as string;
		const scope = this.getNodeParameter('scope', itemIndex) as string;
		const sendingDomainId = this.getNodeParameter('sendingDomainId', itemIndex, '') as string;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/api-keys',
			body: cleanObject({ name, scope, sending_domain_id: sendingDomainId }),
		});
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/api-keys', returnAll, limit });
	}

	const id = encodePathSegment(this.getNodeParameter('keyId', itemIndex) as string);
	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/api-keys/${id}` });
	}
	if (operation === 'update') {
		const name = this.getNodeParameter('name', itemIndex) as string;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/api-keys/${id}`,
			body: { name },
		});
	}
	if (operation === 'regenerate') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/api-keys/${id}/regenerate` });
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/api-keys/${id}` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported API key operation: ${operation}`, { itemIndex });
}
