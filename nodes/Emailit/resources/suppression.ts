import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
} from '../shared/transport';

const showOnlyForSuppression = {
	resource: ['suppression'],
};

export const suppressionDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForSuppression },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a suppression', description: 'Add an email address to the suppression list' },
			{ name: 'Delete', value: 'delete', action: 'Delete a suppression', description: 'Remove an address from the suppression list' },
			{ name: 'Get', value: 'get', action: 'Get a suppression', description: 'Retrieve a suppression by ID or email address' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many suppressions', description: 'List suppressed email addresses' },
			{ name: 'Update', value: 'update', action: 'Update a suppression', description: 'Update the type, reason, or expiry of a suppression' },
		],
		default: 'create',
	},

	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'blocked@example.com',
		displayOptions: { show: { ...showOnlyForSuppression, operation: ['create'] } },
	},
	{
		displayName: 'Suppression ID or Email',
		name: 'suppressionId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'sup_xxx or blocked@example.com',
		displayOptions: { show: { ...showOnlyForSuppression, operation: ['get', 'update', 'delete'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { ...showOnlyForSuppression, operation: ['create', 'update'] } },
		options: [
			{
				displayName: 'Ignore If Already Suppressed (409)',
				name: 'ignoreConflict',
				type: 'boolean',
				default: true,
				description: 'Whether to return the existing suppression instead of failing on 409',
			},
			{
				displayName: 'Keep Until',
				name: 'keep_until',
				type: 'string',
				default: '',
				placeholder: '2027-01-01T00:00:00Z or in 30 days',
				description: 'Optional expiry timestamp or natural language duration (blank keeps forever)',
			},
			{ displayName: 'Reason', name: 'reason', type: 'string', default: '' },
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				default: 'recipient',
				options: [
					{ name: 'Bounce', value: 'bounce' },
					{ name: 'Complaint', value: 'complaint' },
					{ name: 'Recipient', value: 'recipient' },
					{ name: 'Unsubscribe', value: 'unsubscribe' },
				],
			},
		],
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForSuppression, operation: ['getMany'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForSuppression, operation: ['getMany'], returnAll: [false] } },
	},
	{
		displayName: 'Search',
		name: 'search',
		type: 'string',
		default: '',
		displayOptions: { show: { ...showOnlyForSuppression, operation: ['getMany'] } },
	},
];

export async function executeSuppression(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const email = this.getNodeParameter('email', itemIndex) as string;
		const fields = this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject;
		const ignoreConflict = fields.ignoreConflict !== false;
		const body = cleanObject({
			email,
			type: fields.type,
			reason: fields.reason,
			keep_until: fields.keep_until,
		});
		const response = await emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/suppressions',
			body,
			ignoreHttpStatusCodes: true,
			returnFullResponse: true,
		});
		const statusCode = Number(response.statusCode ?? 200);
		const resBody = (response.body ?? {}) as IDataObject;
		if (statusCode === 409 && ignoreConflict && resBody.existing) {
			return { ...(resBody.existing as IDataObject), already_suppressed: true };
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
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const search = this.getNodeParameter('search', itemIndex, '') as string;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/suppressions',
			qs: cleanObject({ search }),
			returnAll,
			limit,
		});
	}

	const suppressionId = encodePathSegment(this.getNodeParameter('suppressionId', itemIndex) as string);
	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/suppressions/${suppressionId}` });
	}
	if (operation === 'update') {
		const fields = this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject;
		const body = cleanObject({
			type: fields.type,
			reason: fields.reason,
			keep_until: fields.keep_until,
		});
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/suppressions/${suppressionId}`,
			body,
		});
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/suppressions/${suppressionId}` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported suppression operation: ${operation}`, {
		itemIndex,
	});
}
