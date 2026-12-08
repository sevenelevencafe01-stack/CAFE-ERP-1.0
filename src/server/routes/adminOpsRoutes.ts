import crypto from 'node:crypto';
import { Router } from 'express';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  billOrderReferences,
  bills,
  deliveryRateSlabs,
  deliveryZones,
  diningTables,
  goodsReceipts,
  orderDiscounts,
  orderItemAddons,
  orderItems,
  orders,
  orderStatusHistory,
  paymentModes,
  payments,
  rawMaterials,
  refunds,
  roles,
  serviceChannels,
  stores,
  taxConfigurations,
  userRoles,
  users,
  wastageRecords,
} from '../../db/schema.ts';
import {
  type AuthRequest,
  requireAnyPermission,
  requireAuth,
  requirePermission,
  writeAuditLog,
} from '../../middleware/auth.ts';
import { canTransitionOrder } from '../rbac.ts';
import { broadcastEvent } from '../realtime.ts';
import { handleOrderInventoryTransition } from '../services/orderEngine.ts';

export const adminOpsRouter = Router();
adminOpsRouter.use(requireAuth);

// GET /api/v1/admin/me
adminOpsRouter.get('/me', async (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

// GET /api/v1/admin/dashboard (Real DB-queried metrics separating placed / net sales / actual collections)
adminOpsRouter.get('/dashboard', requirePermission('dashboard:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const channelFilter = typeof req.query.channel === 'string' && req.query.channel !== 'all' ? req.query.channel : null;
    const fromDate =
      typeof req.query.from === 'string' && req.query.from
        ? new Date(req.query.from)
        : new Date(new Date().setHours(0, 0, 0, 0));
    const toDate =
      typeof req.query.to === 'string' && req.query.to ? new Date(req.query.to) : new Date(Date.now() + 86400000);

    const [allOrders, allPayments, allRefunds, allGrns, allMaterials, allWastage] = await Promise.all([
      db
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.storeId, storeId),
            gte(orders.placedAt, fromDate),
            lte(orders.placedAt, toDate),
          ),
        )
        .orderBy(desc(orders.placedAt)),
      db
        .select()
        .from(payments)
        .where(and(eq(payments.storeId, storeId), gte(payments.recordedAt, fromDate), lte(payments.recordedAt, toDate))),
      db
        .select()
        .from(refunds)
        .where(and(eq(refunds.storeId, storeId), gte(refunds.refundedAt, fromDate), lte(refunds.refundedAt, toDate))),
      db
        .select()
        .from(goodsReceipts)
        .where(and(eq(goodsReceipts.storeId, storeId), eq(goodsReceipts.status, 'posted'))),
      db.select().from(rawMaterials).where(and(eq(rawMaterials.storeId, storeId), eq(rawMaterials.isActive, true))),
      db
        .select()
        .from(wastageRecords)
        .where(
          and(
            eq(wastageRecords.storeId, storeId),
            gte(wastageRecords.recordedAt, fromDate),
            lte(wastageRecords.recordedAt, toDate),
          ),
        ),
    ]);

    const filteredOrders = channelFilter ? allOrders.filter((o) => o.channel === channelFilter) : allOrders;
    const orderIds = filteredOrders.map((o) => o.id);
    const items =
      orderIds.length > 0
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
        : [];

    const completedStatuses = new Set(['completed', 'served', 'collected', 'delivered']);
    const cancelledStatuses = new Set(['cancelled', 'rejected']);

    const placedOrderValuePaise = filteredOrders
      .filter((o) => !cancelledStatuses.has(o.status))
      .reduce((s, o) => s + o.netPayablePaise, 0);

    const netSalesPaise = filteredOrders
      .filter((o) => completedStatuses.has(o.status))
      .reduce((s, o) => s + o.netPayablePaise, 0);

    const cashCollectionsPaise = allPayments
      .filter((p) => p.modeCode === 'cash')
      .reduce((s, p) => s + p.amountPaise, 0);
    const manualUpiCollectionsPaise = allPayments
      .filter((p) => p.modeCode === 'manual_upi')
      .reduce((s, p) => s + p.amountPaise, 0);
    const totalRefundsPaise = allRefunds.reduce((s, r) => s + r.amountPaise, 0);
    const actualCollectionsPaise = Math.max(0, cashCollectionsPaise + manualUpiCollectionsPaise - totalRefundsPaise);

    const unpaidBalancePaise = filteredOrders
      .filter((o) => !cancelledStatuses.has(o.status))
      .reduce((s, o) => s + Math.max(0, o.netPayablePaise - o.paidPaise + o.refundPaise), 0);

    const purchaseValuePaise = allGrns.reduce((s, g) => s + g.totalPaise, 0);
    const stockValuePaise = allMaterials.reduce(
      (s, m) => s + Math.round(m.currentStockQty * m.costPerConsumptionUnitPaise),
      0,
    );
    const lowStockItems = allMaterials.filter((m) => m.currentStockQty <= m.reorderLevelQty);
    const wastageValuePaise = allWastage.reduce((s, w) => s + w.costPaise, 0);

    const topProductMap = new Map<string, { name: string; quantity: number; revenuePaise: number }>();
    for (const item of items) {
      const prev = topProductMap.get(item.productNameSnapshot) ?? {
        name: item.productNameSnapshot,
        quantity: 0,
        revenuePaise: 0,
      };
      prev.quantity += item.quantity;
      prev.revenuePaise += item.lineSubtotalPaise;
      topProductMap.set(item.productNameSnapshot, prev);
    }
    const topProducts = [...topProductMap.values()].sort((a, b) => b.revenuePaise - a.revenuePaise).slice(0, 8);

    res.json({
      kpis: {
        totalOrders: filteredOrders.length,
        newOrders: filteredOrders.filter((o) => o.status === 'new').length,
        preparingOrders: filteredOrders.filter((o) => ['accepted', 'preparing', 'ready'].includes(o.status)).length,
        completedOrders: filteredOrders.filter((o) => completedStatuses.has(o.status)).length,
        cancelledOrders: filteredOrders.filter((o) => cancelledStatuses.has(o.status)).length,
        dineInCount: filteredOrders.filter((o) => o.channel === 'dine_in').length,
        takeawayCount: filteredOrders.filter((o) => o.channel === 'takeaway').length,
        deliveryCount: filteredOrders.filter((o) => o.channel === 'delivery').length,
        placedOrderValuePaise,
        netSalesPaise,
        actualCollectionsPaise,
        unpaidBalancePaise,
        cashCollectionsPaise,
        manualUpiCollectionsPaise,
        totalRefundsPaise,
        purchaseValuePaise,
        stockValuePaise,
        lowStockCount: lowStockItems.length,
        wastageValuePaise,
      },
      lowStockItems: lowStockItems.slice(0, 10),
      topProducts,
      recentOrders: filteredOrders.slice(0, 15),
    });
  } catch (err) {
    console.error('GET /admin/dashboard failed:', err);
    res.status(500).json({ error: 'Failed to load dashboard metrics.' });
  }
});

// ===================== CENTRAL ORDER MANAGEMENT & KDS =====================

adminOpsRouter.get('/orders', requireAnyPermission(['orders:read', 'orders:delivery']), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const status = typeof req.query.status === 'string' && req.query.status !== 'all' ? req.query.status : null;
    const channel = typeof req.query.channel === 'string' && req.query.channel !== 'all' ? req.query.channel : null;
    const isDeliveryOnly =
      req.authUser!.roles.includes('delivery_operator') && !req.authUser!.permissions.includes('orders:manage');

    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.storeId, storeId))
      .orderBy(desc(orders.placedAt))
      .limit(150);

    const filtered = rows.filter((o) => {
      if (isDeliveryOnly && o.channel !== 'delivery') return false;
      if (status && o.status !== status) return false;
      if (channel && o.channel !== channel) return false;
      return true;
    });

    const ids = filtered.map((o) => o.id);
    const [items, tables, history, discounts] = await Promise.all([
      ids.length > 0 ? db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : Promise.resolve([]),
      db.select().from(diningTables).where(eq(diningTables.storeId, storeId)),
      ids.length > 0
        ? db.select().from(orderStatusHistory).where(inArray(orderStatusHistory.orderId, ids)).orderBy(asc(orderStatusHistory.changedAt))
        : Promise.resolve([]),
      ids.length > 0 ? db.select().from(orderDiscounts).where(inArray(orderDiscounts.orderId, ids)) : Promise.resolve([]),
    ]);

    const itemIds = items.map((i) => i.id);
    const addonRows =
      itemIds.length > 0
        ? await db.select().from(orderItemAddons).where(inArray(orderItemAddons.orderItemId, itemIds))
        : [];
    const tableMap = new Map(tables.map((t) => [t.id, t]));

    res.json({
      orders: filtered.map((o) => ({
        ...o,
        table: o.tableId ? tableMap.get(o.tableId) ?? null : null,
        items: items
          .filter((i) => i.orderId === o.id)
          .map((i) => ({ ...i, addons: addonRows.filter((a) => a.orderItemId === i.id) })),
        discounts: discounts.filter((d) => d.orderId === o.id),
        history: history.filter((h) => h.orderId === o.id),
      })),
    });
  } catch (err) {
    console.error('GET /admin/orders failed:', err);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

// Sanitized KDS endpoint — strips financial PII for Kitchen Operator role
adminOpsRouter.get('/kds', requireAnyPermission(['kds:read', 'orders:read']), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const activeOrders = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        channel: orders.channel,
        status: orders.status,
        tableId: orders.tableId,
        pickupToken: orders.pickupToken,
        specialInstructions: orders.specialInstructions,
        placedAt: orders.placedAt,
        acceptedAt: orders.acceptedAt,
        preparingAt: orders.preparingAt,
        readyAt: orders.readyAt,
      })
      .from(orders)
      .where(
        and(
          eq(orders.storeId, storeId),
          inArray(orders.status, ['accepted', 'preparing', 'ready']),
        ),
      )
      .orderBy(asc(orders.placedAt));

    const ids = activeOrders.map((o) => o.id);
    const [items, tables] = await Promise.all([
      ids.length > 0
        ? db
            .select({
              id: orderItems.id,
              orderId: orderItems.orderId,
              productNameSnapshot: orderItems.productNameSnapshot,
              variantLabelSnapshot: orderItems.variantLabelSnapshot,
              quantity: orderItems.quantity,
              specialInstructions: orderItems.specialInstructions,
            })
            .from(orderItems)
            .where(inArray(orderItems.orderId, ids))
        : Promise.resolve([]),
      db.select({ id: diningTables.id, code: diningTables.code, name: diningTables.name }).from(diningTables),
    ]);

    const itemIds = items.map((i) => i.id);
    const addonRows =
      itemIds.length > 0
        ? await db
            .select({
              orderItemId: orderItemAddons.orderItemId,
              addonNameSnapshot: orderItemAddons.addonNameSnapshot,
              quantity: orderItemAddons.quantity,
            })
            .from(orderItemAddons)
            .where(inArray(orderItemAddons.orderItemId, itemIds))
        : [];
    const tableMap = new Map(tables.map((t) => [t.id, t]));

    res.json({
      tickets: activeOrders.map((o) => ({
        ...o,
        table: o.tableId ? tableMap.get(o.tableId) ?? null : null,
        items: items
          .filter((i) => i.orderId === o.id)
          .map((i) => ({ ...i, addons: addonRows.filter((a) => a.orderItemId === i.id) })),
      })),
    });
  } catch (err) {
    console.error('GET /admin/kds failed:', err);
    res.status(500).json({ error: 'Failed to load Kitchen Order Display.' });
  }
});

// POST /api/v1/admin/orders/:id/transition
adminOpsRouter.post(
  '/orders/:id/transition',
  requireAnyPermission(['orders:manage', 'kds:manage', 'orders:delivery']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { toStatus, note } = req.body as { toStatus?: string; note?: string };
      if (!toStatus) {
        res.status(400).json({ error: 'toStatus is required.' });
        return;
      }

      const [order] = await db.select().from(orders).where(eq(orders.id, id));
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      if (!canTransitionOrder(order.status, toStatus)) {
        res.status(400).json({
          error: `Cannot transition order from "${order.status}" to "${toStatus}".`,
        });
        return;
      }

      // Kitchen operator restricted to preparing / ready transitions
      if (
        !req.authUser!.permissions.includes('orders:manage') &&
        req.authUser!.permissions.includes('kds:manage') &&
        !['preparing', 'ready'].includes(toStatus)
      ) {
        res.status(403).json({ error: 'Kitchen Operators may only mark orders Preparing or Ready.' });
        return;
      }

      const now = new Date();
      const timestampPatch: Record<string, Date | string | null> = { updatedAt: now };
      if (toStatus === 'accepted') timestampPatch.acceptedAt = now;
      if (toStatus === 'preparing') timestampPatch.preparingAt = now;
      if (toStatus === 'ready') timestampPatch.readyAt = now;
      if (['completed', 'served', 'collected', 'delivered'].includes(toStatus)) {
        timestampPatch.completedAt = now;
      }
      if (['cancelled', 'rejected'].includes(toStatus)) {
        timestampPatch.cancelledAt = now;
        timestampPatch.cancelReason = note?.trim() || null;
      }

      // Note: Order status transition NEVER auto-marks paymentStatus as 'paid'
      const [updated] = await db
        .update(orders)
        .set({ status: toStatus, ...timestampPatch })
        .where(eq(orders.id, id))
        .returning();

      await db.insert(orderStatusHistory).values({
        orderId: id,
        fromStatus: order.status,
        toStatus,
        changedBy: req.authUser!.id,
        note: note?.trim() || null,
      });

      // Trigger controlled BOM inventory reservation / consumption / release
      await handleOrderInventoryTransition({
        storeId: req.authUser!.storeId,
        orderId: id,
        toStatus,
        actorUserId: req.authUser!.id,
      });

      await writeAuditLog({
        storeId: req.authUser!.storeId,
        actorUserId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: `order_transition_${toStatus}`,
        entityType: 'order',
        entityId: id,
        beforeJson: { status: order.status },
        afterJson: { status: toStatus, note },
        ipAddress: req.ip,
      });

      broadcastEvent('admin', 'order:status_changed', { orderId: id, orderNumber: order.orderNumber, status: toStatus });
      broadcastEvent('kds', 'order:status_changed', { orderId: id, orderNumber: order.orderNumber, status: toStatus });
      broadcastEvent(`order:${order.trackingToken}`, 'order:status_changed', { status: toStatus });

      res.json({ order: updated });
    } catch (err) {
      console.error('POST /admin/orders/:id/transition failed:', err);
      res.status(500).json({ error: 'Failed to update order status.' });
    }
  },
);

// ===================== BILLS, MANUAL PAYMENTS & REFUNDS (NO GATEWAY) =====================

adminOpsRouter.get('/payments', requirePermission('payments:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [billRows, paymentRows, refundRows, modeRows, billLinks] = await Promise.all([
      db.select().from(bills).where(eq(bills.storeId, storeId)).orderBy(desc(bills.createdAt)).limit(100),
      db.select().from(payments).where(eq(payments.storeId, storeId)).orderBy(desc(payments.recordedAt)).limit(150),
      db.select().from(refunds).where(eq(refunds.storeId, storeId)).orderBy(desc(refunds.refundedAt)).limit(100),
      db.select().from(paymentModes).where(eq(paymentModes.storeId, storeId)).orderBy(asc(paymentModes.displayOrder)),
      db.select().from(billOrderReferences),
    ]);

    res.json({
      bills: billRows.map((b) => ({
        ...b,
        orderIds: billLinks.filter((l) => l.billId === b.id).map((l) => l.orderId),
      })),
      payments: paymentRows,
      refunds: refundRows,
      paymentModes: modeRows,
    });
  } catch (err) {
    console.error('GET /admin/payments failed:', err);
    res.status(500).json({ error: 'Failed to load payment records.' });
  }
});

adminOpsRouter.post('/payments', requirePermission('payments:record'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const { orderId, billId, modeCode, amountPaise, referenceNumber, notes } = req.body;
    const amount = Math.round(Number(amountPaise ?? 0));
    if (amount <= 0) {
      res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      return;
    }

    const [mode] = await db
      .select()
      .from(paymentModes)
      .where(
        and(
          eq(paymentModes.storeId, storeId),
          eq(paymentModes.code, String(modeCode || 'cash')),
          eq(paymentModes.isEnabled, true),
        ),
      );
    if (!mode) {
      res.status(400).json({ error: 'Selected manual payment mode is invalid or disabled.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      let resolvedBillId: number | null = billId ? Number(billId) : null;
      let resolvedOrderId: number | null = orderId ? Number(orderId) : null;

      if (!resolvedBillId && resolvedOrderId) {
        const [link] = await tx
          .select()
          .from(billOrderReferences)
          .where(eq(billOrderReferences.orderId, resolvedOrderId));
        resolvedBillId = link?.billId ?? null;
      }

      const [payRow] = await tx
        .insert(payments)
        .values({
          storeId,
          billId: resolvedBillId,
          orderId: resolvedOrderId,
          paymentModeId: mode.id,
          modeCode: mode.code,
          amountPaise: amount,
          referenceNumber: referenceNumber?.trim() || null,
          notes: notes?.trim() || null,
          recordedBy: req.authUser!.id,
        })
        .returning();

      if (resolvedBillId) {
        const [bill] = await tx.select().from(bills).where(eq(bills.id, resolvedBillId));
        if (bill) {
          const newPaid = bill.paidPaise + amount;
          const netCollected = newPaid - bill.refundPaise;
          const outstanding = Math.max(0, bill.netBillPaise - netCollected);
          const status =
            outstanding === 0 && bill.netBillPaise > 0
              ? 'paid'
              : netCollected > 0
                ? 'partially_paid'
                : 'unpaid';

          await tx
            .update(bills)
            .set({ paidPaise: newPaid, outstandingPaise: outstanding, paymentStatus: status, updatedAt: new Date() })
            .where(eq(bills.id, bill.id));

          // Sync linked order(s) payment status
          const links = await tx.select().from(billOrderReferences).where(eq(billOrderReferences.billId, bill.id));
          for (const l of links) {
            const [ord] = await tx.select().from(orders).where(eq(orders.id, l.orderId));
            if (ord) {
              const ordPaid = status === 'paid' ? ord.netPayablePaise : Math.min(ord.netPayablePaise, ord.paidPaise + amount);
              await tx
                .update(orders)
                .set({ paidPaise: ordPaid, paymentStatus: status, updatedAt: new Date() })
                .where(eq(orders.id, ord.id));
            }
          }
        }
      } else if (resolvedOrderId) {
        const [ord] = await tx.select().from(orders).where(eq(orders.id, resolvedOrderId));
        if (ord) {
          const newPaid = ord.paidPaise + amount;
          const status = newPaid - ord.refundPaise >= ord.netPayablePaise ? 'paid' : 'partially_paid';
          await tx
            .update(orders)
            .set({ paidPaise: newPaid, paymentStatus: status, updatedAt: new Date() })
            .where(eq(orders.id, ord.id));
        }
      }

      return payRow;
    });

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'payment_recorded',
      entityType: 'payment',
      entityId: result.id,
      afterJson: result,
      ipAddress: req.ip,
    });
    broadcastEvent('admin', 'payment:recorded', { paymentId: result.id, amountPaise: amount });
    res.status(201).json({ payment: result });
  } catch (err) {
    console.error('POST /admin/payments failed:', err);
    res.status(400).json({ error: 'Failed to record manual payment.' });
  }
});

adminOpsRouter.post('/payments/:id/refund', requirePermission('payments:refund'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const paymentId = Number(req.params.id);
    const { amountPaise, reason } = req.body;
    const amount = Math.round(Number(amountPaise ?? 0));
    if (amount <= 0 || !reason?.trim()) {
      res.status(400).json({ error: 'Positive refund amount and reason are required.' });
      return;
    }

    const [payRow] = await db.select().from(payments).where(eq(payments.id, paymentId));
    if (!payRow) {
      res.status(404).json({ error: 'Original payment not found.' });
      return;
    }

    const refund = await db.transaction(async (tx) => {
      const [refRow] = await tx
        .insert(refunds)
        .values({
          storeId,
          paymentId,
          billId: payRow.billId,
          orderId: payRow.orderId,
          amountPaise: amount,
          reason: reason.trim(),
          approvedBy: req.authUser!.id,
        })
        .returning();

      if (payRow.billId) {
        const [bill] = await tx.select().from(bills).where(eq(bills.id, payRow.billId));
        if (bill) {
          const newRefund = bill.refundPaise + amount;
          const status = newRefund >= bill.paidPaise ? 'refunded' : 'partially_refunded';
          const outstanding = Math.max(0, bill.netBillPaise - (bill.paidPaise - newRefund));
          await tx
            .update(bills)
            .set({ refundPaise: newRefund, outstandingPaise: outstanding, paymentStatus: status, updatedAt: new Date() })
            .where(eq(bills.id, bill.id));

          const links = await tx.select().from(billOrderReferences).where(eq(billOrderReferences.billId, bill.id));
          for (const l of links) {
            await tx
              .update(orders)
              .set({ refundPaise: sql`${orders.refundPaise} + ${amount}`, paymentStatus: status, updatedAt: new Date() })
              .where(eq(orders.id, l.orderId));
          }
        }
      }
      return refRow;
    });

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'refund_recorded',
      entityType: 'refund',
      entityId: refund.id,
      afterJson: refund,
      ipAddress: req.ip,
    });
    res.status(201).json({ refund });
  } catch (err) {
    console.error('POST /admin/payments/:id/refund failed:', err);
    res.status(400).json({ error: 'Failed to record refund.' });
  }
});

// ===================== DINING TABLES & QR CODES =====================

adminOpsRouter.get('/tables', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const rows = await db
      .select()
      .from(diningTables)
      .where(eq(diningTables.storeId, storeId))
      .orderBy(asc(diningTables.code));

    const baseUrl = process.env.APP_URL || 'https://www.sevenelevencafe.com';
    const enriched = await Promise.all(
      rows.map(async (t) => {
        const tableUrl = `${baseUrl.replace(/\/$/, '')}/menu/?channel=dine_in&tableToken=${t.qrToken}`;
        const qrDataUrl = await QRCode.toDataURL(tableUrl, { width: 220, margin: 1 });
        return { ...t, tableUrl, qrDataUrl };
      }),
    );
    res.json({ tables: enriched });
  } catch (err) {
    console.error('GET /admin/tables failed:', err);
    res.status(500).json({ error: 'Failed to load tables.' });
  }
});

adminOpsRouter.post('/tables', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const code = String(b.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Table code is required.' });
      return;
    }
    const [created] = await db
      .insert(diningTables)
      .values({
        storeId: req.authUser!.storeId,
        code,
        name: b.name?.trim() || `Table ${code}`,
        capacity: Number(b.capacity ?? 4),
        area: b.area?.trim() || 'Main Dining',
        qrToken: crypto.randomBytes(16).toString('hex'),
        isActive: b.isActive !== false,
      })
      .returning();
    res.status(201).json({ table: created });
  } catch (err) {
    console.error('POST /admin/tables failed:', err);
    res.status(400).json({ error: 'Failed to create dining table.' });
  }
});

adminOpsRouter.patch('/tables/:id', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(diningTables).where(eq(diningTables.id, id));
    if (!before) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(diningTables)
      .set({
        name: b.name ?? before.name,
        capacity: b.capacity !== undefined ? Number(b.capacity) : before.capacity,
        area: b.area ?? before.area,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
      })
      .where(eq(diningTables.id, id))
      .returning();
    res.json({ table: updated });
  } catch (err) {
    console.error('PATCH /admin/tables/:id failed:', err);
    res.status(400).json({ error: 'Failed to update table.' });
  }
});

// ===================== SERVICE CHANNELS & DELIVERY ZONES =====================

adminOpsRouter.get('/service-channels', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
    const channels = await db
      .select()
      .from(serviceChannels)
      .where(eq(serviceChannels.storeId, storeId))
      .orderBy(asc(serviceChannels.id));
    res.json({ store, channels });
  } catch (err) {
    console.error('GET /admin/service-channels failed:', err);
    res.status(500).json({ error: 'Failed to load service channels.' });
  }
});

adminOpsRouter.patch('/service-channels/:channel', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const channelName = req.params.channel;
    const [before] = await db
      .select()
      .from(serviceChannels)
      .where(and(eq(serviceChannels.storeId, storeId), eq(serviceChannels.channel, channelName)));
    if (!before) {
      res.status(404).json({ error: 'Service channel not found.' });
      return;
    }

    const b = req.body;
    const [updated] = await db
      .update(serviceChannels)
      .set({
        isEnabled: b.isEnabled !== undefined ? Boolean(b.isEnabled) : before.isEnabled,
        isPaused: b.isPaused !== undefined ? Boolean(b.isPaused) : before.isPaused,
        closureMessage: b.closureMessage !== undefined ? b.closureMessage : before.closureMessage,
        minOrderPaise:
          b.minOrderPaise !== undefined ? Math.max(0, Math.round(Number(b.minOrderPaise))) : before.minOrderPaise,
        pickupEstimateMins:
          b.pickupEstimateMins !== undefined
            ? b.pickupEstimateMins === null
              ? null
              : Number(b.pickupEstimateMins)
            : before.pickupEstimateMins,
        deliveryEstimateMins:
          b.deliveryEstimateMins !== undefined
            ? b.deliveryEstimateMins === null
              ? null
              : Number(b.deliveryEstimateMins)
            : before.deliveryEstimateMins,
        allowScheduled: b.allowScheduled !== undefined ? Boolean(b.allowScheduled) : before.allowScheduled,
        updatedAt: new Date(),
      })
      .where(eq(serviceChannels.id, before.id))
      .returning();

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'channel_updated',
      entityType: 'service_channel',
      entityId: channelName,
      beforeJson: before,
      afterJson: updated,
      ipAddress: req.ip,
    });
    broadcastEvent('public', 'channel:updated', { channel: channelName, isEnabled: updated.isEnabled });
    res.json({ channel: updated });
  } catch (err) {
    console.error('PATCH /admin/service-channels failed:', err);
    res.status(400).json({ error: 'Failed to update service channel.' });
  }
});

adminOpsRouter.get('/delivery-zones', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
    const zones = await db
      .select()
      .from(deliveryZones)
      .where(eq(deliveryZones.storeId, storeId))
      .orderBy(asc(deliveryZones.id));
    const slabs = await db.select().from(deliveryRateSlabs);
    res.json({
      storeCoordinates: { latitude: store?.latitude ?? null, longitude: store?.longitude ?? null },
      zones: zones.map((z) => ({ ...z, slabs: slabs.filter((s) => s.deliveryZoneId === z.id) })),
    });
  } catch (err) {
    console.error('GET /admin/delivery-zones failed:', err);
    res.status(500).json({ error: 'Failed to load delivery zones.' });
  }
});

adminOpsRouter.post('/delivery-zones', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const [zone] = await db
      .insert(deliveryZones)
      .values({
        storeId: req.authUser!.storeId,
        name: String(b.name).trim(),
        zoneType: b.zoneType || 'pincode',
        radiusKm: b.radiusKm != null ? Number(b.radiusKm) : null,
        pinCodesJson: Array.isArray(b.pinCodes) ? b.pinCodes : [],
        areasJson: Array.isArray(b.areas) ? b.areas : [],
        isBlocked: Boolean(b.isBlocked),
        baseChargePaise: Math.max(0, Math.round(Number(b.baseChargePaise ?? 0))),
        minOrderPaise: Math.max(0, Math.round(Number(b.minOrderPaise ?? 0))),
        freeDeliveryThresholdPaise:
          b.freeDeliveryThresholdPaise != null ? Math.round(Number(b.freeDeliveryThresholdPaise)) : null,
        isActive: b.isActive !== false,
      })
      .returning();

    if (Array.isArray(b.slabs)) {
      for (const s of b.slabs) {
        await db.insert(deliveryRateSlabs).values({
          deliveryZoneId: zone.id,
          minKm: Number(s.minKm ?? 0),
          maxKm: Number(s.maxKm ?? 5),
          chargePaise: Math.round(Number(s.chargePaise ?? 0)),
          minOrderPaise: Math.round(Number(s.minOrderPaise ?? 0)),
          freeThresholdPaise: s.freeThresholdPaise != null ? Math.round(Number(s.freeThresholdPaise)) : null,
        });
      }
    }
    res.status(201).json({ zone });
  } catch (err) {
    console.error('POST /admin/delivery-zones failed:', err);
    res.status(400).json({ error: 'Failed to create delivery zone.' });
  }
});

adminOpsRouter.patch('/delivery-zones/:id', requirePermission('channels:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(deliveryZones).where(eq(deliveryZones.id, id));
    if (!before) {
      res.status(404).json({ error: 'Delivery zone not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(deliveryZones)
      .set({
        name: b.name ?? before.name,
        radiusKm: b.radiusKm !== undefined ? (b.radiusKm == null ? null : Number(b.radiusKm)) : before.radiusKm,
        pinCodesJson: Array.isArray(b.pinCodes) ? b.pinCodes : before.pinCodesJson,
        areasJson: Array.isArray(b.areas) ? b.areas : before.areasJson,
        isBlocked: b.isBlocked !== undefined ? Boolean(b.isBlocked) : before.isBlocked,
        baseChargePaise:
          b.baseChargePaise !== undefined ? Math.round(Number(b.baseChargePaise)) : before.baseChargePaise,
        minOrderPaise: b.minOrderPaise !== undefined ? Math.round(Number(b.minOrderPaise)) : before.minOrderPaise,
        freeDeliveryThresholdPaise:
          b.freeDeliveryThresholdPaise !== undefined
            ? b.freeDeliveryThresholdPaise == null
              ? null
              : Math.round(Number(b.freeDeliveryThresholdPaise))
            : before.freeDeliveryThresholdPaise,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(deliveryZones.id, id))
      .returning();
    res.json({ zone: updated });
  } catch (err) {
    console.error('PATCH /admin/delivery-zones/:id failed:', err);
    res.status(400).json({ error: 'Failed to update delivery zone.' });
  }
});

// ===================== USERS, ROLES, SETTINGS & AUDIT LOGS =====================

adminOpsRouter.get('/users', requirePermission('users:manage'), async (_req, res) => {
  try {
    const [userRows, roleRows, assignments] = await Promise.all([
      db.select().from(users).orderBy(asc(users.id)),
      db.select().from(roles).orderBy(asc(roles.id)),
      db.select().from(userRoles),
    ]);
    const roleMap = new Map(roleRows.map((r) => [r.id, r]));
    res.json({
      users: userRows.map((u) => ({
        ...u,
        roles: assignments
          .filter((a) => a.userId === u.id)
          .map((a) => roleMap.get(a.roleId))
          .filter(Boolean),
      })),
      roles: roleRows,
    });
  } catch (err) {
    console.error('GET /admin/users failed:', err);
    res.status(500).json({ error: 'Failed to load staff users.' });
  }
});

adminOpsRouter.post('/users/:id/roles', requirePermission('users:manage'), async (req: AuthRequest, res) => {
  try {
    const userId = Number(req.params.id);
    const { roleCodes } = req.body as { roleCodes?: string[] };
    if (!Array.isArray(roleCodes)) {
      res.status(400).json({ error: 'roleCodes array is required.' });
      return;
    }
    const storeId = req.authUser!.storeId;
    const roleRows = roleCodes.length > 0 ? await db.select().from(roles).where(inArray(roles.code, roleCodes)) : [];

    await db.delete(userRoles).where(eq(userRoles.userId, userId));
    for (const r of roleRows) {
      await db.insert(userRoles).values({ userId, roleId: r.id, storeId }).onConflictDoNothing();
    }

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'roles_updated',
      entityType: 'user',
      entityId: userId,
      afterJson: { roleCodes },
      ipAddress: req.ip,
    });
    res.json({ ok: true, roleCodes });
  } catch (err) {
    console.error('POST /admin/users/:id/roles failed:', err);
    res.status(400).json({ error: 'Failed to update staff roles.' });
  }
});

adminOpsRouter.get('/settings', requirePermission('settings:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
    const [taxes, modes] = await Promise.all([
      db.select().from(taxConfigurations).where(eq(taxConfigurations.storeId, storeId)),
      db.select().from(paymentModes).where(eq(paymentModes.storeId, storeId)).orderBy(asc(paymentModes.displayOrder)),
    ]);
    res.json({ store, taxConfigurations: taxes, paymentModes: modes });
  } catch (err) {
    console.error('GET /admin/settings failed:', err);
    res.status(500).json({ error: 'Failed to load store settings.' });
  }
});

adminOpsRouter.patch('/settings/store', requirePermission('settings:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [before] = await db.select().from(stores).where(eq(stores.id, storeId));
    if (!before) {
      res.status(404).json({ error: 'Store not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(stores)
      .set({
        name: b.name ?? before.name,
        fullName: b.fullName ?? before.fullName,
        phone: b.phone ?? before.phone,
        whatsapp: b.whatsapp ?? before.whatsapp,
        address: b.address ?? before.address,
        latitude: b.latitude !== undefined ? (b.latitude == null ? null : Number(b.latitude)) : before.latitude,
        longitude: b.longitude !== undefined ? (b.longitude == null ? null : Number(b.longitude)) : before.longitude,
        isOpen: b.isOpen !== undefined ? Boolean(b.isOpen) : before.isOpen,
        temporaryClosureMessage:
          b.temporaryClosureMessage !== undefined ? b.temporaryClosureMessage : before.temporaryClosureMessage,
        updatedAt: new Date(),
      })
      .where(eq(stores.id, storeId))
      .returning();

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'store_settings_updated',
      entityType: 'store',
      entityId: storeId,
      beforeJson: before,
      afterJson: updated,
      ipAddress: req.ip,
    });
    res.json({ store: updated });
  } catch (err) {
    console.error('PATCH /admin/settings/store failed:', err);
    res.status(400).json({ error: 'Failed to update store settings.' });
  }
});

adminOpsRouter.patch('/settings/tax/:id', requirePermission('settings:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(taxConfigurations).where(eq(taxConfigurations.id, id));
    if (!before) {
      res.status(404).json({ error: 'Tax configuration not found.' });
      return;
    }
    const b = req.body;
    const rateBps = b.rateBps !== undefined ? Math.max(0, Math.round(Number(b.rateBps))) : before.rateBps;
    const [updated] = await db
      .update(taxConfigurations)
      .set({
        name: b.name ?? before.name,
        rateBps,
        cgstBps: b.cgstBps !== undefined ? Math.round(Number(b.cgstBps)) : Math.floor(rateBps / 2),
        sgstBps: b.sgstBps !== undefined ? Math.round(Number(b.sgstBps)) : Math.ceil(rateBps / 2),
        isInclusive: b.isInclusive !== undefined ? Boolean(b.isInclusive) : before.isInclusive,
        approvedByOwner: b.approvedByOwner !== undefined ? Boolean(b.approvedByOwner) : before.approvedByOwner,
      })
      .where(eq(taxConfigurations.id, id))
      .returning();
    res.json({ tax: updated });
  } catch (err) {
    console.error('PATCH /admin/settings/tax/:id failed:', err);
    res.status(400).json({ error: 'Failed to update tax configuration.' });
  }
});

adminOpsRouter.get('/audit-logs', requirePermission('audit:read'), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.storeId, req.authUser!.storeId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(150);
    res.json({ logs: rows });
  } catch (err) {
    console.error('GET /admin/audit-logs failed:', err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});
