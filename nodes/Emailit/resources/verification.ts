import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	parseCommaList,
} from '../shared/transport';

const showOnlyForVerification = {
	resource: ['emailVerification'],
};

export const verificationDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForVerification },
		options: [
			{ name: 'Create List', value: 'createList', action: 'Create a bulk email verification list', description: 'Submit up to 10,000 email addresses for full background verification' },
			{ name: 'Get List', value: 'getList', action: 'Get a verification list', description: 'Retrieve status, progress, and result counts for a verification list' },
			{ name: 'Get List Results', value: 'getListResults', action: 'Get verification list results', description: 'Retrieve per-address verification outcomes of a list' },
			{ name: 'Get Many Lists', value: 'getManyLists', action: 'Get many verification lists', description: 'List bulk email verification lists' },
			{ name: 'Verify Email', value: 'verifyEmail', action: 'Verify an email address', description: 'Check deliverability, score, risk, disposable, role, and SMTP status for one email address' },
		],
		default: 'verifyEmail',
	},

	// ── Verify Single Email ──────────────────────────────────────────────────
	{
		displayName: 'Email Address',
		name: 'email',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'check@example.com',
		displayOptions: { show: { ...showOnlyForVerification, operation: ['verifyEmail'] } },
	},
	{
		displayName: 'Mode',
		name: 'mode',
		type: 'options',
		default: 'fast',
		options: [
			{ name: 'Fast (Syntax, MX, Disposable, Role)', value: 'fast' },
			{ name: 'Full (Includes Live SMTP Mailbox Check)', value: 'full' },
		],
		displayOptions: { show: { ...showOnlyForVerification, operation: ['verifyEmail'] } },
	},

	// ── Bulk Verification List ───────────────────────────────────────────────
	{
		displayName: 'List Name',
		name: 'listName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'Q4 Newsletter Cleanup',
		displayOptions: { show: { ...showOnlyForVerification, operation: ['createList'] } },
	},
	{
		displayName: 'Email Addresses',
		name: 'emails',
		type: 'string',
		typeOptions: { rows: 5 },
		required: true,
		default: '',
		placeholder: 'a@example.com, b@example.com',
		description: 'Comma- or newline-separated list of email addresses (max 10,000)',
		displayOptions: { show: { ...showOnlyForVerification, operation: ['createList'] } },
	},
	{
		displayName: 'Verification List ID',
		name: 'listId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'evl_xxx',
		displayOptions: { show: { ...showOnlyForVerification, operation: ['getList', 'getListResults'] } },
	},

	// ── Pagination & Filters ─────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForVerification, operation: ['getManyLists', 'getListResults'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: { ...showOnlyForVerification, operation: ['getManyLists', 'getListResults'], returnAll: [false] },
		},
	},
	{
		displayName: 'Filters',
		name: 'listFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { ...showOnlyForVerification, operation: ['getManyLists'] } },
		options: [
			{ displayName: 'Search', name: 'search', type: 'string', default: '' },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'completed',
				options: [
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Completed', value: 'completed' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Processing', value: 'processing' },
				],
			},
		],
	},
	{
		displayName: 'Result Filters',
		name: 'resultFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { ...showOnlyForVerification, operation: ['getListResults'] } },
		options: [
			{
				displayName: 'Result',
				name: 'result',
				type: 'options',
				default: 'safe',
				options: [
					{ name: 'Catch All', value: 'catch_all' },
					{ name: 'Disabled', value: 'disabled' },
					{ name: 'Disposable', value: 'disposable' },
					{ name: 'Inbox Full', value: 'inbox_full' },
					{ name: 'Invalid', value: 'invalid' },
					{ name: 'Role', value: 'role' },
					{ name: 'Safe', value: 'safe' },
					{ name: 'Unknown', value: 'unknown' },
				],
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'completed',
				options: [
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Completed', value: 'completed' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Processing', value: 'processing' },
				],
			},
		],
	},
];

export async function executeVerification(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'verifyEmail') {
		const email = this.getNodeParameter('email', itemIndex) as string;
		const mode = this.getNodeParameter('mode', itemIndex) as string;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/email-verifications',
			body: { email, mode },
		});
	}
	if (operation === 'createList') {
		const name = this.getNodeParameter('listName', itemIndex) as string;
		const rawEmails = this.getNodeParameter('emails', itemIndex) as string;
		const emails = parseCommaList(rawEmails.replace(/\r?\n/g, ','));
		if (emails.length === 0) {
			throw new NodeOperationError(this.getNode(), 'Provide at least one email address.', { itemIndex });
		}
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/email-verification-lists',
			body: { name, emails },
		});
	}
	if (operation === 'getManyLists') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('listFilters', itemIndex, {}) as IDataObject;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/email-verification-lists',
			qs: cleanObject(filters),
			returnAll,
			limit,
		});
	}

	const listId = encodePathSegment(this.getNodeParameter('listId', itemIndex) as string);
	if (operation === 'getList') {
		return emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/email-verification-lists/${listId}`,
		});
	}
	if (operation === 'getListResults') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('resultFilters', itemIndex, {}) as IDataObject;
		return emailitApiRequestAllItems.call(this, {
			endpoint: `/v2/email-verification-lists/${listId}/results`,
			qs: cleanObject(filters),
			returnAll,
			limit,
		});
	}

	throw new NodeOperationError(this.getNode(), `Unsupported verification operation: ${operation}`, {
		itemIndex,
	});
}
