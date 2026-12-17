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

const showOnlyForForm = {
	resource: ['form'],
};

export const formDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForForm },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a form', description: 'Create a draft signup form' },
			{ name: 'Delete', value: 'delete', action: 'Delete a form', description: 'Permanently delete a signup form' },
			{ name: 'Get', value: 'get', action: 'Get a form', description: 'Retrieve a form with its definition and settings' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many forms', description: 'List signup forms in the workspace' },
			{ name: 'Get Stats', value: 'getStats', action: 'Get form stats', description: 'Retrieve views, submissions, and conversion rate for a form' },
			{ name: 'Publish', value: 'publish', action: 'Publish a form', description: 'Publish a form to start collecting signups' },
			{ name: 'Unpublish', value: 'unpublish', action: 'Unpublish a form', description: 'Take a form offline' },
			{ name: 'Update', value: 'update', action: 'Update a form', description: 'Update a form name, type, definition, or settings' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Form',
		name: 'formId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: { ...showOnlyForForm, operation: ['get', 'update', 'delete', 'publish', 'unpublish', 'getStats'] },
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a form...',
				typeOptions: { searchListMethod: 'searchForms', searchable: true },
			},
			{ displayName: 'By ID', name: 'id', type: 'string', placeholder: 'frm_xxx' },
		],
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { ...showOnlyForForm, operation: ['create'] } },
	},
	{
		displayName: 'Form Fields',
		name: 'formFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { ...showOnlyForForm, operation: ['create', 'update'] } },
		options: [
			{ displayName: 'Definition (JSON)', name: 'definitionJson', type: 'json', default: '{}' },
			{ displayName: 'Name (Update Only)', name: 'name', type: 'string', default: '' },
			{ displayName: 'Settings (JSON)', name: 'settingsJson', type: 'json', default: '{}' },
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				default: 'embed',
				options: [
					{ name: 'Banner', value: 'banner' },
					{ name: 'Embed', value: 'embed' },
					{ name: 'Flyout', value: 'flyout' },
					{ name: 'Full Page', value: 'full_page' },
					{ name: 'Popup', value: 'popup' },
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
		displayOptions: { show: { ...showOnlyForForm, operation: ['getMany'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForForm, operation: ['getMany'], returnAll: [false] } },
	},
];

export async function executeForm(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const name = this.getNodeParameter('name', itemIndex) as string;
		const fields = this.getNodeParameter('formFields', itemIndex, {}) as IDataObject;
		const definition = parseJsonParameter<IDataObject>(this, fields.definitionJson, 'Definition', itemIndex);
		const settings = parseJsonParameter<IDataObject>(this, fields.settingsJson, 'Settings', itemIndex);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/forms',
			body: cleanObject({
				name,
				type: fields.type,
				definition: definition && Object.keys(definition).length > 0 ? definition : undefined,
				settings: settings && Object.keys(settings).length > 0 ? settings : undefined,
			}),
		});
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/forms', returnAll, limit });
	}

	const rawId = extractResourceLocatorValue(this.getNodeParameter('formId', itemIndex));
	if (!rawId) throw new NodeOperationError(this.getNode(), 'Form ID is required.', { itemIndex });
	const formId = encodePathSegment(rawId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/forms/${formId}` });
	}
	if (operation === 'update') {
		const fields = this.getNodeParameter('formFields', itemIndex, {}) as IDataObject;
		const definition = parseJsonParameter<IDataObject>(this, fields.definitionJson, 'Definition', itemIndex);
		const settings = parseJsonParameter<IDataObject>(this, fields.settingsJson, 'Settings', itemIndex);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/forms/${formId}`,
			body: cleanObject({
				name: fields.name,
				type: fields.type,
				definition: definition && Object.keys(definition).length > 0 ? definition : undefined,
				settings: settings && Object.keys(settings).length > 0 ? settings : undefined,
			}),
		});
	}
	if (operation === 'publish') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/forms/${formId}/publish` });
	}
	if (operation === 'unpublish') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/forms/${formId}/unpublish` });
	}
	if (operation === 'getStats') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/forms/${formId}/stats` });
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/forms/${formId}` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported form operation: ${operation}`, { itemIndex });
}
