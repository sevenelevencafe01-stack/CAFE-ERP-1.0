import crypto from 'node:crypto';
import { Router } from 'express';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  categories,
  expenseCategories,
  expenses,
  goodsReceiptItems,
  goodsReceipts,
  inventoryBatches,
  inventoryLocations,
  orderDiscounts,
  orderItems,
  orders,
  payments,
  products,
  purchaseInvoices,
  purchaseOrderItems,
  purchaseOrders,
  purchaseReturns,
  rawMaterials,
  recipeIngredients,
  recipes,
  recipeVersions,
  stockCounts,
  stockMovements,
  supplierPayments,
  suppliers,
  units,
  wastageRecords,
} from '../../db/schema.ts';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  writeAuditLog,
} from '../../middleware/auth.ts';

export const adminSupplyRouter = Router();
adminSupplyRouter.use(requireAuth);

// ===================== SUPPLIERS =====================

adminSupplyRouter.get('/suppliers', requirePermission('purchases:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [supRows, invRows, payRows] = await Promise.all([
      db.select().from(suppliers).where(eq(suppliers.storeId, storeId)).orderBy(asc(suppliers.name)),
      db.select().from(purchaseInvoices).where(eq(purchaseInvoices.storeId, storeId)),
      db.select().from(supplierPayments).where(eq(supplierPayments.storeId, storeId)),
    ]);

    res.json({
      suppliers: supRows.map((s) => {
        const totalInvoicedPaise = invRows
          .filter((i) => i.supplierId === s.id && i.status !== 'cancelled')
          .reduce((sum, i) => sum + i.totalPaise, 0);
        const totalPaidPaise = payRows
          .filter((p) => p.supplierId === s.id)
          .reduce((sum, p) => sum + p.amountPaise, 0);
        return {
          ...s,
          totalInvoicedPaise,
          totalPaidPaise,
          outstandingPaise: s.openingBalancePaise + totalInvoicedPaise - totalPaidPaise,
        };
      }),
    });
  } catch (err) {
    console.error('GET /admin/suppliers failed:', err);
    res.status(500).json({ error: 'Failed to load suppliers.' });
  }
});

adminSupplyRouter.post('/suppliers', requirePermission('purchases:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const code = b.code?.trim().toUpperCase() || `SUP-${crypto.randomInt(1000, 9999)}`;
    const [created] = await db
      .insert(suppliers)
      .values({
        storeId: req.authUser!.storeId,
        code,
        name: String(b.name).trim(),
        contactPerson: b.contactPerson?.trim() || null,
        phone: b.phone?.trim() || null,
        address: b.address?.trim() || null,
        taxNumber: b.taxNumber?.trim() || null,
        openingBalancePaise: Math.round(Number(b.openingBalancePaise ?? 0)),
        paymentTerms: b.paymentTerms?.trim() || null,
        isActive: b.isActive !== false,
      })
      .returning();
    res.status(201).json({ supplier: created });
  } catch (err) {
    console.error('POST /admin/suppliers failed:', err);
    res.status(400).json({ error: 'Failed to create supplier.' });
  }
});

adminSupplyRouter.patch('/suppliers/:id', requirePermission('purchases:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [before] = await db.select().from(suppliers).where(eq(suppliers.id, id));
    if (!before) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    const b = req.body;
    const [updated] = await db
      .update(suppliers)
      .set({
        name: b.name ?? before.name,
        contactPerson: b.contactPerson !== undefined ? b.contactPerson : before.contactPerson,
        phone: b.phone !== undefined ? b.phone : before.phone,
        address: b.address !== undefined ? b.address : before.address,
        paymentTerms: b.paymentTerms !== undefined ? b.paymentTerms : before.paymentTerms,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : before.isActive,
        updatedAt: new Date(),
      })
      .where(eq(suppliers.id, id))
      .returning();
    res.json({ supplier: updated });
  } catch (err) {
    console.error('PATCH /admin/suppliers/:id failed:', err);
    res.status(400).json({ error: 'Failed to update supplier.' });
  }
});

// ===================== RAW MATERIALS & UNITS =====================

adminSupplyRouter.get('/raw-materials', requirePermission('inventory:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [mats, unitRows, locs] = await Promise.all([
      db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)).orderBy(asc(rawMaterials.name)),
      db.select().from(units).orderBy(asc(units.code)),
      db.select().from(inventoryLocations).where(eq(inventoryLocations.storeId, storeId)),
    ]);
    const unitMap = new Map(unitRows.map((u) => [u.id, u]));
    res.json({
      rawMaterials: mats.map((m) => ({
        ...m,
        availableStockQty: Math.max(0, m.currentStockQty - m.reservedStockQty),
        purchaseUnitCode: unitMap.get(m.purchaseUnitId)?.code ?? '',
        consumptionUnitCode: unitMap.get(m.consumptionUnitId)?.code ?? '',
      })),
      units: unitRows,
      locations: locs,
    });
  } catch (err) {
    console.error('GET /admin/raw-materials failed:', err);
    res.status(500).json({ error: 'Failed to load raw materials.' });
  }
});

adminSupplyRouter.post('/raw-materials', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const conv = Math.max(0.0001, Number(b.conversionFactor ?? 1));
    const purRatePaise = Math.max(0, Math.round(Number(b.purchaseRatePaise ?? b.unitCostPaise ?? 0)));
    const costPerConsPaise = Math.round(purRatePaise / conv);
    const purUnitId = Number(b.purchaseUnitId || b.unitId || 1);
    const consUnitId = Number(b.consumptionUnitId || b.unitId || purUnitId);

    const [created] = await db
      .insert(rawMaterials)
      .values({
        storeId: req.authUser!.storeId,
        code: b.code?.trim().toUpperCase() || `RM-${crypto.randomInt(1000, 9999)}`,
        name: String(b.name).trim(),
        category: b.category || 'vegetables',
        purchaseUnitId: purUnitId,
        baseUnitId: b.baseUnitId ? Number(b.baseUnitId) : consUnitId,
        consumptionUnitId: consUnitId,
        conversionFactor: conv,
        purchaseRatePaise: purRatePaise,
        costPerConsumptionUnitPaise: costPerConsPaise,
        wastageAllowanceBps: Math.max(0, Math.round(Number(b.wastageAllowanceBps ?? 0))),
        currentStockQty: 0, // Never assume opening stock automatically; use opening stock transaction
        reservedStockQty: 0,
        minStockQty: Number(b.minStockQty ?? 0),
        reorderLevelQty: Number(b.reorderLevelQty ?? 0),
        storageLocation: b.storageLocation?.trim() || 'Main Kitchen Store',
        storageInstructions: b.storageInstructions?.trim() || null,
        shelfLifeDays: b.shelfLifeDays ? Number(b.shelfLifeDays) : null,
        defaultSupplierId: b.defaultSupplierId ? Number(b.defaultSupplierId) : null,
        trackBatch: Boolean(b.trackBatch),
        trackExpiry: Boolean(b.trackExpiry),
        isActive: true,
      })
      .returning();

    res.status(201).json({ rawMaterial: created });
  } catch (err) {
    console.error('POST /admin/raw-materials failed:', err);
    res.status(400).json({ error: 'Failed to create raw material.' });
  }
});

// ===================== PURCHASES & GRN (STOCK POSTS ONLY ON GRN) =====================

adminSupplyRouter.get('/purchases', requirePermission('purchases:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [pos, poItems, grns, grnItems, invoices, returns, supRows] = await Promise.all([
      db.select().from(purchaseOrders).where(eq(purchaseOrders.storeId, storeId)).orderBy(desc(purchaseOrders.createdAt)),
      db.select().from(purchaseOrderItems),
      db.select().from(goodsReceipts).where(eq(goodsReceipts.storeId, storeId)).orderBy(desc(goodsReceipts.createdAt)),
      db.select().from(goodsReceiptItems),
      db.select().from(purchaseInvoices).where(eq(purchaseInvoices.storeId, storeId)).orderBy(desc(purchaseInvoices.createdAt)),
      db.select().from(purchaseReturns).where(eq(purchaseReturns.storeId, storeId)).orderBy(desc(purchaseReturns.createdAt)),
      db.select().from(suppliers).where(eq(suppliers.storeId, storeId)),
    ]);
    const supMap = new Map(supRows.map((s) => [s.id, s.name]));
    res.json({
      purchaseOrders: pos.map((p) => ({
        ...p,
        supplierName: supMap.get(p.supplierId) ?? '',
        items: poItems.filter((i) => i.purchaseOrderId === p.id),
      })),
      goodsReceipts: grns.map((g) => ({
        ...g,
        supplierName: supMap.get(g.supplierId) ?? '',
        items: grnItems.filter((i) => i.goodsReceiptId === g.id),
      })),
      invoices: invoices.map((inv) => ({ ...inv, supplierName: supMap.get(inv.supplierId) ?? '' })),
      returns: returns.map((ret) => ({ ...ret, supplierName: supMap.get(ret.supplierId) ?? '' })),
    });
  } catch (err) {
    console.error('GET /admin/purchases failed:', err);
    res.status(500).json({ error: 'Failed to load purchases.' });
  }
});

adminSupplyRouter.post('/purchases', requirePermission('purchases:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const { supplierId, orderType, notes, items } = req.body;
    if (!supplierId || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Supplier and at least one line item are required.' });
      return;
    }

    const poNumber = `PO-${Date.now().toString().slice(-6)}-${crypto.randomInt(10, 99)}`;
    let subtotal = 0;
    const normalized = items.map((i: { rawMaterialId: number; quantity: number; unitRatePaise: number }) => {
      const qty = Math.max(0.001, Number(i.quantity));
      const rate = Math.max(0, Math.round(Number(i.unitRatePaise)));
      const lineTotal = Math.round(qty * rate);
      subtotal += lineTotal;
      return { rawMaterialId: Number(i.rawMaterialId), quantity: qty, unitRatePaise: rate, lineTotalPaise: lineTotal };
    });

    const created = await db.transaction(async (tx) => {
      const [po] = await tx
        .insert(purchaseOrders)
        .values({
          storeId,
          poNumber,
          supplierId: Number(supplierId),
          orderType: orderType || 'po',
          status: 'approved',
          subtotalPaise: subtotal,
          totalPaise: subtotal,
          notes: notes?.trim() || null,
          createdBy: req.authUser!.id,
          approvedBy: req.authUser!.id,
        })
        .returning();

      for (const line of normalized) {
        await tx.insert(purchaseOrderItems).values({
          purchaseOrderId: po.id,
          rawMaterialId: line.rawMaterialId,
          quantity: line.quantity,
          unitRatePaise: line.unitRatePaise,
          lineTotalPaise: line.lineTotalPaise,
        });
      }
      return po;
    });

    res.status(201).json({ purchaseOrder: created });
  } catch (err) {
    console.error('POST /admin/purchases failed:', err);
    res.status(400).json({ error: 'Failed to create purchase order.' });
  }
});

// Create & Post Goods Received Note (ONLY GRN posting increases stock!)
adminSupplyRouter.post('/goods-receipts', requirePermission('purchases:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const { supplierId, purchaseOrderId, notes, items, postImmediately } = req.body;
    if (!supplierId || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Supplier and received items are required.' });
      return;
    }
    const grnNumber = `GRN-${Date.now().toString().slice(-6)}-${crypto.randomInt(10, 99)}`;
    let total = 0;
    const parsedItems = items.map(
      (i: {
        rawMaterialId: number;
        purchaseOrderItemId?: number;
        quantityReceived?: number;
        receivedQty?: number;
        unitRatePaise?: number;
        unitCostPaise?: number;
        batchNumber?: string;
        expiryDate?: string;
      }) => {
        const qty = Math.max(0.001, Number(i.quantityReceived ?? i.receivedQty ?? 0));
        const rate = Math.max(0, Math.round(Number(i.unitRatePaise ?? i.unitCostPaise ?? 0)));
        const lineTotal = Math.round(qty * rate);
        total += lineTotal;
        return {
          rawMaterialId: Number(i.rawMaterialId),
          purchaseOrderItemId: i.purchaseOrderItemId ? Number(i.purchaseOrderItemId) : null,
          quantityReceived: qty,
          unitRatePaise: rate,
          batchNumber: i.batchNumber?.trim() || null,
          expiryDate: i.expiryDate ? new Date(i.expiryDate) : null,
          lineTotalPaise: lineTotal,
        };
      },
    );

    const grn = await db.transaction(async (tx) => {
      const [g] = await tx
        .insert(goodsReceipts)
        .values({
          storeId,
          grnNumber,
          purchaseOrderId: purchaseOrderId ? Number(purchaseOrderId) : null,
          supplierId: Number(supplierId),
          status: 'draft',
          totalPaise: total,
          notes: notes?.trim() || null,
          receivedBy: req.authUser!.id,
        })
        .returning();

      for (const line of parsedItems) {
        await tx.insert(goodsReceiptItems).values({ goodsReceiptId: g.id, ...line });
      }
      return g;
    });

    if (postImmediately) {
      await postGrnStockTransaction(storeId, grn.id, req.authUser!.id);
    }

    res.status(201).json({ goodsReceipt: grn });
  } catch (err) {
    console.error('POST /admin/goods-receipts failed:', err);
    res.status(400).json({ error: 'Failed to create goods receipt.' });
  }
});

async function postGrnStockTransaction(storeId: number, grnId: number, actorUserId: number) {
  return db.transaction(async (tx) => {
    const [grn] = await tx.select().from(goodsReceipts).where(eq(goodsReceipts.id, grnId));
    if (!grn) throw new Error('GRN not found.');
    if (grn.status === 'posted') throw new Error('GRN already posted — duplicate stock addition blocked.');
    if (grn.status === 'reversed') throw new Error('Reversed GRN cannot be reposted.');

    const lines = await tx.select().from(goodsReceiptItems).where(eq(goodsReceiptItems.goodsReceiptId, grn.id));
    const [defaultLoc] = await tx
      .select()
      .from(inventoryLocations)
      .where(and(eq(inventoryLocations.storeId, storeId), eq(inventoryLocations.isDefault, true)));

    for (const line of lines) {
      const [rm] = await tx.select().from(rawMaterials).where(eq(rawMaterials.id, line.rawMaterialId));
      if (!rm) continue;
      // Convert received purchase units into consumption units
      const deltaConsUnits = line.quantityReceived * (rm.conversionFactor || 1);
      const unitCostConsPaise = Math.round(line.unitRatePaise / (rm.conversionFactor || 1));

      let batchId: number | null = null;
      if (line.batchNumber || line.expiryDate) {
        const [batch] = await tx
          .insert(inventoryBatches)
          .values({
            rawMaterialId: rm.id,
            locationId: defaultLoc?.id ?? null,
            batchNumber: line.batchNumber || `B-${grn.grnNumber}`,
            quantity: deltaConsUnits,
            remainingQty: deltaConsUnits,
            unitCostPaise: unitCostConsPaise,
            expiryDate: line.expiryDate,
          })
          .returning();
        batchId = batch.id;
      }

      await tx
        .update(rawMaterials)
        .set({
          currentStockQty: sql`${rawMaterials.currentStockQty} + ${deltaConsUnits}`,
          purchaseRatePaise: line.unitRatePaise,
          costPerConsumptionUnitPaise: unitCostConsPaise,
          updatedAt: new Date(),
        })
        .where(eq(rawMaterials.id, rm.id));

      await tx.insert(stockMovements).values({
        storeId,
        rawMaterialId: rm.id,
        locationId: defaultLoc?.id ?? null,
        batchId,
        movementType: 'purchase_receipt',
        quantityDelta: deltaConsUnits,
        unitCostPaise: unitCostConsPaise,
        referenceType: 'goods_receipt',
        referenceId: grn.id,
        notes: `GRN ${grn.grnNumber} posted`,
        createdBy: actorUserId,
      });

      if (line.purchaseOrderItemId) {
        await tx
          .update(purchaseOrderItems)
          .set({ receivedQty: sql`${purchaseOrderItems.receivedQty} + ${line.quantityReceived}` })
          .where(eq(purchaseOrderItems.id, line.purchaseOrderItemId));
      }
    }

    const [posted] = await tx
      .update(goodsReceipts)
      .set({ status: 'posted', postedAt: new Date() })
      .where(eq(goodsReceipts.id, grn.id))
      .returning();

    if (grn.purchaseOrderId) {
      await tx
        .update(purchaseOrders)
        .set({ status: 'received', updatedAt: new Date() })
        .where(eq(purchaseOrders.id, grn.purchaseOrderId));
    }

    // Create linked unpaid supplier invoice (without adding stock a second time!)
    await tx.insert(purchaseInvoices).values({
      storeId,
      invoiceNumber: `INV-${grn.grnNumber}`,
      supplierId: grn.supplierId,
      goodsReceiptId: grn.id,
      purchaseOrderId: grn.purchaseOrderId,
      totalPaise: grn.totalPaise,
      paidPaise: 0,
      status: 'unpaid',
    });

    return posted;
  });
}

adminSupplyRouter.post('/goods-receipts/:id/post', requirePermission('purchases:manage'), async (req: AuthRequest, res) => {
  try {
    const posted = await postGrnStockTransaction(req.authUser!.storeId, Number(req.params.id), req.authUser!.id);
    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'grn_posted',
      entityType: 'goods_receipt',
      entityId: posted.id,
      afterJson: posted,
      ipAddress: req.ip,
    });
    res.json({ goodsReceipt: posted });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to post GRN.' });
  }
});

adminSupplyRouter.post('/supplier-payments', requirePermission('purchases:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const { supplierId, purchaseInvoiceId, amountPaise, paymentMode, referenceNumber, notes } = req.body;
    const amount = Math.round(Number(amountPaise ?? 0));
    if (!supplierId || amount <= 0) {
      res.status(400).json({ error: 'Supplier and positive amount are required.' });
      return;
    }
    const created = await db.transaction(async (tx) => {
      const [pay] = await tx
        .insert(supplierPayments)
        .values({
          storeId,
          supplierId: Number(supplierId),
          purchaseInvoiceId: purchaseInvoiceId ? Number(purchaseInvoiceId) : null,
          amountPaise: amount,
          paymentMode: paymentMode || 'cash',
          referenceNumber: referenceNumber?.trim() || null,
          notes: notes?.trim() || null,
          paidBy: req.authUser!.id,
        })
        .returning();

      if (purchaseInvoiceId) {
        const [inv] = await tx.select().from(purchaseInvoices).where(eq(purchaseInvoices.id, Number(purchaseInvoiceId)));
        if (inv) {
          const newPaid = inv.paidPaise + amount;
          await tx
            .update(purchaseInvoices)
            .set({ paidPaise: newPaid, status: newPaid >= inv.totalPaise ? 'paid' : 'partially_paid' })
            .where(eq(purchaseInvoices.id, inv.id));
        }
      }
      return pay;
    });
    res.status(201).json({ supplierPayment: created });
  } catch (err) {
    console.error('POST /admin/supplier-payments failed:', err);
    res.status(400).json({ error: 'Failed to record supplier payment.' });
  }
});

// ===================== INVENTORY LEDGER, OPENING STOCK, ADJUSTMENTS & WASTAGE =====================

adminSupplyRouter.get('/inventory', requirePermission('inventory:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [mats, movements, batches, counts, wastage] = await Promise.all([
      db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)).orderBy(asc(rawMaterials.name)),
      db.select().from(stockMovements).where(eq(stockMovements.storeId, storeId)).orderBy(desc(stockMovements.createdAt)).limit(150),
      db.select().from(inventoryBatches).orderBy(asc(inventoryBatches.expiryDate)),
      db.select().from(stockCounts).where(eq(stockCounts.storeId, storeId)).orderBy(desc(stockCounts.countedAt)).limit(50),
      db.select().from(wastageRecords).where(eq(wastageRecords.storeId, storeId)).orderBy(desc(wastageRecords.recordedAt)).limit(50),
    ]);

    const matMap = new Map(mats.map((m) => [m.id, m.name]));
    const lowStock = mats.filter((m) => m.isActive && m.currentStockQty <= m.reorderLevelQty);
    const soonThreshold = new Date(Date.now() + 7 * 86400000);
    const expiringBatches = batches.filter((b) => b.remainingQty > 0 && b.expiryDate && b.expiryDate <= soonThreshold);

    res.json({
      stockSummary: mats.map((m) => ({
        ...m,
        availableStockQty: Math.max(0, m.currentStockQty - m.reservedStockQty),
        valuationPaise: Math.round(m.currentStockQty * m.costPerConsumptionUnitPaise),
      })),
      lowStock,
      expiringBatches,
      movements: movements.map((mv) => ({ ...mv, rawMaterialName: matMap.get(mv.rawMaterialId) ?? '' })),
      stockCounts: counts.map((c) => ({ ...c, rawMaterialName: matMap.get(c.rawMaterialId) ?? '' })),
      wastage: wastage.map((w) => ({ ...w, rawMaterialName: w.rawMaterialId ? matMap.get(w.rawMaterialId) ?? '' : '' })),
    });
  } catch (err) {
    console.error('GET /admin/inventory failed:', err);
    res.status(500).json({ error: 'Failed to load inventory ledger.' });
  }
});

adminSupplyRouter.post('/inventory/transaction', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const rawMaterialId = req.body.rawMaterialId;
    const movementType = req.body.movementType || req.body.type;
    const rawQty = req.body.quantityDelta ?? req.body.quantity;
    const notes = req.body.notes;
    const reason = req.body.reason;
    const delta = Number(rawQty);
    if (!rawMaterialId || !movementType || Number.isNaN(delta) || delta === 0) {
      res.status(400).json({ error: 'rawMaterialId, movementType, and non-zero quantityDelta are required.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [rm] = await tx.select().from(rawMaterials).where(eq(rawMaterials.id, Number(rawMaterialId)));
      if (!rm) throw new Error('Raw material not found.');
      const nextStock = rm.currentStockQty + delta;
      if (nextStock < 0) {
        throw new Error(`Insufficient stock for ${rm.name}. Available: ${rm.currentStockQty}.`);
      }

      await tx
        .update(rawMaterials)
        .set({ currentStockQty: nextStock, updatedAt: new Date() })
        .where(eq(rawMaterials.id, rm.id));

      const [mv] = await tx
        .insert(stockMovements)
        .values({
          storeId,
          rawMaterialId: rm.id,
          movementType: String(movementType),
          quantityDelta: delta,
          unitCostPaise: rm.costPerConsumptionUnitPaise,
          notes: notes?.trim() || reason?.trim() || null,
          createdBy: req.authUser!.id,
        })
        .returning();

      if (movementType === 'wastage') {
        await tx.insert(wastageRecords).values({
          storeId,
          rawMaterialId: rm.id,
          quantity: Math.abs(delta),
          costPaise: Math.round(Math.abs(delta) * rm.costPerConsumptionUnitPaise),
          reason: reason?.trim() || notes?.trim() || 'Kitchen wastage',
          recordedBy: req.authUser!.id,
        });
      }

      return { movement: mv, newStockQty: nextStock };
    });

    await writeAuditLog({
      storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: `inventory_${movementType}`,
      entityType: 'raw_material',
      entityId: rawMaterialId,
      afterJson: result,
      ipAddress: req.ip,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Stock transaction failed.' });
  }
});

// ===================== RECIPES & BOM =====================

adminSupplyRouter.get('/recipes', requirePermission('recipes:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [recipeRows, versionRows, ingRows, prodRows, matRows, unitRows] = await Promise.all([
      db.select().from(recipes).where(eq(recipes.storeId, storeId)).orderBy(desc(recipes.updatedAt)),
      db.select().from(recipeVersions).orderBy(desc(recipeVersions.versionNumber)),
      db.select().from(recipeIngredients),
      db.select({ id: products.id, name: products.name, sellingPricePaise: products.sellingPricePaise }).from(products),
      db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)),
      db.select().from(units),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const matMap = new Map(matRows.map((m) => [m.id, m]));
    const unitMap = new Map(unitRows.map((u) => [u.id, u.code]));

    const recMap = new Map(recipeRows.map((r) => [r.id, r]));

    res.json({
      recipes: recipeRows.map((r) => {
        const versions = versionRows
          .filter((v) => v.recipeId === r.id)
          .map((v) => ({
            ...v,
            ingredients: ingRows
              .filter((i) => i.recipeVersionId === v.id)
              .map((i) => ({
                ...i,
                rawMaterialName: i.rawMaterialId ? matMap.get(i.rawMaterialId)?.name ?? '' : '',
                subRecipeName: i.subRecipeId ? recMap.get(i.subRecipeId)?.name ?? '' : '',
                unitCode: unitMap.get(i.unitId) ?? '',
                lineCostPaise: i.rawMaterialId
                  ? Math.round(i.quantity * (matMap.get(i.rawMaterialId)?.costPerConsumptionUnitPaise ?? 0))
                  : 0,
              })),
          }));
        const prod = r.productId ? prodMap.get(r.productId) : null;
        return {
          ...r,
          productName: prod?.name ?? (r.isSubRecipe ? 'Sub-Recipe / Base Prep' : ''),
          productSellingPricePaise: prod?.sellingPricePaise ?? 0,
          versions,
        };
      }),
    });
  } catch (err) {
    console.error('GET /admin/recipes failed:', err);
    res.status(500).json({ error: 'Failed to load recipes.' });
  }
});

adminSupplyRouter.post('/recipes', requirePermission('recipes:write'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const {
      code,
      productId,
      variantId,
      name,
      recipeType,
      isSubRecipe,
      yieldQty,
      yieldUnitId,
      standardPrepQty,
      prepTimeMins,
      cookTimeMins,
      kitchenStation,
      wastagePctBps,
      notes,
      ingredients,
    } = req.body;
    const subRecipeFlag = Boolean(isSubRecipe) || recipeType === 'sub_recipe';
    if ((!productId && !subRecipeFlag) || !Array.isArray(ingredients) || ingredients.length === 0) {
      res.status(400).json({ error: 'Product (or sub-recipe flag) and at least one ingredient are required.' });
      return;
    }

    const matIds = ingredients
      .map((i: { rawMaterialId?: number | null }) => (i.rawMaterialId ? Number(i.rawMaterialId) : 0))
      .filter((id: number) => id > 0);
    const matRows = matIds.length > 0 ? await db.select().from(rawMaterials).where(inArray(rawMaterials.id, matIds)) : [];
    const matMap = new Map(matRows.map((m) => [m.id, m]));

    let rawCost = 0;
    let missingCost = false;
    for (const ing of ingredients) {
      if (ing.rawMaterialId) {
        const m = matMap.get(Number(ing.rawMaterialId));
        if (!m || (m.purchaseRatePaise <= 0 && m.costPerConsumptionUnitPaise <= 0)) {
          missingCost = true;
        } else {
          rawCost += Number(ing.quantity) * (m.purchaseRatePaise > 0 && m.conversionFactor > 0 ? m.purchaseRatePaise / m.conversionFactor : m.costPerConsumptionUnitPaise);
        }
      }
    }
    const yQty = Math.max(0.01, Number(yieldQty ?? 1));
    const wBps = Math.max(0, Math.round(Number(wastagePctBps ?? 0)));
    const estimatedCostPaise = missingCost ? 0 : Math.round((rawCost / yQty) * (1 + wBps / 10000));

    // Provisional recipes ALWAYS start as 'draft' until explicitly approved by Owner/Super Admin
    const created = await db.transaction(async (tx) => {
      const [rec] = await tx
        .insert(recipes)
        .values({
          storeId,
          code: code?.trim().toUpperCase() || `RCP-${crypto.randomInt(1000, 9999)}`,
          productId: productId ? Number(productId) : null,
          variantId: variantId ? Number(variantId) : null,
          name: name?.trim() || (productId ? `Recipe #${productId}` : 'Sub-Recipe'),
          recipeType: recipeType || (subRecipeFlag ? 'sub_recipe' : 'single_serving'),
          isSubRecipe: subRecipeFlag,
          yieldQty: yQty,
          yieldUnitId: yieldUnitId ? Number(yieldUnitId) : null,
          standardPrepQty: Math.max(0.1, Number(standardPrepQty ?? yQty)),
          prepTimeMins: prepTimeMins ? Number(prepTimeMins) : null,
          cookTimeMins: cookTimeMins ? Number(cookTimeMins) : null,
          kitchenStation: kitchenStation || 'main_kitchen',
          wastagePctBps: wBps,
          status: 'draft',
        })
        .returning();

      const [ver] = await tx
        .insert(recipeVersions)
        .values({
          recipeId: rec.id,
          versionNumber: 1,
          status: 'draft',
          yieldQty: yQty,
          estimatedCostPaise,
          costStatus: missingCost ? 'incomplete' : 'verified',
          notes: notes?.trim() || null,
        })
        .returning();

      for (const ing of ingredients) {
        const m = ing.rawMaterialId ? matMap.get(Number(ing.rawMaterialId)) : null;
        await tx.insert(recipeIngredients).values({
          recipeVersionId: ver.id,
          rawMaterialId: ing.rawMaterialId ? Number(ing.rawMaterialId) : null,
          subRecipeId: ing.subRecipeId ? Number(ing.subRecipeId) : null,
          ingredientId: ing.ingredientId ? Number(ing.ingredientId) : null,
          quantity: Number(ing.quantity),
          unitId: Number(ing.unitId || m?.consumptionUnitId || 1),
          wastageAllowanceBps: Math.max(0, Math.round(Number(ing.wastageAllowanceBps ?? 0))),
          isOptional: Boolean(ing.isOptional),
          prepStage: ing.prepStage?.trim() || null,
        });
      }

      return { recipe: rec, version: ver };
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('POST /admin/recipes failed:', err);
    res.status(400).json({ error: 'Failed to create draft recipe.' });
  }
});

adminSupplyRouter.post('/recipes/:id/approve', requirePermission('recipes:approve'), async (req: AuthRequest, res) => {
  try {
    const recipeId = Number(req.params.id);
    const { versionId } = req.body;
    const versions = await db.select().from(recipeVersions).where(eq(recipeVersions.recipeId, recipeId));
    const target = versionId ? versions.find((v) => v.id === Number(versionId)) : versions[0];
    if (!target) {
      res.status(404).json({ error: 'Recipe version not found.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(recipeVersions)
        .set({ status: 'approved', approvedBy: req.authUser!.id, approvedAt: new Date() })
        .where(eq(recipeVersions.id, target.id));
      await tx
        .update(recipes)
        .set({ activeVersionId: target.id, updatedAt: new Date() })
        .where(eq(recipes.id, recipeId));
    });

    await writeAuditLog({
      storeId: req.authUser!.storeId,
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'recipe_approved',
      entityType: 'recipe',
      entityId: recipeId,
      afterJson: { activeVersionId: target.id },
      ipAddress: req.ip,
    });
    res.json({ ok: true, activeVersionId: target.id });
  } catch (err) {
    console.error('POST /admin/recipes/:id/approve failed:', err);
    res.status(400).json({ error: 'Failed to approve recipe.' });
  }
});

// ===================== EXPENSES =====================

adminSupplyRouter.get('/expenses', requirePermission('expenses:manage'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const [cats, rows] = await Promise.all([
      db.select().from(expenseCategories).where(eq(expenseCategories.storeId, storeId)).orderBy(asc(expenseCategories.name)),
      db.select().from(expenses).where(eq(expenses.storeId, storeId)).orderBy(desc(expenses.incurredAt)).limit(150),
    ]);
    const catMap = new Map(cats.map((c) => [c.id, c.name]));
    res.json({
      categories: cats,
      expenses: rows.map((e) => ({ ...e, categoryName: catMap.get(e.expenseCategoryId) ?? '' })),
    });
  } catch (err) {
    console.error('GET /admin/expenses failed:', err);
    res.status(500).json({ error: 'Failed to load expenses.' });
  }
});

adminSupplyRouter.post('/expenses', requirePermission('expenses:manage'), async (req: AuthRequest, res) => {
  try {
    const b = req.body;
    const [created] = await db
      .insert(expenses)
      .values({
        storeId: req.authUser!.storeId,
        expenseCategoryId: Number(b.expenseCategoryId),
        title: String(b.title).trim(),
        amountPaise: Math.max(0, Math.round(Number(b.amountPaise))),
        paymentMode: b.paymentMode || 'cash',
        referenceNumber: b.referenceNumber?.trim() || null,
        status: b.status || 'approved',
        approvedBy: req.authUser!.id,
        incurredAt: b.incurredAt ? new Date(b.incurredAt) : new Date(),
        createdBy: req.authUser!.id,
      })
      .returning();
    res.status(201).json({ expense: created });
  } catch (err) {
    console.error('POST /admin/expenses failed:', err);
    res.status(400).json({ error: 'Failed to create expense.' });
  }
});

// ===================== SALES & 19 OPERATIONAL REPORTS + CSV EXPORT =====================

adminSupplyRouter.get('/reports', requirePermission('reports:read'), async (req: AuthRequest, res) => {
  try {
    const storeId = req.authUser!.storeId;
    const reportType = typeof req.query.type === 'string' ? req.query.type : 'sales_summary';
    const format = typeof req.query.format === 'string' ? req.query.format : 'json';
    const fromDate =
      typeof req.query.from === 'string' && req.query.from
        ? new Date(req.query.from)
        : new Date(Date.now() - 30 * 86400000);
    const toDate =
      typeof req.query.to === 'string' && req.query.to ? new Date(req.query.to) : new Date(Date.now() + 86400000);

    const [ordRows, payRows, expRows, matRows, movRows, wasteRows, grnRows, catRows, prodRows, discRows] =
      await Promise.all([
        db
          .select()
          .from(orders)
          .where(and(eq(orders.storeId, storeId), gte(orders.placedAt, fromDate), lte(orders.placedAt, toDate)))
          .orderBy(desc(orders.placedAt)),
        db
          .select()
          .from(payments)
          .where(and(eq(payments.storeId, storeId), gte(payments.recordedAt, fromDate), lte(payments.recordedAt, toDate))),
        db
          .select()
          .from(expenses)
          .where(and(eq(expenses.storeId, storeId), gte(expenses.incurredAt, fromDate), lte(expenses.incurredAt, toDate))),
        db.select().from(rawMaterials).where(eq(rawMaterials.storeId, storeId)),
        db
          .select()
          .from(stockMovements)
          .where(and(eq(stockMovements.storeId, storeId), gte(stockMovements.createdAt, fromDate), lte(stockMovements.createdAt, toDate))),
        db
          .select()
          .from(wastageRecords)
          .where(and(eq(wastageRecords.storeId, storeId), gte(wastageRecords.recordedAt, fromDate), lte(wastageRecords.recordedAt, toDate))),
        db
          .select()
          .from(goodsReceipts)
          .where(and(eq(goodsReceipts.storeId, storeId), gte(goodsReceipts.createdAt, fromDate), lte(goodsReceipts.createdAt, toDate))),
        db.select().from(categories).where(eq(categories.storeId, storeId)),
        db.select().from(products).where(eq(products.storeId, storeId)),
        db.select().from(orderDiscounts),
      ]);

    const ordIds = ordRows.map((o) => o.id);
    const itemRows =
      ordIds.length > 0 ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ordIds)) : [];

    const completedSet = new Set(['completed', 'served', 'collected', 'delivered']);
    const netSalesPaise = ordRows.filter((o) => completedSet.has(o.status)).reduce((s, o) => s + o.netPayablePaise, 0);
    const ingredientCostPaise = movRows
      .filter((m) => m.movementType === 'recipe_consumption')
      .reduce((s, m) => s + Math.round(Math.abs(m.quantityDelta) * m.unitCostPaise), 0);
    const operatingExpensesPaise = expRows.filter((e) => e.status === 'approved').reduce((s, e) => s + e.amountPaise, 0);
    const estimatedGrossProfitPaise = netSalesPaise - ingredientCostPaise;
    const managementOperatingProfitEstimatePaise = estimatedGrossProfitPaise - operatingExpensesPaise;

    let rows: Array<Record<string, string | number>> = [];

    if (reportType === 'product_sales') {
      const map = new Map<string, { product: string; qty: number; revenueInr: number }>();
      for (const i of itemRows) {
        const cur = map.get(i.productNameSnapshot) ?? { product: i.productNameSnapshot, qty: 0, revenueInr: 0 };
        cur.qty += i.quantity;
        cur.revenueInr += i.lineSubtotalPaise / 100;
        map.set(i.productNameSnapshot, cur);
      }
      rows = [...map.values()].sort((a, b) => b.revenueInr - a.revenueInr);
    } else if (reportType === 'category_sales') {
      const prodCat = new Map(prodRows.map((p) => [p.id, p.categoryId]));
      const catName = new Map(catRows.map((c) => [c.id, c.name]));
      const map = new Map<string, { category: string; qty: number; revenueInr: number }>();
      for (const i of itemRows) {
        const name = i.productId ? catName.get(prodCat.get(i.productId) ?? -1) || 'Other' : 'Other';
        const cur = map.get(name) ?? { category: name, qty: 0, revenueInr: 0 };
        cur.qty += i.quantity;
        cur.revenueInr += i.lineSubtotalPaise / 100;
        map.set(name, cur);
      }
      rows = [...map.values()].sort((a, b) => b.revenueInr - a.revenueInr);
    } else if (reportType === 'payment_collections') {
      rows = payRows.map((p) => ({
        paymentId: p.id,
        mode: p.modeCode,
        amountInr: p.amountPaise / 100,
        reference: p.referenceNumber || '',
        recordedAt: p.recordedAt.toISOString(),
      }));
    } else if (reportType === 'outstanding_balances') {
      rows = ordRows
        .filter((o) => o.netPayablePaise - o.paidPaise + o.refundPaise > 0 && !['cancelled', 'rejected'].includes(o.status))
        .map((o) => ({
          orderNumber: o.orderNumber,
          channel: o.channel,
          customer: o.customerName || 'Guest',
          netInr: o.netPayablePaise / 100,
          paidInr: o.paidPaise / 100,
          outstandingInr: (o.netPayablePaise - o.paidPaise + o.refundPaise) / 100,
        }));
    } else if (reportType === 'low_stock') {
      rows = matRows
        .filter((m) => m.currentStockQty <= m.reorderLevelQty)
        .map((m) => ({
          code: m.code,
          name: m.name,
          category: m.category,
          currentStock: m.currentStockQty,
          reorderLevel: m.reorderLevelQty,
        }));
    } else if (reportType === 'wastage') {
      rows = wasteRows.map((w) => ({
        id: w.id,
        quantity: w.quantity,
        costInr: w.costPaise / 100,
        reason: w.reason,
        recordedAt: w.recordedAt.toISOString(),
      }));
    } else if (reportType === 'purchases') {
      rows = grnRows.map((g) => ({
        grnNumber: g.grnNumber,
        status: g.status,
        totalInr: g.totalPaise / 100,
        createdAt: g.createdAt.toISOString(),
      }));
    } else if (reportType === 'expenses') {
      rows = expRows.map((e) => ({
        title: e.title,
        amountInr: e.amountPaise / 100,
        paymentMode: e.paymentMode,
        status: e.status,
        incurredAt: e.incurredAt.toISOString(),
      }));
    } else if (reportType === 'cancelled_orders') {
      rows = ordRows
        .filter((o) => ['cancelled', 'rejected'].includes(o.status))
        .map((o) => ({
          orderNumber: o.orderNumber,
          channel: o.channel,
          status: o.status,
          reason: o.cancelReason || '',
          valueInr: o.netPayablePaise / 100,
        }));
    } else if (reportType === 'offers_performance') {
      rows = discRows.map((d) => ({
        offer: d.offerNameSnapshot,
        couponCode: d.couponCode || '',
        discountInr: d.discountPaise / 100,
      }));
    } else {
      rows = ordRows.map((o) => ({
        orderNumber: o.orderNumber,
        channel: o.channel,
        status: o.status,
        paymentStatus: o.paymentStatus,
        grossInr: o.grossPaise / 100,
        discountInr: o.discountPaise / 100,
        taxInr: o.taxPaise / 100,
        netInr: o.netPayablePaise / 100,
        paidInr: o.paidPaise / 100,
        placedAt: o.placedAt.toISOString(),
      }));
    }

    if (format === 'csv') {
      const headers = rows.length > 0 ? Object.keys(rows[0]) : ['message'];
      const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const csvLines = [
        headers.join(','),
        ...(rows.length > 0
          ? rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(','))
          : ['"No records found for selected filters"']),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="711-cafe-${reportType}.csv"`);
      res.send(csvLines.join('\n'));
      return;
    }

    res.json({
      reportType,
      disclaimer:
        'Management estimate based on approved recipe consumption and recorded expenses. Not an audited statutory financial statement.',
      financialSummary: {
        netSalesPaise,
        ingredientCostPaise,
        estimatedGrossProfitPaise,
        grossMarginPct: netSalesPaise > 0 ? Math.round((estimatedGrossProfitPaise / netSalesPaise) * 10000) / 100 : 0,
        operatingExpensesPaise,
        managementOperatingProfitEstimatePaise,
      },
      rows,
    });
  } catch (err) {
    console.error('GET /admin/reports failed:', err);
    res.status(500).json({ error: 'Failed to generate report.' });
  }
});
