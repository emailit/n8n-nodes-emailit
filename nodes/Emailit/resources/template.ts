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

const showOnlyForTemplate = {
	resource: ['template'],
};

export const templateDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForTemplate },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a template', description: 'Create a reusable email template (HTML, text, or MJML)' },
			{ name: 'Delete', value: 'delete', action: 'Delete a template', description: 'Permanently delete a template' },
			{ name: 'Get', value: 'get', action: 'Get a template', description: 'Retrieve a template with its content' },
			{ name: 'Get Many', value: 'getMany', action: 'Get many templates', description: 'List templates in the workspace' },
			{ name: 'Publish', value: 'publish', action: 'Publish a template', description: 'Publish the current draft so new sends use it' },
			{ name: 'Render MJML', value: 'renderMjml', action: 'Render MJML to HTML', description: 'Compile MJML markup into email-ready HTML with optional Temple variables' },
			{ name: 'Update', value: 'update', action: 'Update a template', description: 'Update a template draft' },
			{ name: 'Validate MJML', value: 'validateMjml', action: 'Validate MJML markup', description: 'Validate MJML source and return any diagnostics' },
		],
		default: 'getMany',
	},

	{
		displayName: 'Template',
		name: 'templateId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['get', 'update', 'delete', 'publish'] } },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a template...',
				typeOptions: { searchListMethod: 'searchTemplates', searchable: true },
			},
			{ displayName: 'By ID or Alias', name: 'id', type: 'string', placeholder: 'tem_xxx' },
		],
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['create'] } },
	},
	{
		displayName: 'Alias',
		name: 'alias',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'welcome-email',
		description: 'Unique slug used when sending with this template',
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['create'] } },
	},
	{
		displayName: 'Template Fields',
		name: 'templateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['create', 'update'] } },
		options: [
			{ displayName: 'Alias (Update Only)', name: 'alias', type: 'string', default: '' },
			{
				displayName: 'Editor',
				name: 'editor',
				type: 'options',
				default: 'html',
				options: [
					{ name: 'HTML', value: 'html' },
					{ name: 'MJML', value: 'mjml' },
					{ name: 'Plain Text', value: 'text' },
				],
			},
			{ displayName: 'From', name: 'from', type: 'string', default: '' },
			{ displayName: 'HTML Body', name: 'html', type: 'string', typeOptions: { rows: 6 }, default: '' },
			{ displayName: 'MJML Source', name: 'source', type: 'string', typeOptions: { rows: 6 }, default: '' },
			{ displayName: 'Name (Update Only)', name: 'name', type: 'string', default: '' },
			{ displayName: 'Plain Text Body', name: 'text', type: 'string', typeOptions: { rows: 4 }, default: '' },
			{ displayName: 'Reply-To', name: 'reply_to', type: 'string', default: '' },
			{ displayName: 'Subject', name: 'subject', type: 'string', default: '' },
		],
	},

	// ── MJML Validate / Render ───────────────────────────────────────────────
	{
		displayName: 'MJML Source',
		name: 'mjmlSource',
		type: 'string',
		typeOptions: { rows: 8 },
		required: true,
		default: '',
		placeholder: '<mjml><mj-body><mj-section><mj-column><mj-text>Hello {{first_name}}</mj-text></mj-column></mj-section></mj-body></mjml>',
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['validateMjml', 'renderMjml'] } },
	},
	{
		displayName: 'Variables (JSON)',
		name: 'mjmlVariablesJson',
		type: 'json',
		default: '{}',
		description: 'Optional Temple variables to render into rendered_html',
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['renderMjml'] } },
	},

	// ── Get Many ─────────────────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['getMany'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['getMany'], returnAll: [false] } },
	},
	{
		displayName: 'Include Content',
		name: 'includeContent',
		type: 'boolean',
		default: false,
		description: 'Whether to include full HTML and text bodies in the response',
		displayOptions: { show: { ...showOnlyForTemplate, operation: ['getMany'] } },
	},
];

export async function executeTemplate(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const name = this.getNodeParameter('name', itemIndex) as string;
		const alias = this.getNodeParameter('alias', itemIndex) as string;
		const fields = this.getNodeParameter('templateFields', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/templates',
			body: cleanObject({ ...fields, name, alias }),
		});
	}
	if (operation === 'getMany') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const includeContent = this.getNodeParameter('includeContent', itemIndex, false) as boolean;
		return emailitApiRequestAllItems.call(this, {
			endpoint: '/v2/templates',
			qs: includeContent ? { include_content: 'true' } : {},
			returnAll,
			limit,
			pageSizeParam: 'per_page',
		});
	}
	if (operation === 'validateMjml') {
		const source = this.getNodeParameter('mjmlSource', itemIndex) as string;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/mjml/validate',
			body: { source },
		});
	}
	if (operation === 'renderMjml') {
		const source = this.getNodeParameter('mjmlSource', itemIndex) as string;
		const variables = parseJsonParameter<IDataObject>(
			this,
			this.getNodeParameter('mjmlVariablesJson', itemIndex, '{}'),
			'Variables',
			itemIndex,
		);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/mjml/render',
			body: cleanObject({
				source,
				variables: variables && Object.keys(variables).length > 0 ? variables : undefined,
			}),
		});
	}

	const rawId = extractResourceLocatorValue(this.getNodeParameter('templateId', itemIndex));
	if (!rawId) throw new NodeOperationError(this.getNode(), 'Template ID is required.', { itemIndex });
	const templateId = encodePathSegment(rawId);

	if (operation === 'get') {
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/templates/${templateId}` });
	}
	if (operation === 'update') {
		const fields = this.getNodeParameter('templateFields', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/templates/${templateId}`,
			body: cleanObject(fields),
		});
	}
	if (operation === 'publish') {
		return emailitApiRequest.call(this, { method: 'POST', endpoint: `/v2/templates/${templateId}/publish` });
	}
	if (operation === 'delete') {
		return emailitApiRequest.call(this, { method: 'DELETE', endpoint: `/v2/templates/${templateId}` });
	}

	throw new NodeOperationError(this.getNode(), `Unsupported template operation: ${operation}`, { itemIndex });
}
