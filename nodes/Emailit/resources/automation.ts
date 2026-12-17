import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	extractResourceLocatorValue,
	parseJsonParameter,
} from '../shared/transport';

const showOnlyForAutomation = {
	resource: ['automation'],
};

export const automationDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForAutomation },
		options: [
			{ name: 'Cancel Run', value: 'cancelRun', action: 'Cancel an automation run', description: 'Cancel one active automation run' },
			{ name: 'Get', value: 'get', action: 'Get an automation', description: 'Retrieve an automation with its steps and connections' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many automations', description: 'List automations with context, status, and name filters' },
			{ name: 'Get Run', value: 'getRun', action: 'Get an automation run', description: 'Retrieve one automation run with its step history' },
			{ name: 'Get Stats', value: 'getStats', action: 'Get automation stats', description: 'Retrieve run counts and completion metrics' },
			{ name: 'List Runs', value: 'listRuns', action: 'List automation runs', description: 'List runs of an automation' },
			{ name: 'Pause', value: 'pause', action: 'Pause an automation', description: 'Pause an automation so new events stop starting runs' },
			{ name: 'Remove Contact', value: 'exitContact', action: 'Remove contact from automation', description: 'Cancel active runs for a contact and optionally unsubscribe them from this automation' },
			{ name: 'Resubscribe Contact', value: 'resubscribeContact', action: 'Resubscribe contact to automation', description: 'Allow an automation to run again for a previously unsubscribed contact' },
			{ name: 'Start', value: 'start', action: 'Start an automation', description: 'Start or resume an automation' },
			{ name: 'Stop', value: 'stop', action: 'Stop an automation', description: 'Stop an automation and cancel all in-progress runs' },
			{ name: 'Trigger', value: 'trigger', action: 'Trigger an automation', description: 'Start a run of a running manual automation immediately' },
		],
		default: 'trigger',
	},

	{
		displayName: 'Automation',
		name: 'automationId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: {
				...showOnlyForAutomation,
				operation: [
					'get',
					'start',
					'pause',
					'stop',
					'trigger',
					'exitContact',
					'resubscribeContact',
					'listRuns',
					'getRun',
					'cancelRun',
					'getStats',
				],
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select an automation...',
				typeOptions: { searchListMethod: 'searchAutomations', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'aut_xxx',
			},
		],
	},

	// ── Trigger ──────────────────────────────────────────────────────────────
	{
		displayName: 'Payload (JSON)',
		name: 'payloadJson',
		type: 'json',
		default: '{}',
		description: 'Trigger payload data, e.g. {"email":"jane@example.com"} or {"contact_id":"con_xxx"}',
		displayOptions: { show: { ...showOnlyForAutomation, operation: ['trigger'] } },
	},

	// ── Remove / Resubscribe Contact ─────────────────────────────────────────
	{
		displayName: 'Contact ID or Email',
		name: 'contactIdentifier',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'jane@example.com or con_xxx',
		displayOptions: {
			show: { ...showOnlyForAutomation, operation: ['exitContact', 'resubscribeContact'] },
		},
	},
	{
		displayName: 'Unsubscribe From Automation',
		name: 'unsubscribeFromAutomation',
		type: 'boolean',
		default: false,
		description: 'Whether to prevent this automation from starting future runs for the contact',
		displayOptions: { show: { ...showOnlyForAutomation, operation: ['exitContact'] } },
	},
	{
		displayName: 'Reason',
		name: 'reason',
		type: 'string',
		default: '',
		description: 'Optional reason for exiting or canceling',
		displayOptions: { show: { ...showOnlyForAutomation, operation: ['exitContact', 'cancelRun'] } },
	},

	// ── Run ID ───────────────────────────────────────────────────────────────
	{
		displayName: 'Run ID',
		name: 'runId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'aur_xxx',
		displayOptions: { show: { ...showOnlyForAutomation, operation: ['getRun', 'cancelRun'] } },
	},

	// ── Pagination & Filters ─────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForAutomation, operation: ['getMany', 'listRuns'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: { ...showOnlyForAutomation, operation: ['getMany', 'listRuns'], returnAll: [false] },
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { ...showOnlyForAutomation, operation: ['getMany'] } },
		options: [
			{
				displayName: 'Context',
				name: 'context',
				type: 'options',
				default: 'contact',
				options: [
					{ name: 'Contact', value: 'contact' },
					{ name: 'Email', value: 'email' },
					{ name: 'Event', value: 'event' },
				],
			},
			{ displayName: 'Name Contains', name: 'name', type: 'string', default: '' },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'running',
				options: [
					{ name: 'Archived', value: 'archived' },
					{ name: 'Draft', value: 'draft' },
					{ name: 'Paused', value: 'paused' },
					{ name: 'Running', value: 'running' },
					{ name: 'Stopped', value: 'stopped' },
				],
			},
		],
	},
	{
		displayName: 'Run Filters',
		name: 'runFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { ...showOnlyForAutomation, operation: ['listRuns'] } },
		options: [
			{ displayName: 'Contact ID', name: 'contact_id', type: 'string', default: '' },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'running',
				options: [
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Completed', value: 'completed' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Paused', value: 'paused' },
					{ name: 'Running', value: 'running' },
					{ name: 'Skipped', value: 'skipped' },
				],
			},
		],
	},
];

export async function executeAutomation(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		const qs = cleanObject({
			'filter[context]': filters.context,
			'filter[status]': filters.status,
			'filter[name]': filters.name,
		});
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/automations',
			qs,
			returnAll,
			limit,
			pageSizeParam: 'per_page',
		});
	}

	const rawId = extractResourceLocatorValue(this.getNodeParameter('automationId', itemIndex));
	if (!rawId) {
		throw new NodeOperationError(this.getNode(), 'Automation ID is required.', { itemIndex });
	}
	const automationId = encodePathSegment(rawId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/automations/${automationId}` });
	}
	if (operation === 'start') {
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/automations/${automationId}/start`,
		});
	}
	if (operation === 'pause') {
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/automations/${automationId}/pause`,
		});
	}
	if (operation === 'stop') {
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/automations/${automationId}/stop`,
		});
	}
	if (operation === 'trigger') {
		const payload = parseJsonParameter<IDataObject>(
			this,
			this.getNodeParameter('payloadJson', itemIndex, '{}'),
			'Payload',
			itemIndex,
		);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/automations/${automationId}/trigger`,
			body: payload && Object.keys(payload).length > 0 ? { payload } : {},
		});
	}
	if (operation === 'exitContact') {
		const identifier = (this.getNodeParameter('contactIdentifier', itemIndex) as string).trim();
		const unsubscribe = this.getNodeParameter('unsubscribeFromAutomation', itemIndex) as boolean;
		const reason = this.getNodeParameter('reason', itemIndex, '') as string;
		const body = cleanObject({
			...(identifier.startsWith('con_') ? { contact_id: identifier } : { email: identifier }),
			unsubscribe,
			reason,
		});
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/automations/${automationId}/exit`,
			body,
		});
	}
	if (operation === 'resubscribeContact') {
		const identifier = encodePathSegment(this.getNodeParameter('contactIdentifier', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: 'DELETE',
			endpoint: `/v2/automations/${automationId}/unsubscribes/${identifier}`,
		});
	}
	if (operation === 'listRuns') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const filters = this.getNodeParameter('runFilters', itemIndex, {}) as IDataObject;
		const qs = cleanObject({
			'filter[status]': filters.status,
			'filter[contact_id]': filters.contact_id,
		});
		return emailitApiRequestAllItems.call(this, {
			endpoint: `/v2/automations/${automationId}/runs`,
			qs,
			returnAll,
			limit,
			pageSizeParam: 'per_page',
		});
	}
	if (operation === 'getRun') {
		const runId = encodePathSegment(this.getNodeParameter('runId', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/automations/${automationId}/runs/${runId}`,
		});
	}
	if (operation === 'cancelRun') {
		const runId = encodePathSegment(this.getNodeParameter('runId', itemIndex) as string);
		const reason = this.getNodeParameter('reason', itemIndex, '') as string;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/automations/${automationId}/runs/${runId}/cancel`,
			body: cleanObject({ reason }),
		});
	}
	if (operation === 'getStats') {
		return emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: `/v2/automations/${automationId}/stats`,
		});
	}

	throw new NodeOperationError(this.getNode(), `Unsupported automation operation: ${operation}`, { itemIndex });
}
