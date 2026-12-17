import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { apiKeyDescription, executeApiKey } from './resources/apiKey';
import { audienceDescription, executeAudience } from './resources/audience';
import { automationDescription, executeAutomation } from './resources/automation';
import { campaignDescription, executeCampaign } from './resources/campaign';
import { commerceDescription, executeCommerce } from './resources/commerce';
import { contactDescription, executeContact } from './resources/contact';
import { customApiDescription, executeCustomApi } from './resources/customApi';
import { domainDescription, executeDomain } from './resources/domain';
import { emailDescription, executeEmail } from './resources/email';
import { eventDescription, executeEvent } from './resources/event';
import { executeForm, formDescription } from './resources/form';
import { executeGlobalValue, globalValueDescription } from './resources/globalValue';
import { executeSegment, segmentDescription } from './resources/segment';
import { executeSuppression, suppressionDescription } from './resources/suppression';
import { executeTemplate, templateDescription } from './resources/template';
import { executeVerification, verificationDescription } from './resources/verification';
import { executeWebhook, webhookDescription } from './resources/webhook';
import { listSearch, loadOptions } from './shared/loadOptions';
import { wrapExecutionData } from './shared/transport';

export class Emailit implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Emailit',
		name: 'emailit',
		icon: { light: 'file:emailit.svg', dark: 'file:emailit.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Send transactional emails, manage contacts, audiences, campaigns, automations, segments, eCommerce, forms, templates, domains, webhooks, custom events, and verify email addresses in Emailit',
		defaults: {
			name: 'Emailit',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'emailitApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'API Key', value: 'apiKey' },
					{ name: 'Audience', value: 'audience' },
					{ name: 'Automation', value: 'automation' },
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Commerce', value: 'commerce' },
					{ name: 'Contact', value: 'contact' },
					{ name: 'Custom API Call', value: 'customApi' },
					{ name: 'Domain', value: 'domain' },
					{ name: 'Email', value: 'email' },
					{ name: 'Email Verification', value: 'emailVerification' },
					{ name: 'Event', value: 'event' },
					{ name: 'Form', value: 'form' },
					{ name: 'Global Value', value: 'globalValue' },
					{ name: 'Segment', value: 'segment' },
					{ name: 'Suppression', value: 'suppression' },
					{ name: 'Template', value: 'template' },
					{ name: 'Webhook', value: 'webhook' },
				],
				default: 'email',
			},
			...apiKeyDescription,
			...audienceDescription,
			...automationDescription,
			...campaignDescription,
			...commerceDescription,
			...contactDescription,
			...customApiDescription,
			...domainDescription,
			...emailDescription,
			...verificationDescription,
			...eventDescription,
			...formDescription,
			...globalValueDescription,
			...segmentDescription,
			...suppressionDescription,
			...templateDescription,
			...webhookDescription,
		],
	};

	methods = {
		listSearch,
		loadOptions,
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let result: IDataObject | IDataObject[];

				switch (resource) {
					case 'email':
						result = await executeEmail.call(this, operation, i);
						break;
					case 'contact':
						result = await executeContact.call(this, operation, i);
						break;
					case 'audience':
						result = await executeAudience.call(this, operation, i);
						break;
					case 'campaign':
						result = await executeCampaign.call(this, operation, i);
						break;
					case 'automation':
						result = await executeAutomation.call(this, operation, i);
						break;
					case 'event':
						result = await executeEvent.call(this, operation, i);
						break;
					case 'emailVerification':
						result = await executeVerification.call(this, operation, i);
						break;
					case 'segment':
						result = await executeSegment.call(this, operation, i);
						break;
					case 'template':
						result = await executeTemplate.call(this, operation, i);
						break;
					case 'suppression':
						result = await executeSuppression.call(this, operation, i);
						break;
					case 'commerce':
						result = await executeCommerce.call(this, operation, i);
						break;
					case 'domain':
						result = await executeDomain.call(this, operation, i);
						break;
					case 'form':
						result = await executeForm.call(this, operation, i);
						break;
					case 'webhook':
						result = await executeWebhook.call(this, operation, i);
						break;
					case 'globalValue':
						result = await executeGlobalValue.call(this, operation, i);
						break;
					case 'apiKey':
						result = await executeApiKey.call(this, operation, i);
						break;
					case 'customApi':
						result = await executeCustomApi.call(this, operation, i);
						break;
					default:
						throw new NodeOperationError(this.getNode(), `Unknown resource: ${resource}`, { itemIndex: i });
				}

				returnData.push(...wrapExecutionData(result, i));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, {
						itemIndex: i,
						message: error.message,
					});
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
