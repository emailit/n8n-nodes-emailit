import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class EmailitApi implements ICredentialType {
	name = 'emailitApi';

	displayName = 'Emailit API';

	icon: Icon = { light: 'file:emailit.svg', dark: 'file:emailit.dark.svg' };

	documentationUrl = 'https://emailit.com/docs/api-reference/authentication/';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'secret_...',
			description:
				'Your Emailit workspace API key from Dashboard -> Credentials. Use a full-access key for all operations, dynamic dropdowns, and triggers. Scoped sending/events keys can still be saved and executed for their permitted operations.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.emailit.com',
			required: true,
			description: 'Emailit API origin. Keep the default unless targeting a staging or custom endpoint.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/v2/domains',
			method: 'GET',
			qs: {
				limit: 1,
			},
		},
	};
}
