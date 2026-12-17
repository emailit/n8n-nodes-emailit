import { createHmac, timingSafeEqual } from 'crypto';
import type { IDataObject, INodePropertyOptions } from 'n8n-workflow';

export const EMAILIT_SYSTEM_EVENTS: INodePropertyOptions[] = [
	{ name: 'Audience Created', value: 'audience.created', description: 'Triggered when a new audience is created' },
	{ name: 'Audience Deleted', value: 'audience.deleted', description: 'Triggered when an audience is deleted' },
	{ name: 'Audience Updated', value: 'audience.updated', description: 'Triggered when an audience is updated' },
	{ name: 'Campaign Archived', value: 'campaign.archived', description: 'Triggered when a campaign is archived' },
	{ name: 'Campaign Canceled', value: 'campaign.canceled', description: 'Triggered when a campaign is canceled' },
	{ name: 'Campaign Created', value: 'campaign.created', description: 'Triggered when a draft campaign is created' },
	{ name: 'Campaign Deleted', value: 'campaign.deleted', description: 'Triggered when a campaign is deleted' },
	{ name: 'Campaign Queued', value: 'campaign.queued', description: 'Triggered when a campaign is queued for sending' },
	{ name: 'Campaign Scheduled', value: 'campaign.scheduled', description: 'Triggered when a campaign is scheduled' },
	{ name: 'Campaign Sending', value: 'campaign.sending', description: 'Triggered when a campaign starts sending' },
	{ name: 'Campaign Sent', value: 'campaign.sent', description: 'Triggered when a campaign finishes sending' },
	{ name: 'Campaign Testing', value: 'campaign.testing', description: 'Triggered when an A/B test campaign enters testing' },
	{ name: 'Campaign Updated', value: 'campaign.updated', description: 'Triggered when a campaign is updated' },
	{ name: 'Cart Abandoned', value: 'cart.abandoned', description: 'Triggered when an open cart becomes abandoned (eCommerce)' },
	{ name: 'Cart Updated', value: 'cart.updated', description: 'Triggered when a shopping cart is updated (eCommerce)' },
	{ name: 'Contact Created', value: 'contact.created', description: 'Triggered when a new contact is created' },
	{ name: 'Contact Deleted', value: 'contact.deleted', description: 'Triggered when a contact is deleted' },
	{ name: 'Contact Updated', value: 'contact.updated', description: 'Triggered when a contact profile, tag, or score changes' },
	{ name: 'Domain Created', value: 'domain.created', description: 'Triggered when a sending domain is added' },
	{ name: 'Domain Deleted', value: 'domain.deleted', description: 'Triggered when a sending domain is deleted' },
	{ name: 'Domain Updated', value: 'domain.updated', description: 'Triggered when a sending domain is updated' },
	{ name: 'Email Accepted', value: 'email.accepted', description: 'Triggered when an email is accepted for delivery' },
	{ name: 'Email Attempted', value: 'email.attempted', description: 'Triggered when a temporary delivery attempt occurs' },
	{ name: 'Email Bounced', value: 'email.bounced', description: 'Triggered when an email bounces' },
	{ name: 'Email Canceled', value: 'email.canceled', description: 'Triggered when a scheduled or queued email is canceled' },
	{ name: 'Email Clicked', value: 'email.clicked', description: 'Triggered when a recipient clicks a tracked link' },
	{ name: 'Email Complained', value: 'email.complained', description: 'Triggered when a recipient marks an email as spam' },
	{ name: 'Email Delivered', value: 'email.delivered', description: 'Triggered when an email is delivered to the recipient server' },
	{ name: 'Email Failed', value: 'email.failed', description: 'Triggered when email delivery fails permanently' },
	{ name: 'Email Held', value: 'email.held', description: 'Triggered when an email is held before delivery' },
	{ name: 'Email Opened (Loaded)', value: 'email.loaded', description: 'Triggered when a recipient opens a tracked email' },
	{ name: 'Email Received (Inbound)', value: 'email.received', description: 'Triggered when an inbound email is received' },
	{ name: 'Email Rejected', value: 'email.rejected', description: 'Triggered when an email is rejected' },
	{ name: 'Email Resubscribed', value: 'email.resubscribed', description: 'Triggered when a recipient resubscribes via email link' },
	{ name: 'Email Scheduled', value: 'email.scheduled', description: 'Triggered when an email is scheduled for future delivery' },
	{ name: 'Email Suppressed', value: 'email.suppressed', description: 'Triggered when sending is blocked by a suppression entry' },
	{ name: 'Email Unsubscribed', value: 'email.unsubscribed', description: 'Triggered when a recipient unsubscribes from an email' },
	{ name: 'Email Verification Created', value: 'email_verification.created', description: 'Triggered when an email verification completes' },
	{ name: 'Email Verification List Created', value: 'email_verification_list.created', description: 'Triggered when a bulk verification list is created' },
	{ name: 'Email Verification List Updated', value: 'email_verification_list.updated', description: 'Triggered when a bulk verification list updates or completes' },
	{ name: 'Email Verification Updated', value: 'email_verification.updated', description: 'Triggered when an email verification record updates' },
	{ name: 'Form Submitted', value: 'form.submitted', description: 'Triggered when a signup form receives a submission' },
	{ name: 'Order Placed', value: 'order.placed', description: 'Triggered when a new order is recorded (eCommerce)' },
	{ name: 'Order Updated', value: 'order.updated', description: 'Triggered when an order status or details change (eCommerce)' },
	{ name: 'Product Viewed', value: 'product.viewed', description: 'Triggered when a contact views a product (eCommerce)' },
	{ name: 'Segment Contact Added', value: 'segment.contact_added', description: 'Triggered when a contact enters a tracked segment' },
	{ name: 'Segment Contact Removed', value: 'segment.contact_removed', description: 'Triggered when a contact leaves a tracked segment' },
	{ name: 'Subscriber Created', value: 'subscriber.created', description: 'Triggered when a contact subscribes to an audience' },
	{ name: 'Subscriber Deleted', value: 'subscriber.deleted', description: 'Triggered when a subscriber is removed from an audience' },
	{ name: 'Subscriber Resubscribed', value: 'subscriber.resubscribed', description: 'Triggered when a previously unsubscribed contact resubscribes' },
	{ name: 'Subscriber Updated', value: 'subscriber.updated', description: 'Triggered when a subscriber status or fields change' },
	{ name: 'Suppression Created', value: 'suppression.created', description: 'Triggered when an address is added to suppressions' },
	{ name: 'Suppression Deleted', value: 'suppression.deleted', description: 'Triggered when an address is removed from suppressions' },
	{ name: 'Suppression Updated', value: 'suppression.updated', description: 'Triggered when a suppression entry is updated' },
	{ name: 'Template Created', value: 'template.created', description: 'Triggered when a template is created' },
	{ name: 'Template Deleted', value: 'template.deleted', description: 'Triggered when a template is deleted' },
	{ name: 'Template Updated', value: 'template.updated', description: 'Triggered when a template is updated' },
];

export const DEFAULT_SIGNATURE_TOLERANCE_SECONDS = 300;

export function signWebhookPayload(secret: string, timestamp: string | number, rawBody: string): string {
	return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export function verifyWebhookSignature(options: {
	secret: string;
	signature: string | undefined;
	timestamp: string | undefined;
	rawBody: string;
	toleranceSeconds?: number;
	nowSeconds?: number;
}): { valid: boolean; reason?: string } {
	const {
		secret,
		signature,
		timestamp,
		rawBody,
		toleranceSeconds = DEFAULT_SIGNATURE_TOLERANCE_SECONDS,
		nowSeconds = Math.floor(Date.now() / 1000),
	} = options;

	if (!secret) {
		return { valid: false, reason: 'Missing webhook signing secret' };
	}
	if (!signature || !timestamp) {
		return { valid: false, reason: 'Missing X-Emailit-Signature or X-Emailit-Timestamp header' };
	}

	const parsedTimestamp = Number(timestamp);
	if (!Number.isFinite(parsedTimestamp)) {
		return { valid: false, reason: 'Invalid X-Emailit-Timestamp header' };
	}
	if (toleranceSeconds > 0 && Math.abs(nowSeconds - parsedTimestamp) > toleranceSeconds) {
		return { valid: false, reason: 'Webhook timestamp outside allowed tolerance window' };
	}

	const expected = signWebhookPayload(secret, timestamp, rawBody);
	const actualBuf = Buffer.from(signature.trim(), 'utf8');
	const expectedBuf = Buffer.from(expected, 'utf8');

	if (actualBuf.length !== expectedBuf.length) {
		return { valid: false, reason: 'Webhook signature length mismatch' };
	}
	if (!timingSafeEqual(actualBuf, expectedBuf)) {
		return { valid: false, reason: 'Invalid webhook signature' };
	}

	return { valid: true };
}

export function unwrapWebhookPayload(body: unknown): IDataObject[] {
	if (Array.isArray(body)) {
		return body.filter((entry): entry is IDataObject => Boolean(entry && typeof entry === 'object'));
	}
	if (body && typeof body === 'object') {
		return [body as IDataObject];
	}
	return [];
}
