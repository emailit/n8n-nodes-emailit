import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	extractResourceLocatorValue,
} from '../shared/transport';

const showOnlyForDomain = {
	resource: ['domain'],
};

export const domainDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForDomain },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a domain', description: 'Add a sending domain and get DNS records to publish' },
			{ name: 'Delete', value: 'delete', action: 'Delete a domain', description: 'Permanently delete a sending domain' },
			{ name: 'Get', value: 'get', action: 'Get a domain', description: 'Retrieve a domain with DNS records and verification status' },
			{ name: 'Get DMARC Stats', value: 'getDmarcStats', action: 'Get DMARC stats', description: 'Retrieve DMARC pass/fail totals and alignment rates for a domain' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many domains', description: 'List sending domains in the workspace' },
			{ name: 'List DMARC Reports', value: 'listDmarcReports', action: 'List DMARC reports', description: 'List DMARC aggregate or forensic reports for a domain' },
			{ name: 'List DMARC Sources', value: 'listDmarcSources', action: 'List DMARC sending sources', description: 'List IPs and hostnames seen in DMARC reports for a domain' },
			{ name: 'Update', value: 'update', action: 'Update a domain', description: 'Update domain tracking, inbound, outgoing, or DMARC settings' },
			{ name: 'Verify DNS', value: 'verify', action: 'Verify domain DNS records', description: 'Check DNS records immediately and update verification status' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Domain',
		name: 'domainId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: {
				...showOnlyForDomain,
				operation: ['get', 'update', 'delete', 'verify', 'getDmarcStats', 'listDmarcReports', 'listDmarcSources'],
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a domain...',
				typeOptions: { searchListMethod: 'searchDomains', searchable: true },
			},
			{ displayName: 'By ID or Domain Name', name: 'id', type: 'string', placeholder: 'dom_xxx or mail.acme.com' },
		],
	},
	{
		displayName: 'Domain Name',
		name: 'domainName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'mail.acme.com',
		displayOptions: { show: { ...showOnlyForDomain, operation: ['create'] } },
	},
	{
		displayName: 'Domain Settings',
		name: 'domainSettings',
		type: 'collection',
		placeholder: 'Add Setting',
		default: {},
		displayOptions: { show: { ...showOnlyForDomain, operation: ['create', 'update'] } },
		options: [
			{ displayName: 'Collect DMARC Reports', name: 'dmarc_reports', type: 'boolean', default: false },
			{ displayName: 'Enable Inbound', name: 'incoming', type: 'boolean', default: false },
			{ displayName: 'Enable Outgoing', name: 'outgoing', type: 'boolean', default: true },
			{ displayName: 'Inbound Key', name: 'inbound_key', type: 'string', default: '' },
			{ displayName: 'Track Clicks', name: 'track_clicks', type: 'boolean', default: false },
			{ displayName: 'Track Opens', name: 'track_loads', type: 'boolean', default: false },
			{ displayName: 'Tracking Key', name: 'tracking_key', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Date Range',
		name: 'dmarcRange',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: { ...showOnlyForDomain, operation: ['getDmarcStats', 'listDmarcReports', 'listDmarcSources'] },
		},
		options: [
			{ displayName: 'From (ISO Date)', name: 'from', type: 'string', default: '' },
			{ displayName: 'Limit', name: 'limit', type: 'number',
																																										typeOptions: {
																																											minValue: 1,
																																										},
																																										description: 'Max number of results to return', default: 50 },
			{ displayName: 'To (ISO Date)', name: 'to', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForDomain, operation: ['getMany'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForDomain, operation: ['getMany'], returnAll: [false] } },
	},
];

export async function executeDomain(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const name = this.getNodeParameter('domainName', itemIndex) as string;
		const settings = this.getNodeParameter('domainSettings', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/domains',
			body: cleanObject({ ...settings, name }),
		});
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/domains', returnAll, limit });
	}

	const rawId = extractResourceLocatorValue(this.getNodeParameter('domainId', itemIndex));
	if (!rawId) throw new NodeOperationError(this.getNode(), 'Domain ID is required.', { itemIndex });
	const domainId = encodePathSegment(rawId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/domains/${domainId}` });
	}
	if (operation === 'update') {
		const settings = this.getNodeParameter('domainSettings', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/domains/${domainId}`,
			body: cleanObject(settings),
		});
	}
	if (operation === 'verify') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/domains/${domainId}/verify` });
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/domains/${domainId}` });
	}

	const range = this.getNodeParameter('dmarcRange', itemIndex, {}) as IDataObject;
	if (operation === 'getDmarcStats') {
		return emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/domains/${domainId}/dmarc/stats`,
			qs: cleanObject(range),
		});
	}
	if (operation === 'listDmarcReports') {
		const res = await emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/domains/${domainId}/dmarc/reports`,
			qs: cleanObject(range),
		});
		return Array.isArray(res.data) ? (res.data as IDataObject[]) : res;
	}
	if (operation === 'listDmarcSources') {
		const res = await emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/domains/${domainId}/dmarc/sources`,
			qs: cleanObject(range),
		});
		return Array.isArray(res.data) ? (res.data as IDataObject[]) : res;
	}

	throw new NodeOperationError(this.getNode(), `Unsupported domain operation: ${operation}`, { itemIndex });
}
