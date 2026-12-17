import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';
import { emailitApiRequest } from './transport';

async function fetchListSearch(
	context: ILoadOptionsFunctions,
	endpoint: string,
	formatItem: (row: IDataObject) => INodeListSearchItems,
	options?: {
		filter?: string;
		paginationToken?: string;
		pageSizeParam?: 'limit' | 'per_page';
		searchParam?: string;
	},
): Promise<INodeListSearchResult> {
	const page = options?.paginationToken ? Number(options.paginationToken) : 1;
	const pageSize = 50;
	const qs: IDataObject = {
		page,
		[options?.pageSizeParam ?? 'limit']: pageSize,
	};
	if (options?.filter && options.searchParam !== '') {
		qs[options?.searchParam ?? 'search'] = options.filter;
	}

	const response = await emailitApiRequest.call(context, {
		method: 'GET',
		endpoint,
		qs,
	});

	const rows = Array.isArray(response.data) ? (response.data as IDataObject[]) : [];
	let results = rows.map(formatItem);

	if (options?.filter && options.searchParam === '') {
		const needle = options.filter.toLowerCase();
		results = results.filter(
			(item) =>
				item.name.toLowerCase().includes(needle) ||
				String(item.value).toLowerCase().includes(needle),
		);
	}

	const hasMore =
		(typeof response.next_page_url === 'string' && response.next_page_url.length > 0) ||
		(typeof response.current_page === 'number' &&
			typeof response.total_pages === 'number' &&
			response.current_page < response.total_pages);

	return {
		results,
		paginationToken: hasMore ? String(page + 1) : undefined,
	};
}

export const listSearch = {
	async searchAudiences(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/audiences',
			(row) => ({
				name: `${String(row.name || row.id)} (${String(row.id)})`,
				value: String(row.id),
			}),
			{ filter, paginationToken },
		);
	},

	async searchTemplates(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/templates',
			(row) => ({
				name: row.alias
					? `${String(row.name || row.alias)} (${String(row.alias)})`
					: `${String(row.name || row.id)} (${String(row.id)})`,
				value: String(row.id || row.alias),
			}),
			{ filter, paginationToken, pageSizeParam: 'per_page', searchParam: '' },
		);
	},

	async searchDomains(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/domains',
			(row) => ({
				name: `${String(row.name || row.id)} (${String(row.id)})`,
				value: String(row.id),
			}),
			{ filter, paginationToken },
		);
	},

	async searchCampaigns(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/campaigns',
			(row) => ({
				name: `${String(row.name || row.id)} [${String(row.status || 'draft')}]`,
				value: String(row.id),
			}),
			{ filter, paginationToken },
		);
	},

	async searchAutomations(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/automations',
			(row) => ({
				name: `${String(row.name || row.id)} [${String(row.status || 'draft')}]`,
				value: String(row.id),
			}),
			{ filter, paginationToken, pageSizeParam: 'per_page', searchParam: 'filter[name]' },
		);
	},

	async searchSegments(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/segments',
			(row) => ({
				name: `${String(row.name || row.id)} (${String(row.id)})`,
				value: String(row.id),
			}),
			{ filter, paginationToken },
		);
	},

	async searchForms(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/forms',
			(row) => ({
				name: `${String(row.name || row.id)} (${String(row.id)})`,
				value: String(row.id),
			}),
			{ filter, paginationToken },
		);
	},

	async searchWebhooks(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/webhooks',
			(row) => ({
				name: `${String(row.name || row.id)} (${String(row.url || row.id)})`,
				value: String(row.id),
			}),
			{ filter, paginationToken },
		);
	},

	async searchCoupons(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/coupons',
			(row) => ({
				name: `${String(row.name || row.key || row.id)} (${String(row.key || row.id)})`,
				value: String(row.id || row.key),
			}),
			{ filter, paginationToken },
		);
	},

	async searchWorkspaceEvents(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		return fetchListSearch(
			this,
			'/v2/workspace/events',
			(row) => ({
				name: row.title
					? `${String(row.title)} (w:${String(row.name)})`
					: `w:${String(row.name)}`,
				value: `w:${String(row.name)}`,
			}),
			{ filter, paginationToken },
		);
	},
};

export const loadOptions = {
	async getAudiences(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const response = await emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: '/v2/audiences',
			qs: { limit: 100 },
		});
		const rows = Array.isArray(response.data) ? (response.data as IDataObject[]) : [];
		return rows.map((row) => ({
			name: String(row.name || row.id),
			value: String(row.id),
		}));
	},

	async getTags(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const response = await emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: '/v2/contacts/tags',
			qs: { limit: 200 },
		});
		const rows = Array.isArray(response.data) ? (response.data as IDataObject[]) : [];
		return rows.map((row) => ({
			name: `${String(row.tag)} (${String(row.contacts ?? 0)})`,
			value: String(row.tag),
		}));
	},

	async getWorkspaceEvents(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const response = await emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: '/v2/workspace/events',
			qs: { limit: 250 },
		});
		const rows = Array.isArray(response.data) ? (response.data as IDataObject[]) : [];
		return rows.map((row) => ({
			name: row.title ? `${String(row.title)} (w:${String(row.name)})` : `w:${String(row.name)}`,
			value: `w:${String(row.name)}`,
		}));
	},
};
