import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Plus, PackagePlus } from 'lucide-react';
import { apiRequest, formatInr, formatIstTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function SupplyChainModule() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState<'inventory' | 'purchases' | 'suppliers' | 'recipes'>('inventory');
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string; phone: string | null; gstin: string | null; creditDays: number; isActive: boolean }>>([]);
  const [materials, setMaterials] = useState<Array<{ id: number; name: string; sku: string; currentStockQty: number; reservedStockQty: number; reorderLevelQty: number; averageCostPaise: number; unitId: number }>>([]);
  const [units, setUnits] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [movements, setMovements] = useState<Array<{ id: number; rawMaterialId: number; movementType: string; quantityDelta: number; unitCostPaise: number; notes: string | null; createdAt: string }>>([]);
  const [grns, setGrns] = useState<Array<{ id: number; grnNumber: string; supplierId: number; status: string; totalPaise: number; receivedAt: string }>>([]);
  const [recipes, setRecipes] = useState<Array<{ id: number; productId: number; productName?: string; yieldQty: number; wastagePctBps: number; activeVersionId: number | null; latestStatus?: string; estimatedCostPaise?: number }>>([]);
  const [products, setProducts] = useState<Array<{ id: number; name: string }>>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // Quick form states
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [matName, setMatName] = useState('');
  const [matUnitId, setMatUnitId] = useState('');
  const [matReorder, setMatReorder] = useState('5');
  const [txMatId, setTxMatId] = useState('');
  const [txType, setTxType] = useState<'opening_stock' | 'manual_adjustment' | 'wastage'>('opening_stock');
  const [txQty, setTxQty] = useState('');
  const [txCostRupees, setTxCostRupees] = useState('');
  const [txReason, setTxReason] = useState('');

  // GRN quick form
  const [grnSupplierId, setGrnSupplierId] = useState('');
  const [grnMatId, setGrnMatId] = useState('');
  const [grnQty, setGrnQty] = useState('');
  const [grnCostRupees, setGrnCostRupees] = useState('');

  // Recipe quick form
  const [recProdId, setRecProdId] = useState('');
  const [recMatId, setRecMatId] = useState('');
  const [recQty, setRecQty] = useState('');

  const loadAll = useCallback(async () => {
    const reqs: Promise<unknown>[] = [];
    if (hasPermission('inventory:read')) {
      reqs.push(
        apiRequest<{ rawMaterials: typeof materials; units: typeof units }>('/api/v1/admin/raw-materials', { auth: true })
          .then((r) => {
            setMaterials(r.rawMaterials || []);
            setUnits(r.units || []);
            if (!matUnitId && r.units?.[0]) setMatUnitId(String(r.units[0].id));
          })
          .catch(() => {}),
        apiRequest<{ movements: typeof movements }>('/api/v1/admin/inventory', { auth: true })
          .then((r) => setMovements(r.movements || []))
          .catch(() => {}),
      );
    }
    if (hasPermission('purchases:read')) {
      reqs.push(
        apiRequest<{ suppliers: typeof suppliers }>('/api/v1/admin/suppliers', { auth: true })
          .then((r) => setSuppliers(r.suppliers || []))
          .catch(() => {}),
        apiRequest<{ goodsReceipts: typeof grns }>('/api/v1/admin/purchases', { auth: true })
          .then((r) => setGrns(r.goodsReceipts || []))
          .catch(() => {}),
      );
    }
    if (hasPermission('recipes:read')) {
      reqs.push(
        apiRequest<{ recipes: typeof recipes }>('/api/v1/admin/recipes', { auth: true })
          .then((r) => setRecipes(r.recipes || []))
          .catch(() => {}),
      );
    }
    if (hasPermission('catalog:read')) {
      reqs.push(
        apiRequest<{ products: Array<{ id: number; name: string }> }>('/api/v1/admin/products', { auth: true })
          .then((r) => setProducts(r.products || []))
          .catch(() => {}),
      );
    }
    await Promise.all(reqs);
  }, [hasPermission, matUnitId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const addSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    await apiRequest('/api/v1/admin/suppliers', {
      method: 'POST',
      auth: true,
      body: { name: supName.trim(), phone: supPhone.trim() || undefined },
    });
    setSupName('');
    setSupPhone('');
    setMsg('Supplier added.');
    await loadAll();
  };

  const addRawMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matName.trim() || !matUnitId) return;
    await apiRequest('/api/v1/admin/raw-materials', {
      method: 'POST',
      auth: true,
      body: {
        name: matName.trim(),
        unitId: Number(matUnitId),
        reorderLevelQty: Number(matReorder) || 0,
      },
    });
    setMatName('');
    setMsg('Raw material added.');
    await loadAll();
  };

  const postInventoryTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txMatId || !txQty) return;
    try {
      await apiRequest('/api/v1/admin/inventory/transaction', {
        method: 'POST',
        auth: true,
        body: {
          rawMaterialId: Number(txMatId),
          type: txType,
          quantity: Number(txQty),
          unitCostPaise: Math.round((Number(txCostRupees) || 0) * 100),
          reason: txReason.trim() || txType,
        },
      });
      setTxQty('');
      setTxReason('');
      setMsg('Inventory transaction recorded in stock ledger.');
      await loadAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Stock transaction failed.');
    }
  };

  const createGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grnSupplierId || !grnMatId || !grnQty) return;
    try {
      await apiRequest('/api/v1/admin/goods-receipts', {
        method: 'POST',
        auth: true,
        body: {
          supplierId: Number(grnSupplierId),
          items: [
            {
              rawMaterialId: Number(grnMatId),
              receivedQty: Number(grnQty),
              unitCostPaise: Math.round((Number(grnCostRupees) || 0) * 100),
            },
          ],
        },
      });
      setGrnQty('');
      setGrnCostRupees('');
      setMsg('Draft GRN created. Click "Post to Stock" to increment inventory once.');
      await loadAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'GRN creation failed.');
    }
  };

  const postGrn = async (grnId: number) => {
    try {
      await apiRequest(`/api/v1/admin/goods-receipts/${grnId}/post`, { method: 'POST', auth: true });
      setMsg('GRN posted to stock ledger and supplier payable invoice generated.');
      await loadAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to post GRN.');
    }
  };

  const createRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recProdId || !recMatId || !recQty) return;
    try {
      await apiRequest('/api/v1/admin/recipes', {
        method: 'POST',
        auth: true,
        body: {
          productId: Number(recProdId),
          yieldQty: 1,
          ingredients: [{ rawMaterialId: Number(recMatId), quantity: Number(recQty) }],
        },
      });
      setRecQty('');
      setMsg('Draft recipe created. Owner approval activates automatic BOM stock deduction.');
      await loadAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Recipe creation failed.');
    }
  };

  const approveRecipe = async (recipeId: number) => {
    try {
      await apiRequest(`/api/v1/admin/recipes/${recipeId}/approve`, { method: 'POST', auth: true });
      setMsg('Recipe approved for live BOM inventory reservation and consumption.');
      await loadAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const matNameMap = new Map(materials.map((m) => [m.id, m.name]));
  const prodNameMap = new Map(products.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#321508]">Inventory, Purchases &amp; Recipes</h1>
          <p className="text-xs text-[#795548]">
            Raw materials, opening stock, wastage, transactional GRN posting, supplier payables, and approved BOM costing
          </p>
        </div>
        <div className="inline-flex rounded-md border border-[#E7CEB5] bg-white overflow-hidden text-xs">
          {(
            [
              ['inventory', 'Raw Materials & Stock'],
              ['purchases', 'Purchases & GRN'],
              ['suppliers', 'Suppliers'],
              ['recipes', 'Recipes & BOM'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 font-medium cursor-pointer ${
                tab === key ? 'bg-[#652900] text-white' : 'text-[#321508] hover:bg-[#F5DCC0]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className="p-3 rounded bg-[#FFFFFF] border border-[#D99A58]/50 text-xs">{msg}</div>}

      {tab === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-5">
            <form onSubmit={addRawMaterial} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-[#652900]" />
                <span>Add Raw Material</span>
              </h2>
              <input
                type="text"
                required
                placeholder="e.g., Basmati Rice, Paneer, Milk, Espresso Beans"
                value={matName}
                onChange={(e) => setMatName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={matUnitId}
                  onChange={(e) => setMatUnitId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.code})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.1"
                  value={matReorder}
                  onChange={(e) => setMatReorder(e.target.value)}
                  placeholder="Reorder level"
                  className="px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                />
              </div>
              <button type="submit" className="w-full py-2 rounded bg-[#652900] text-white text-xs font-semibold cursor-pointer">
                Create Raw Material
              </button>
            </form>

            <form onSubmit={postInventoryTx} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3">
              <h2 className="text-sm font-bold">Opening Stock / Adjustment / Wastage</h2>
              <select
                required
                value={txMatId}
                onChange={(e) => setTxMatId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              >
                <option value="">Select raw material…</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (Current: {m.currentStockQty})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as typeof txType)}
                  className="px-2 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                >
                  <option value="opening_stock">Opening Stock</option>
                  <option value="manual_adjustment">Adjustment (+/-)</option>
                  <option value="wastage">Wastage (-)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Qty"
                  value={txQty}
                  onChange={(e) => setTxQty(e.target.value)}
                  className="px-2 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Unit Cost ₹"
                  value={txCostRupees}
                  onChange={(e) => setTxCostRupees(e.target.value)}
                  className="px-2 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                />
              </div>
              <input
                type="text"
                placeholder="Reason / batch note"
                value={txReason}
                onChange={(e) => setTxReason(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
              <button type="submit" className="w-full py-2 rounded bg-[#321508] text-white text-xs font-semibold cursor-pointer">
                Record Ledger Entry
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E7CEB5] font-bold text-xs uppercase text-[#795548]">
                Current Stock Balances ({materials.length})
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5DCC0] border-b border-[#E7CEB5] text-[#795548]">
                  <tr>
                    <th className="px-4 py-2">Material</th>
                    <th className="px-4 py-2 text-right">On Hand</th>
                    <th className="px-4 py-2 text-right">Reserved</th>
                    <th className="px-4 py-2 text-right">Avg Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7CEB5]">
                  {materials.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-[#795548]">
                        No raw materials created yet. Add your verified café ingredients on the left.
                      </td>
                    </tr>
                  ) : (
                    materials.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-2 font-medium">{m.name}</td>
                        <td className={`px-4 py-2 text-right tabular-nums font-bold ${m.currentStockQty <= m.reorderLevelQty ? 'text-amber-700' : ''}`}>
                          {m.currentStockQty}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-[#795548]">{m.reservedStockQty}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{formatInr(m.averageCostPaise)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E7CEB5] font-bold text-xs uppercase text-[#795548]">
                Recent Stock Ledger Movements
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-[#E7CEB5] text-xs">
                {movements.slice(0, 20).map((mv) => (
                  <div key={mv.id} className="px-4 py-2 flex items-center justify-between">
                    <div>
                      <span className="font-semibold">{matNameMap.get(mv.rawMaterialId) || `#${mv.rawMaterialId}`}</span>
                      <span className="ml-2 uppercase text-[10px] text-[#795548]">{mv.movementType}</span>
                    </div>
                    <div className="tabular-nums font-semibold">
                      {mv.quantityDelta > 0 ? `+${mv.quantityDelta}` : mv.quantityDelta} · {formatIstTime(mv.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'purchases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={createGrn} className="lg:col-span-5 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 h-fit">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <PackagePlus className="h-4 w-4 text-[#652900]" />
              <span>Create Goods Receipt Note (GRN)</span>
            </h2>
            <select
              required
              value={grnSupplierId}
              onChange={(e) => setGrnSupplierId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            >
              <option value="">Select supplier…</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              required
              value={grnMatId}
              onChange={(e) => setGrnMatId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            >
              <option value="">Select raw material…</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                required
                placeholder="Received Qty"
                value={grnQty}
                onChange={(e) => setGrnQty(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="Unit Cost (INR)"
                value={grnCostRupees}
                onChange={(e) => setGrnCostRupees(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
            </div>
            <button type="submit" className="w-full py-2 rounded bg-[#652900] text-white text-xs font-semibold cursor-pointer">
              Save Draft GRN
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E7CEB5] font-bold text-xs uppercase text-[#795548]">
              Goods Receipts (Transactional Single-Post)
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F5DCC0] border-b border-[#E7CEB5] text-[#795548]">
                <tr>
                  <th className="px-4 py-2">GRN #</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Total</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7CEB5]">
                {grns.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[#795548]">No GRNs recorded yet.</td>
                  </tr>
                ) : (
                  grns.map((g) => (
                    <tr key={g.id}>
                      <td className="px-4 py-2 font-mono font-semibold">{g.grnNumber}</td>
                      <td className="px-4 py-2 uppercase">{g.status}</td>
                      <td className="px-4 py-2 text-right tabular-nums font-bold">{formatInr(g.totalPaise)}</td>
                      <td className="px-4 py-2 text-right">
                        {g.status === 'draft' ? (
                          <button
                            type="button"
                            onClick={() => void postGrn(g.id)}
                            className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Post to Stock
                          </button>
                        ) : (
                          <span className="text-emerald-700 font-semibold">Posted</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={addSupplier} className="lg:col-span-4 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 h-fit">
            <h2 className="text-sm font-bold">Add Supplier</h2>
            <input
              type="text"
              required
              placeholder="Supplier business name"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="tel"
              placeholder="Phone number"
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <button type="submit" className="w-full py-2 rounded bg-[#652900] text-white text-xs font-semibold">
              Save Supplier
            </button>
          </form>
          <div className="lg:col-span-8 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] divide-y divide-[#E7CEB5]">
            {suppliers.length === 0 ? (
              <p className="p-6 text-xs text-[#795548] text-center">No suppliers added yet.</p>
            ) : (
              suppliers.map((s) => (
                <div key={s.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold">{s.name}</div>
                    <div className="text-[#795548]">{s.phone || 'No phone'}</div>
                  </div>
                  <span className="text-emerald-700 font-semibold">{s.isActive ? 'Active' : 'Inactive'}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'recipes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={createRecipe} className="lg:col-span-5 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 space-y-3 h-fit">
            <h2 className="text-sm font-bold">Create Draft Recipe / BOM</h2>
            <p className="text-[11px] text-[#795548]">
              No fabricated recipes exist by default. Enter verified kitchen quantities; owner approval activates stock deduction.
            </p>
            <select
              required
              value={recProdId}
              onChange={(e) => setRecProdId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            >
              <option value="">Select menu product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              required
              value={recMatId}
              onChange={(e) => setRecMatId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            >
              <option value="">Select raw material ingredient…</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.001"
              required
              placeholder="Quantity per single serving"
              value={recQty}
              onChange={(e) => setRecQty(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <button type="submit" className="w-full py-2 rounded bg-[#652900] text-white text-xs font-semibold">
              Save Draft Recipe
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] divide-y divide-[#E7CEB5]">
            {recipes.length === 0 ? (
              <p className="p-6 text-xs text-[#795548] text-center">No recipes defined yet.</p>
            ) : (
              recipes.map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold">{r.productName || prodNameMap.get(r.productId) || `Product #${r.productId}`}</div>
                    <div className="text-[#795548]">
                      Status: <strong className="uppercase">{r.activeVersionId ? 'Approved' : 'Draft'}</strong>
                      {r.estimatedCostPaise != null ? ` · Est. Food Cost: ${formatInr(r.estimatedCostPaise)}` : ''}
                    </div>
                  </div>
                  {!r.activeVersionId && hasPermission('recipes:approve') && (
                    <button
                      type="button"
                      onClick={() => void approveRecipe(r.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Approve BOM</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
