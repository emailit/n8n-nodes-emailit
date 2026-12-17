import type { IDataObject, IExecuteFunctions, IHttpRequestMethods, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	emailitApiRequest,
	normalizeRelativeV2Path,
	parseJsonParameter,
} from '../shared/transport';

const showOnlyForCustomApi = {
	resource: ['customApi'],
};

export const customApiDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForCustomApi },
		options: [
			{
				name: 'Make an API Call',
				value: 'request',
				action: 'Make a custom emailit api call',
				description: 'Send an authenticated request to any Emailit /v2 endpoint',
			},
		],
		default: 'request',
	},
	{
		displayName: 'HTTP Method',
		name: 'httpMethod',
		type: 'options',
		required: true,
		default: 'GET',
		options: [
			{ name: 'DELETE', value: 'DELETE' },
			{ name: 'GET', value: 'GET' },
			{ name: 'PATCH', value: 'PATCH' },
			{ name: 'POST', value: 'POST' },
			{ name: 'PUT', value: 'PUT' },
		],
		displayOptions: { show: showOnlyForCustomApi },
	},
	{
		displayName: 'Endpoint Path',
		name: 'endpointPath',
		type: 'string',
		required: true,
		default: '/v2/emails',
		placeholder: '/v2/emails',
		description: 'Relative Emailit v2 API path (must not include scheme or host)',
		displayOptions: { show: showOnlyForCustomApi },
	},
	{
		displayName: 'Query Parameters (JSON)',
		name: 'queryJson',
		type: 'json',
		default: '{}',
		displayOptions: { show: showOnlyForCustomApi },
	},
	{
		displayName: 'Request Body (JSON)',
		name: 'bodyJson',
		type: 'json',
		default: '{}',
		displayOptions: {
			show: {
				...showOnlyForCustomApi,
				httpMethod: ['POST', 'PUT', 'PATCH', 'DELETE'],
			},
		},
	},
	{
		displayName: 'Extra Headers (JSON)',
		name: 'headersJson',
		type: 'json',
		default: '{}',
		displayOptions: { show: showOnlyForCustomApi },
	},
];

export async function executeCustomApi(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject> {
	if (operation !== 'request') {
		throw new NodeOperationError(this.getNode(), `Unsupported custom API operation: ${operation}`, {
			itemIndex,
		});
	}

	const method = this.getNodeParameter('httpMethod', itemIndex) as IHttpRequestMethods;
	const rawPath = this.getNodeParameter('endpointPath', itemIndex) as string;
	let endpoint: string;
	try {
		endpoint = normalizeRelativeV2Path(rawPath);
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message, { itemIndex });
	}

	const qs = parseJsonParameter<IDataObject>(
		this,
		this.getNodeParameter('queryJson', itemIndex, '{}'),
		'Query Parameters',
		itemIndex,
	);
	const headers = parseJsonParameter<IDataObject>(
		this,
		this.getNodeParameter('headersJson', itemIndex, '{}'),
		'Extra Headers',
		itemIndex,
	);
	const body =
		method === 'GET'
			? undefined
			: parseJsonParameter<IDataObject>(
					this,
					this.getNodeParameter('bodyJson', itemIndex, '{}'),
					'Request Body',
					itemIndex,
				);

	return emailitApiRequest.call(this, {
		method,
		endpoint,
		qs: qs && Object.keys(qs).length > 0 ? qs : undefined,
		headers: headers && Object.keys(headers).length > 0 ? headers : undefined,
		body: body && Object.keys(body).length > 0 ? body : undefined,
	});
}
