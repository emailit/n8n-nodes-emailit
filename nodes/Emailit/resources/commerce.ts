import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	cleanObject,
	emailitApiRequest,
	emailitApiRequestAllItems,
	encodePathSegment,
	parseCommaList,
	parseJsonParameter,
} from '../shared/transport';

const showOnlyForCommerce = {
	resource: ['commerce'],
};

export const commerceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOnlyForCommerce },
		options: [
			{ name: 'Add Coupon Codes', value: 'addCouponCodes', action: 'Add coupon codes', description: 'Add or generate unique codes for a coupon' },
			{ name: 'Batch Upsert Products', value: 'batchUpsertProducts', action: 'Batch upsert products', description: 'Create or update up to 1,000 catalog products at once' },
			{ name: 'Create Coupon', value: 'createCoupon', action: 'Create a coupon', description: 'Create a static or unique-pool coupon' },
			{ name: 'Delete Cart', value: 'deleteCart', action: 'Delete a cart', description: 'Delete a shopping cart' },
			{ name: 'Delete Coupon', value: 'deleteCoupon', action: 'Delete a coupon', description: 'Delete a coupon' },
			{ name: 'Delete Order', value: 'deleteOrder', action: 'Delete an order', description: 'Delete an order' },
			{ name: 'Delete Product', value: 'deleteProduct', action: 'Delete a product', description: 'Delete a product from the catalog' },
			{ name: 'Get Cart', value: 'getCart', action: 'Get a cart', description: 'Retrieve a shopping cart by ID' },
			{ name: 'Get Commerce Overview', value: 'getOverview', action: 'Get commerce overview', description: 'Retrieve revenue, attribution, and top products summary' },
			{ name: 'Get Contact Profile', value: 'getContactProfile', action: 'Get contact purchase profile', description: 'Retrieve purchase metrics, recent orders, and open cart for a contact' },
			{ name: 'Get Coupon', value: 'getCoupon', action: 'Get a coupon', description: 'Retrieve a coupon by ID or key' },
			{ name: 'Get Many Carts', value: 'getManyCarts', action: 'Get many carts', description: 'List active, abandoned, or converted carts' },
			{ name: 'Get Many Coupons', value: 'getManyCoupons', action: 'Get many coupons', description: 'List coupons and available code counts' },
			{ name: 'Get Many Orders', value: 'getManyOrders', action: 'Get many orders', description: 'List orders with status, contact, and attribution filters' },
			{ name: 'Get Many Products', value: 'getManyProducts', action: 'Get many products', description: 'List products in the catalog' },
			{ name: 'Get Order', value: 'getOrder', action: 'Get an order', description: 'Retrieve an order with items and attribution' },
			{ name: 'Get Product', value: 'getProduct', action: 'Get a product', description: 'Retrieve a product by Emailit ID or shop ID' },
			{ name: 'Update Order Status', value: 'updateOrderStatus', action: 'Update order status', description: 'Mark an order placed, paid, fulfilled, canceled, or refunded' },
			{ name: 'Upsert Cart', value: 'upsertCart', action: 'Create or update a cart', description: 'Record or update a buyer shopping cart' },
			{ name: 'Upsert Order', value: 'upsertOrder', action: 'Create or update an order', description: 'Record an order and compute revenue attribution' },
			{ name: 'Upsert Product', value: 'upsertProduct', action: 'Create or update a product', description: 'Create or update a product in the catalog' },
		],
		default: 'upsertOrder',
	},

	// ── Common IDs ───────────────────────────────────────────────────────────
	{
		displayName: 'Product ID (Shop or Emailit ID)',
		name: 'productId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'sku-100 or prd_xxx',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['upsertProduct', 'getProduct', 'deleteProduct'] } },
	},
	{
		displayName: 'Order ID (Shop or Emailit ID)',
		name: 'orderId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'order-1001 or ord_xxx',
		displayOptions: {
			show: { ...showOnlyForCommerce, operation: ['upsertOrder', 'updateOrderStatus', 'getOrder', 'deleteOrder'] },
		},
	},
	{
		displayName: 'Cart ID (Shop or Emailit ID)',
		name: 'cartId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'cart-1001 or crt_xxx',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['upsertCart', 'getCart', 'deleteCart'] } },
	},
	{
		displayName: 'Coupon ID or Key',
		name: 'couponId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'cpn_xxx or welcome20',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['getCoupon', 'deleteCoupon', 'addCouponCodes'] } },
	},
	{
		displayName: 'Contact ID or Email',
		name: 'contactId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'con_xxx or buyer@example.com',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['getContactProfile'] } },
	},

	// ── Product Fields ───────────────────────────────────────────────────────
	{
		displayName: 'Product Fields',
		name: 'productFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['upsertProduct'] } },
		options: [
			{ displayName: 'Brand', name: 'brand', type: 'string', default: '' },
			{ displayName: 'Categories (Comma-Separated)', name: 'categories', type: 'string', default: '' },
			{ displayName: 'Compare At Price', name: 'compare_at_price', type: 'number', default: 0 },
			{ displayName: 'Currency', name: 'currency', type: 'string', default: 'USD' },
			{ displayName: 'Description', name: 'description', type: 'string', default: '' },
			{ displayName: 'Image URL', name: 'image_url', type: 'string', default: '' },
			{ displayName: 'Inventory Quantity', name: 'inventory_quantity', type: 'number', default: 0 },
			{ displayName: 'Metadata (JSON)', name: 'metadataJson', type: 'json', default: '{}' },
			{ displayName: 'Price', name: 'price', type: 'number', default: 0 },
			{ displayName: 'SKU', name: 'sku', type: 'string', default: '' },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'active',
				options: [
					{ name: 'Active', value: 'active' },
					{ name: 'Archived', value: 'archived' },
				],
			},
			{ displayName: 'Title', name: 'title', type: 'string', default: '' },
			{ displayName: 'URL', name: 'url', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Products (JSON Array)',
		name: 'productsBatchJson',
		type: 'json',
		required: true,
		default: '[{"id":"sku-1","title":"Trail Shoe","price":58,"currency":"USD"}]',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['batchUpsertProducts'] } },
	},

	// ── Order Fields ─────────────────────────────────────────────────────────
	{
		displayName: 'Order Fields',
		name: 'orderFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['upsertOrder'] } },
		options: [
			{ displayName: 'Accepts Marketing', name: 'accepts_marketing', type: 'boolean', default: false },
			{ displayName: 'Audience ID', name: 'audience_id', type: 'string', default: '' },
			{ displayName: 'Buyer Email', name: 'email', type: 'string',
																																																placeholder: 'name@email.com', default: '' },
			{ displayName: 'Cart ID', name: 'cart_id', type: 'string', default: '' },
			{ displayName: 'Contact ID', name: 'contact_id', type: 'string', default: '' },
			{ displayName: 'Coupon Codes (Comma-Separated)', name: 'coupon_codes', type: 'string', default: '' },
			{ displayName: 'Create Contact', name: 'create_contact', type: 'boolean', default: true },
			{ displayName: 'Currency', name: 'currency', type: 'string', default: 'USD' },
			{ displayName: 'Discount', name: 'discount', type: 'number', default: 0 },
			{ displayName: 'First Name', name: 'first_name', type: 'string', default: '' },
			{ displayName: 'Items (JSON Array)', name: 'itemsJson', type: 'json', default: '[]' },
			{ displayName: 'Last Name', name: 'last_name', type: 'string', default: '' },
			{ displayName: 'Metadata (JSON)', name: 'metadataJson', type: 'json', default: '{}' },
			{ displayName: 'Placed At (ISO 8601)', name: 'placed_at', type: 'string', default: '' },
			{ displayName: 'Shipping', name: 'shipping', type: 'number', default: 0 },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'placed',
				options: [
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Fulfilled', value: 'fulfilled' },
					{ name: 'Paid', value: 'paid' },
					{ name: 'Placed', value: 'placed' },
					{ name: 'Refunded', value: 'refunded' },
				],
			},
			{ displayName: 'Subtotal', name: 'subtotal', type: 'number', default: 0 },
			{ displayName: 'Tax', name: 'tax', type: 'number', default: 0 },
			{ displayName: 'Total', name: 'total', type: 'number', default: 0 },
		],
	},
	{
		displayName: 'Order Status',
		name: 'orderStatus',
		type: 'options',
		required: true,
		default: 'paid',
		options: [
			{ name: 'Canceled', value: 'canceled' },
			{ name: 'Fulfilled', value: 'fulfilled' },
			{ name: 'Paid', value: 'paid' },
			{ name: 'Placed', value: 'placed' },
			{ name: 'Refunded', value: 'refunded' },
		],
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['updateOrderStatus'] } },
	},
	{
		displayName: 'Refunded Amount',
		name: 'refundedAmount',
		type: 'number',
		default: 0,
		description: 'Optional refunded amount when status is refunded',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['updateOrderStatus'] } },
	},

	// ── Cart Fields ──────────────────────────────────────────────────────────
	{
		displayName: 'Cart Fields',
		name: 'cartFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['upsertCart'] } },
		options: [
			{ displayName: 'Checkout URL', name: 'checkout_url', type: 'string', default: '' },
			{ displayName: 'Contact ID', name: 'contact_id', type: 'string', default: '' },
			{ displayName: 'Currency', name: 'currency', type: 'string', default: 'USD' },
			{ displayName: 'Email', name: 'email', type: 'string',
																																										placeholder: 'name@email.com', default: '' },
			{ displayName: 'Items (JSON Array)', name: 'itemsJson', type: 'json', default: '[]' },
			{ displayName: 'Total', name: 'total', type: 'number', default: 0 },
		],
	},

	// ── Coupon Fields ────────────────────────────────────────────────────────
	{
		displayName: 'Coupon Key',
		name: 'couponKey',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'welcome20',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['createCoupon'] } },
	},
	{
		displayName: 'Coupon Name',
		name: 'couponName',
		type: 'string',
		required: true,
		default: '',
		placeholder: '20% Off Welcome',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['createCoupon'] } },
	},
	{
		displayName: 'Coupon Options',
		name: 'couponOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['createCoupon'] } },
		options: [
			{ displayName: 'Discount Label', name: 'discount_label', type: 'string', default: '', placeholder: '20% off' },
			{ displayName: 'Expires At (ISO 8601)', name: 'expires_at', type: 'string', default: '' },
			{ displayName: 'Initial Codes (Comma-Separated)', name: 'codes', type: 'string', default: '' },
			{
				displayName: 'Kind',
				name: 'kind',
				type: 'options',
				default: 'unique',
				options: [
					{ name: 'Static (Shared Code)', value: 'static' },
					{ name: 'Unique (Single-Use Pool)', value: 'unique' },
				],
			},
			{ displayName: 'Static Code', name: 'static_code', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Codes (Comma-Separated)',
		name: 'couponCodes',
		type: 'string',
		default: '',
		placeholder: 'SAVE20-A1, SAVE20-A2',
		description: 'Explicit codes to add to the coupon pool (leave empty to auto-generate)',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['addCouponCodes'] } },
	},
	{
		displayName: 'Auto-Generate Count',
		name: 'generateCount',
		type: 'number',
		default: 0,
		description: 'Set > 0 to auto-generate this many random codes instead of supplying explicit codes',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['addCouponCodes'] } },
	},
	{
		displayName: 'Auto-Generate Prefix',
		name: 'generatePrefix',
		type: 'string',
		default: '',
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['addCouponCodes'] } },
	},

	// ── Overview Date Range ──────────────────────────────────────────────────
	{
		displayName: 'Date Range',
		name: 'dateRange',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { ...showOnlyForCommerce, operation: ['getOverview'] } },
		options: [
			{ displayName: 'From (ISO Date)', name: 'from', type: 'string', default: '' },
			{ displayName: 'To (ISO Date)', name: 'to', type: 'string', default: '' },
		],
	},

	// ── Pagination ───────────────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: {
			show: {
				...showOnlyForCommerce,
				operation: ['getManyProducts', 'getManyOrders', 'getManyCarts', 'getManyCoupons'],
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: {
				...showOnlyForCommerce,
				operation: ['getManyProducts', 'getManyOrders', 'getManyCarts', 'getManyCoupons'],
				returnAll: [false],
			},
		},
	},
];

export async function executeCommerce(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'upsertProduct') {
		const id = this.getNodeParameter('productId', itemIndex) as string;
		const fields = this.getNodeParameter('productFields', itemIndex, {}) as IDataObject;
		const { categories, metadataJson, ...rest } = fields;
		const metadata = parseJsonParameter<IDataObject>(this, metadataJson, 'Metadata', itemIndex);
		const catList = parseCommaList(categories as string | undefined);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/products',
			body: cleanObject({
				id,
				...rest,
				categories: catList.length > 0 ? catList : undefined,
				metadata: metadata && Object.keys(metadata).length > 0 ? metadata : undefined,
			}),
		});
	}
	if (operation === 'batchUpsertProducts') {
		const products = parseJsonParameter<IDataObject[]>(
			this,
			this.getNodeParameter('productsBatchJson', itemIndex),
			'Products',
			itemIndex,
		);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/products/batch',
			body: { products },
		});
	}
	if (operation === 'getProduct' || operation === 'deleteProduct') {
		const id = encodePathSegment(this.getNodeParameter('productId', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: operation === 'getProduct' ? 'GET' : 'DELETE',
			endpoint: `/v2/products/${id}`,
		});
	}
	if (operation === 'getManyProducts') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/products', returnAll, limit });
	}
	if (operation === 'upsertOrder') {
		const id = this.getNodeParameter('orderId', itemIndex) as string;
		const fields = this.getNodeParameter('orderFields', itemIndex, {}) as IDataObject;
		const { itemsJson, metadataJson, coupon_codes, ...rest } = fields;
		const items = parseJsonParameter<IDataObject[]>(this, itemsJson, 'Items', itemIndex);
		const metadata = parseJsonParameter<IDataObject>(this, metadataJson, 'Metadata', itemIndex);
		const couponCodes = parseCommaList(coupon_codes as string | undefined);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/orders',
			body: cleanObject({
				id,
				...rest,
				items: Array.isArray(items) && items.length > 0 ? items : undefined,
				coupon_codes: couponCodes.length > 0 ? couponCodes : undefined,
				metadata: metadata && Object.keys(metadata).length > 0 ? metadata : undefined,
			}),
		});
	}
	if (operation === 'updateOrderStatus') {
		const id = encodePathSegment(this.getNodeParameter('orderId', itemIndex) as string);
		const status = this.getNodeParameter('orderStatus', itemIndex) as string;
		const refundedAmount = this.getNodeParameter('refundedAmount', itemIndex, 0) as number;
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/orders/${id}`,
			body: cleanObject({
				status,
				refunded_amount: refundedAmount > 0 ? refundedAmount : undefined,
			}),
		});
	}
	if (operation === 'getOrder' || operation === 'deleteOrder') {
		const id = encodePathSegment(this.getNodeParameter('orderId', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: operation === 'getOrder' ? 'GET' : 'DELETE',
			endpoint: `/v2/orders/${id}`,
		});
	}
	if (operation === 'getManyOrders') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/orders', returnAll, limit });
	}
	if (operation === 'upsertCart') {
		const id = this.getNodeParameter('cartId', itemIndex) as string;
		const fields = this.getNodeParameter('cartFields', itemIndex, {}) as IDataObject;
		const { itemsJson, ...rest } = fields;
		const items = parseJsonParameter<IDataObject[]>(this, itemsJson, 'Items', itemIndex);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/carts',
			body: cleanObject({
				id,
				...rest,
				items: Array.isArray(items) && items.length > 0 ? items : undefined,
			}),
		});
	}
	if (operation === 'getCart' || operation === 'deleteCart') {
		const id = encodePathSegment(this.getNodeParameter('cartId', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: operation === 'getCart' ? 'GET' : 'DELETE',
			endpoint: `/v2/carts/${id}`,
		});
	}
	if (operation === 'getManyCarts') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/carts', returnAll, limit });
	}
	if (operation === 'createCoupon') {
		const key = this.getNodeParameter('couponKey', itemIndex) as string;
		const name = this.getNodeParameter('couponName', itemIndex) as string;
		const opts = this.getNodeParameter('couponOptions', itemIndex, {}) as IDataObject;
		const { codes, ...rest } = opts;
		const codeList = parseCommaList(codes as string | undefined);
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: '/v2/coupons',
			body: cleanObject({
				key,
				name,
				...rest,
				codes: codeList.length > 0 ? codeList : undefined,
			}),
		});
	}
	if (operation === 'addCouponCodes') {
		const id = encodePathSegment(this.getNodeParameter('couponId', itemIndex) as string);
		const codes = parseCommaList(this.getNodeParameter('couponCodes', itemIndex, '') as string);
		const generateCount = this.getNodeParameter('generateCount', itemIndex, 0) as number;
		const generatePrefix = this.getNodeParameter('generatePrefix', itemIndex, '') as string;
		const body: IDataObject = {};
		if (codes.length > 0) {
			body.codes = codes;
		} else if (generateCount > 0) {
			body.generate = cleanObject({ count: generateCount, prefix: generatePrefix });
		} else {
			throw new NodeOperationError(
				this.getNode(),
				'Provide either explicit Codes or an Auto-Generate Count > 0.',
				{ itemIndex },
			);
		}
		return emailitApiRequest.call(this, {
			method: 'POST',
			endpoint: `/v2/coupons/${id}/codes`,
			body,
		});
	}
	if (operation === 'getCoupon' || operation === 'deleteCoupon') {
		const id = encodePathSegment(this.getNodeParameter('couponId', itemIndex) as string);
		return emailitApiRequest.call(this, {
			method: operation === 'getCoupon' ? 'GET' : 'DELETE',
			endpoint: `/v2/coupons/${id}`,
		});
	}
	if (operation === 'getManyCoupons') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		return emailitApiRequestAllItems.call(this, { endpoint: '/v2/coupons', returnAll, limit });
	}
	if (operation === 'getContactProfile') {
		const id = encodePathSegment(this.getNodeParameter('contactId', itemIndex) as string);
		return emailitApiRequest.call(this, { method: 'GET', endpoint: `/v2/contacts/${id}/commerce` });
	}
	if (operation === 'getOverview') {
		const range = this.getNodeParameter('dateRange', itemIndex, {}) as IDataObject;
		return emailitApiRequest.call(this, {
			method: 'GET',
			endpoint: '/v2/commerce/overview',
			qs: cleanObject(range),
		});
	}

	throw new NodeOperationError(this.getNode(), `Unsupported commerce operation: ${operation}`, { itemIndex });
}
