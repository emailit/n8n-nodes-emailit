import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	IWebhookFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

export type EmailitContext =
	| IExecuteFunctions
	| ILoadOptionsFunctions
	| IHookFunctions
	| IWebhookFunctions;

export interface EmailitRequestOptions {
	method: IHttpRequestMethods;
	endpoint: string;
	body?: IDataObject;
	qs?: IDataObject;
	headers?: IDataObject;
	ignoreHttpStatusCodes?: boolean;
	returnFullResponse?: boolean;
}

export interface EmailitListOptions {
	endpoint: string;
	qs?: IDataObject;
	returnAll?: boolean;
	limit?: number;
	pageSizeParam?: 'limit' | 'per_page';
	maxPageSize?: number;
	dataProperty?: string;
}

export function normalizeBaseUrl(rawUrl: unknown): string {
	const value = typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl.trim() : 'https://api.emailit.com';
	return value.replace(/\/+$/, '');
}

export function normalizeRelativeV2Path(rawPath: string): string {
	const trimmed = rawPath.trim();
	if (!trimmed) {
		throw new Error('Endpoint path is required.');
	}
	if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('//')) {
		throw new Error('Endpoint path must be relative to the Emailit API base URL (e.g. /v2/emails).');
	}
	const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
	if (!withLeadingSlash.startsWith('/v2/')) {
		return `/v2${withLeadingSlash}`;
	}
	return withLeadingSlash;
}

export function encodePathSegment(value: string): string {
	return encodeURIComponent(value.trim());
}

export function cleanObject(input: IDataObject): IDataObject {
	const result: IDataObject = {};
	for (const [key, value] of Object.entries(input)) {
		if (value === undefined || value === null || value === '') {
			continue;
		}
		if (Array.isArray(value) && value.length === 0) {
			continue;
		}
		result[key] = value;
	}
	return result;
}

export function parseCommaList(input: string | string[] | undefined): string[] {
	if (!input) return [];
	if (Array.isArray(input)) {
		return input.map((v) => String(v).trim()).filter(Boolean);
	}
	return String(input)
		.split(',')
		.map((v) => v.trim())
		.filter(Boolean);
}

export function parseJsonParameter<T = IDataObject>(
	context: EmailitContext,
	raw: unknown,
	fieldName: string,
	itemIndex?: number,
): T | undefined {
	if (raw === undefined || raw === null || raw === '') {
		return undefined;
	}
	if (typeof raw === 'object') {
		return raw as T;
	}
	try {
		return JSON.parse(String(raw)) as T;
	} catch (error) {
		throw new NodeOperationError(
			context.getNode(),
			`Invalid JSON in "${fieldName}": ${(error as Error).message}`,
			itemIndex !== undefined ? { itemIndex } : undefined,
		);
	}
}

export function extractResourceLocatorValue(raw: unknown): string {
	if (typeof raw === 'string') return raw.trim();
	if (raw && typeof raw === 'object' && 'value' in raw) {
		const value = (raw as { value?: unknown }).value;
		return value === undefined || value === null ? '' : String(value).trim();
	}
	return '';
}

export async function emailitApiRequest(
	this: EmailitContext,
	options: EmailitRequestOptions,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('emailitApi');
	const baseUrl = normalizeBaseUrl(credentials.baseUrl);
	const endpoint = options.endpoint.startsWith('/') ? options.endpoint : `/${options.endpoint}`;

	const requestOptions: IHttpRequestOptions = {
		method: options.method,
		url: `${baseUrl}${endpoint}`,
		json: true,
		headers: {
			Accept: 'application/json',
			'User-Agent': '@emailit/n8n-nodes-emailit/2.0.0',
			...(options.headers || {}),
		},
	};

	if (options.qs && Object.keys(options.qs).length > 0) {
		requestOptions.qs = options.qs;
	}
	if (options.body !== undefined) {
		requestOptions.body = options.body;
	}
	if (options.ignoreHttpStatusCodes) {
		requestOptions.ignoreHttpStatusErrors = true;
	}
	if (options.returnFullResponse) {
		requestOptions.returnFullResponse = true;
	}

	try {
		const response = await this.helpers.httpRequestWithAuthentication.call(
			this,
			'emailitApi',
			requestOptions,
		);
		return (response ?? {}) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: formatEmailitApiError(error),
		});
	}
}

export function formatEmailitApiError(error: unknown): string {
	const err = error as {
		statusCode?: number;
		httpCode?: string | number;
		message?: string;
		response?: { statusCode?: number; body?: IDataObject | string };
		cause?: { response?: { body?: IDataObject | string } };
	};
	const status = err?.statusCode ?? err?.httpCode ?? err?.response?.statusCode;
	const body = err?.response?.body ?? err?.cause?.response?.body;
	let detail = '';
	if (body && typeof body === 'object') {
		const obj = body as IDataObject;
		if (typeof obj.message === 'string') {
			detail = obj.message;
		} else if (typeof obj.error === 'string') {
			detail = obj.error;
		} else if (obj.error && typeof obj.error === 'object' && typeof (obj.error as IDataObject).message === 'string') {
			detail = String((obj.error as IDataObject).message);
		}
		if (typeof obj.details === 'string' && obj.details && obj.details !== detail) {
			detail = detail ? `${detail} (${obj.details})` : obj.details;
		}
	} else if (typeof body === 'string' && body.trim()) {
		detail = body.trim().slice(0, 300);
	}
	if (!detail) {
		detail = err?.message || 'Emailit API request failed';
	}
	if (status === 401) {
		return `Authentication failed (401): ${detail}. Check your Emailit API key.`;
	}
	if (status === 402) {
		return `Insufficient credits (402): ${detail}`;
	}
	if (status === 403) {
		return `Permission or plan denied (403): ${detail}`;
	}
	if (status === 429) {
		return `Rate limit exceeded (429): ${detail}`;
	}
	return status ? `Emailit API error (${status}): ${detail}` : detail;
}

export async function emailitApiRequestAllItems(
	this: EmailitContext,
	options: EmailitListOptions,
): Promise<IDataObject[]> {
	const returnAll = options.returnAll ?? false;
	const targetLimit = returnAll ? Number.POSITIVE_INFINITY : Math.max(1, options.limit ?? 50);
	const pageSizeParam = options.pageSizeParam ?? 'limit';
	const maxPageSize = options.maxPageSize ?? 100;
	const dataProperty = options.dataProperty ?? 'data';

	const items: IDataObject[] = [];
	let page = 1;

	while (items.length < targetLimit) {
		const remaining = targetLimit - items.length;
		const pageSize = returnAll ? maxPageSize : Math.min(maxPageSize, remaining);
		const qs: IDataObject = {
			...(options.qs || {}),
			page,
			[pageSizeParam]: pageSize,
		};

		const response = await emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: options.endpoint,
			qs,
		});

		const pageItems = Array.isArray(response)
			? (response as IDataObject[])
			: Array.isArray(response[dataProperty])
				? (response[dataProperty] as IDataObject[])
				: [];

		if (pageItems.length === 0) {
			break;
		}

		items.push(...pageItems);

		const hasNextUrl = typeof response.next_page_url === 'string' && response.next_page_url.length > 0;
		const currentPage = typeof response.current_page === 'number' ? response.current_page : null;
		const totalPages = typeof response.total_pages === 'number' ? response.total_pages : null;
		const hasMorePages =
			hasNextUrl || (currentPage !== null && totalPages !== null && currentPage < totalPages);

		if (!hasMorePages || pageItems.length < pageSize) {
			break;
		}

		page += 1;
	}

	return returnAll ? items : items.slice(0, targetLimit);
}

export function wrapExecutionData(
	data: IDataObject | IDataObject[],
	itemIndex: number,
): INodeExecutionData[] {
	const rows = Array.isArray(data) ? data : [data];
	return rows.map((row) => ({
		json: row,
		pairedItem: { item: itemIndex },
	}));
}
