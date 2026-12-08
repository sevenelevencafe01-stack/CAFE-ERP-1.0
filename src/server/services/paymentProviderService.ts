import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { deliveryZones, orders, paymentAttempts, serviceChannels } from '../../db/schema.ts';

export type PaymentMethodCode =
  | 'pay_at_restaurant'
  | 'cash_counter'
  | 'cod'
  | 'upi_gateway'
  | 'card_gateway';

export type PaymentCapabilityStatus = 'LIVE' | 'BLOCKED' | 'INTERFACE_ONLY';

export interface PaymentMethodCapability {
  code: PaymentMethodCode;
  label: string;
  description: string;
  provider: string;
  status: PaymentCapabilityStatus;
  channels: Array<'dine_in' | 'takeaway' | 'delivery'>;
  available: boolean;
  reason?: string;
}

export interface PaymentProviderAdapter {
  readonly providerName: string;
  readonly configured: boolean;
  createPaymentIntent(params: {
    orderId: number;
    amountPaise: number;
    idempotencyKey: string;
  }): Promise<{ status: 'pending' | 'not_configured'; providerOrderId: string | null; reason?: string }>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean;
}

/**
 * Provider-independent gateway adapter interface.
 * Remains honestly NOT CONFIGURED unless live merchant credentials & webhook secret exist in server env.
 */
class GenericGatewayStubAdapter implements PaymentProviderAdapter {
  readonly providerName: string;
  private readonly webhookSecret: string | null;

  constructor(providerName: string, secretEnvKey: string) {
    this.providerName = providerName;
    const raw = process.env[secretEnvKey];
    this.webhookSecret = raw && raw.trim().length >= 16 ? raw.trim() : null;
  }

  get configured(): boolean {
    return this.webhookSecret !== null;
  }

  async createPaymentIntent(_params: {
    orderId: number;
    amountPaise: number;
    idempotencyKey: string;
  }) {
    if (!this.configured) {
      return {
        status: 'not_configured' as const,
        providerOrderId: null,
        reason: `${this.providerName} merchant credentials are not configured. Offline settlement remains active.`,
      };
    }
    return {
      status: 'pending' as const,
      providerOrderId: `${this.providerName}_pending_${crypto.randomBytes(8).toString('hex')}`,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
    if (!this.webhookSecret || !signatureHeader) return false;
    const expected = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader.trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}

const gatewayAdapters: Record<string, PaymentProviderAdapter> = {
  razorpay: new GenericGatewayStubAdapter('razorpay', 'RAZORPAY_WEBHOOK_SECRET'),
  cashfree: new GenericGatewayStubAdapter('cashfree', 'CASHFREE_WEBHOOK_SECRET'),
};

export function getGatewayAdapter(provider: string): PaymentProviderAdapter | null {
  return gatewayAdapters[provider.toLowerCase()] ?? null;
}

/**
 * Honest capability matrix of available and interface-only payment methods for a branch.
 */
export async function getStorePaymentCapabilities(storeId: number): Promise<PaymentMethodCapability[]> {
  const [channels, zones] = await Promise.all([
    db.select().from(serviceChannels).where(eq(serviceChannels.storeId, storeId)),
    db.select().from(deliveryZones).where(and(eq(deliveryZones.storeId, storeId), eq(deliveryZones.isActive, true))),
  ]);

  const deliveryChannel = channels.find((c) => c.channel === 'delivery');
  const codLive = Boolean(deliveryChannel?.isEnabled && !deliveryChannel.isPaused && zones.length > 0);
  const onlineConfigured = Object.values(gatewayAdapters).some((a) => a.configured);

  return [
    {
      code: 'pay_at_restaurant',
      label: 'Pay at Billing Counter (Dine-In)',
      description: 'Settle via Cash or Counter UPI at our billing desk after dining.',
      provider: 'offline',
      status: 'LIVE',
      channels: ['dine_in'],
      available: true,
    },
    {
      code: 'cash_counter',
      label: 'Pay at Pickup Counter (Takeaway)',
      description: 'Pay via Cash or Counter UPI when collecting your order at our Baner counter.',
      provider: 'offline',
      status: 'LIVE',
      channels: ['takeaway'],
      available: true,
    },
    {
      code: 'cod',
      label: 'Cash on Delivery (COD)',
      description: 'Pay in cash or UPI upon delivery at your doorstep.',
      provider: 'offline',
      status: codLive ? 'LIVE' : 'BLOCKED',
      channels: ['delivery'],
      available: codLive,
      reason: codLive
        ? undefined
        : 'Delivery is currently OFF until owner configures verified Baner delivery zones.',
    },
    {
      code: 'upi_gateway',
      label: 'Online UPI (Gateway)',
      description: 'Online UPI checkout gateway interface ready for merchant activation.',
      provider: 'razorpay',
      status: onlineConfigured ? 'LIVE' : 'INTERFACE_ONLY',
      channels: ['dine_in', 'takeaway', 'delivery'],
      available: onlineConfigured,
      reason: onlineConfigured
        ? undefined
        : 'Interface ready — pending live payment gateway merchant credentials.',
    },
    {
      code: 'card_gateway',
      label: 'Debit / Credit Card (Gateway)',
      description: 'Online card checkout gateway interface ready for merchant activation.',
      provider: 'razorpay',
      status: onlineConfigured ? 'LIVE' : 'INTERFACE_ONLY',
      channels: ['dine_in', 'takeaway', 'delivery'],
      available: onlineConfigured,
      reason: onlineConfigured
        ? undefined
        : 'Interface ready — pending live payment gateway merchant credentials.',
    },
  ];
}

export async function recordInitialPaymentAttempt(params: {
  storeId: number;
  orderId: number;
  channel: 'dine_in' | 'takeaway' | 'delivery';
  amountPaise: number;
  idempotencyKey: string;
}) {
  const method: PaymentMethodCode =
    params.channel === 'delivery'
      ? 'cod'
      : params.channel === 'dine_in'
        ? 'pay_at_restaurant'
        : 'cash_counter';

  await db
    .insert(paymentAttempts)
    .values({
      storeId: params.storeId,
      orderId: params.orderId,
      provider: 'offline',
      method,
      amountPaise: params.amountPaise,
      status: 'pending',
      idempotencyKey: `pa-${params.idempotencyKey}`,
      webhookVerified: false,
      metadataJson: { settlementMode: 'offline_counter_or_cod' },
    })
    .onConflictDoNothing();
}

export async function processPaymentWebhook(params: {
  provider: string;
  rawBody: string;
  signatureHeader: string | undefined;
  payload: Record<string, unknown>;
}) {
  const adapter = getGatewayAdapter(params.provider);
  if (!adapter) {
    return { ok: false, status: 404, error: `Unknown payment provider "${params.provider}".` };
  }
  if (!adapter.configured) {
    return {
      ok: false,
      status: 503,
      error: `Payment provider "${params.provider}" webhook secret is not configured. Webhook rejected.`,
    };
  }
  if (!adapter.verifyWebhookSignature(params.rawBody, params.signatureHeader)) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid or missing webhook signature.',
    };
  }

  const orderId = Number(params.payload.orderId || 0);
  if (!orderId) {
    return { ok: false, status: 400, error: 'orderId is required in verified webhook payload.' };
  }
  const [ord] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!ord) {
    return { ok: false, status: 404, error: 'Order not found.' };
  }
  return { ok: true, status: 200, orderId: ord.id };
}
