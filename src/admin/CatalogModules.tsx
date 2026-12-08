import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Upload, RefreshCw, X, Trash2 } from 'lucide-react';
import { apiRequest, formatInr } from '../lib/api';

interface AdminCategory {
  id: number;
  slug: string;
  name: string;
  menuGroup: string;
  displayOrder: number;
  isActive: boolean;
}

interface AdminProduct {
  id: number;
  categoryId: number;
  slug: string;
  name: string;
  description: string | null;
  dietary: string;
  regularPricePaise: number;
  sellingPricePaise: number;
  isActive: boolean;
  isAvailable: boolean;
  isFeatured: boolean;
  isArchived: boolean;
  availableDineIn: boolean;
  availableTakeaway: boolean;
  availableDelivery: boolean;
  variants: Array<{ id: number; label: string; pricePaise: number; isActive: boolean }>;
  images: Array<{ id: number; imageUrl: string; isPrimary: boolean; sortOrder: number }>;
}

export function ProductsModule() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [editing, setEditing] = useState<Partial<AdminProduct> | null>(null);
  const [priceRupees, setPriceRupees] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [pRes, cRes] = await Promise.all([
      apiRequest<{ products: AdminProduct[] }>('/api/v1/admin/products', { auth: true }),
      apiRequest<{ categories: AdminCategory[] }>('/api/v1/admin/categories', { auth: true }),
    ]);
    setProducts(pRes.products);
    setCategories(cRes.categories);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const filtered = products.filter((p) => {
    if (catFilter !== 'all' && String(p.categoryId) !== catFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!`${p.name} ${p.slug} ${catMap.get(p.categoryId) || ''}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const openCreate = () => {
    setEditing({
      name: '',
      categoryId: categories[0]?.id,
      dietary: 'veg',
      description: '',
      isActive: true,
      isAvailable: true,
      isFeatured: false,
      availableDineIn: true,
      availableTakeaway: true,
      availableDelivery: true,
    });
    setPriceRupees('100');
  };

  const openEdit = (p: AdminProduct) => {
    setEditing(p);
    setPriceRupees((p.sellingPricePaise / 100).toFixed(2));
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setMsg(null);
    try {
      const sellingPricePaise = Math.round(Number(priceRupees) * 100);
      if (editing.id) {
        await apiRequest(`/api/v1/admin/products/${editing.id}`, {
          method: 'PATCH',
          auth: true,
          body: {
            name: editing.name,
            categoryId: editing.categoryId,
            description: editing.description,
            dietary: editing.dietary,
            sellingPricePaise,
            regularPricePaise: Math.max(sellingPricePaise, editing.regularPricePaise || sellingPricePaise),
            isActive: editing.isActive,
            isAvailable: editing.isAvailable,
            isFeatured: editing.isFeatured,
            availableDineIn: editing.availableDineIn,
            availableTakeaway: editing.availableTakeaway,
            availableDelivery: editing.availableDelivery,
          },
        });
        setMsg('Product updated.');
      } else {
        await apiRequest('/api/v1/admin/products', {
          method: 'POST',
          auth: true,
          body: {
            name: editing.name,
            categoryId: editing.categoryId,
            description: editing.description,
            dietary: editing.dietary,
            sellingPricePaise,
            regularPricePaise: sellingPricePaise,
            isFeatured: editing.isFeatured,
          },
        });
        setMsg('Product created.');
      }
      setEditing(null);
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleFlag = async (p: AdminProduct, field: 'isAvailable' | 'isFeatured') => {
    await apiRequest(`/api/v1/admin/products/${p.id}`, {
      method: 'PATCH',
      auth: true,
      body: { [field]: !p[field] },
    });
    await load();
  };

  const uploadProductImage = async (productId: number, file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await apiRequest<{ url: string }>('/api/v1/admin/upload', {
        method: 'POST',
        auth: true,
        body: fd,
      });
      await apiRequest(`/api/v1/admin/products/${productId}/images`, {
        method: 'POST',
        auth: true,
        body: { imageUrl: uploaded.url, isPrimary: false },
      });
      await load();
      const refreshed = await apiRequest<{ products: AdminProduct[] }>('/api/v1/admin/products', { auth: true });
      const found = refreshed.products.find((x) => x.id === productId);
      if (found) setEditing(found);
      setMsg('Image uploaded and attached (up to 3 images per product).');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const removeImage = async (productId: number, imageId: number) => {
    await apiRequest(`/api/v1/admin/products/${productId}/images/${imageId}`, {
      method: 'DELETE',
      auth: true,
    });
    await load();
    setEditing((prev) =>
      prev && prev.images ? { ...prev, images: prev.images.filter((i) => i.id !== imageId) } : prev,
    );
  };

  const runMigrationSync = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ summary: { totalProductsInDb: number; productsImported: number } }>(
        '/api/v1/admin/migrate-menu',
        { method: 'POST', auth: true },
      );
      setMsg(
        `Idempotent menu sync complete: ${res.summary.productsImported} new, ${res.summary.totalProductsInDb} total products in DB.`,
      );
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Menu sync failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#321508]">Product Master ({products.length})</h1>
          <p className="text-xs text-[#795548]">
            Manage all menu items, prices, channel visibility, sold-out flags, and up to 3 images per product
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runMigrationSync()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E7CEB5] rounded-md hover:bg-[#F5DCC0] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Idempotent Menu Sync</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#652900] text-white rounded-md hover:bg-[#4E1F00] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-lg bg-[#FFFFFF] border border-[#D99A58]/50 text-xs">{msg}</div>}

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[#795548] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search 154+ products by name or category…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E7CEB5] rounded-md"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-[#E7CEB5] rounded-md"
        >
          <option value="all">All Categories ({categories.length})</option>
          {categories.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
        <div className="overflow-x-auto max-h-[620px]">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F5DCC0] text-[#795548] border-b border-[#E7CEB5] sticky top-0">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product</th>
                <th className="px-4 py-2.5 font-semibold">Category</th>
                <th className="px-4 py-2.5 font-semibold text-right">Base Price</th>
                <th className="px-4 py-2.5 font-semibold">Variants / Images</th>
                <th className="px-4 py-2.5 font-semibold">Status Controls</th>
                <th className="px-4 py-2.5 font-semibold text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7CEB5]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#F5DCC0]">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      {p.images[0]?.imageUrl && (
                        <img
                          src={p.images[0].imageUrl}
                          alt=""
                          className="h-9 w-9 rounded object-cover bg-[#F5DCC0] shrink-0"
                        />
                      )}
                      <div>
                        <div className="font-semibold text-[#321508]">{p.name}</div>
                        <div className="text-[11px] text-[#795548] uppercase">{p.dietary}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-[#795548]">{catMap.get(p.categoryId) || '—'}</td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums">{formatInr(p.sellingPricePaise)}</td>
                  <td className="px-4 py-2.5 text-[#795548]">
                    {p.variants.length} var · {p.images.length}/3 img
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleFlag(p, 'isAvailable')}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer ${
                          !p.isAvailable
                            ? 'bg-red-50 text-red-800 border-red-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {p.isAvailable ? 'Available' : 'Sold Out'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleFlag(p, 'isFeatured')}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer ${
                          p.isFeatured
                            ? 'bg-amber-50 text-amber-900 border-amber-300'
                            : 'bg-white text-[#795548] border-[#E7CEB5]'
                        }`}
                      >
                        {p.isFeatured ? 'Featured' : 'Standard'}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="px-2.5 py-1 rounded border border-[#E7CEB5] hover:bg-white font-medium cursor-pointer"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveProduct}
            className="bg-white rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E7CEB5] pb-3">
              <h2 className="font-bold text-base">
                {editing.id ? `Edit Product — ${editing.name}` : 'Create New Product'}
              </h2>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7CEB5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category *</label>
                <select
                  value={editing.categoryId || ''}
                  onChange={(e) => setEditing({ ...editing, categoryId: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-[#E7CEB5] rounded-md"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Base Price (INR) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={priceRupees}
                  onChange={(e) => setPriceRupees(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E7CEB5] rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Dietary</label>
                <select
                  value={editing.dietary || 'veg'}
                  onChange={(e) => setEditing({ ...editing, dietary: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7CEB5] rounded-md"
                >
                  <option value="veg">Veg</option>
                  <option value="non_veg">Non-Veg</option>
                  <option value="egg">Egg</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <textarea
                rows={2}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E7CEB5] rounded-md"
              />
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              {(
                [
                  ['availableDineIn', 'Dine-In'],
                  ['availableTakeaway', 'Takeaway'],
                  ['availableDelivery', 'Delivery'],
                  ['isFeatured', 'Featured'],
                  ['isAvailable', 'Available'],
                ] as const
              ).map(([field, lbl]) => (
                <label key={field} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editing[field])}
                    onChange={(e) => setEditing({ ...editing, [field]: e.target.checked })}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>

            {editing.id && (
              <div className="pt-3 border-t border-[#E7CEB5] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Product Images ({editing.images?.length || 0} / 3)
                  </span>
                  {(editing.images?.length || 0) < 3 && (
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F5DCC0] border border-[#E7CEB5] text-xs font-medium cursor-pointer hover:bg-[#F5DCC0]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file && editing.id) void uploadProductImage(editing.id, file);
                        }}
                      />
                    </label>
                  )}
                </div>
                <div className="flex gap-2">
                  {(editing.images || []).map((img) => (
                    <div key={img.id} className="relative h-20 w-20 rounded border border-[#E7CEB5] overflow-hidden">
                      <img src={img.imageUrl} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => editing.id && void removeImage(editing.id, img.id)}
                        className="absolute top-1 right-1 p-1 rounded bg-black/65 text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-md border border-[#E7CEB5] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-md bg-[#652900] text-white text-xs font-semibold cursor-pointer"
              >
                {busy ? 'Saving…' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function CategoriesAndOffersModule() {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [offers, setOffers] = useState<Array<{ id: number; name: string; code: string | null; discountType: string; discountValue: number; isActive: boolean }>>([]);
  const [combos, setCombos] = useState<Array<{ id: number; name: string; offerPricePaise: number; isActive: boolean }>>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState('cafe');
  const [newOfferName, setNewOfferName] = useState('');
  const [newOfferCode, setNewOfferCode] = useState('');
  const [newOfferVal, setNewOfferVal] = useState('10');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [c, o, cb] = await Promise.all([
      apiRequest<{ categories: AdminCategory[] }>('/api/v1/admin/categories', { auth: true }),
      apiRequest<{ offers: Array<{ id: number; name: string; code: string | null; discountType: string; discountValue: number; isActive: boolean }> }>('/api/v1/admin/offers', { auth: true }),
      apiRequest<{ combos: Array<{ id: number; name: string; offerPricePaise: number; isActive: boolean }> }>('/api/v1/admin/combos', { auth: true }),
    ]);
    setCategories(c.categories);
    setOffers(o.offers);
    setCombos(cb.combos);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiRequest('/api/v1/admin/categories', {
      method: 'POST',
      auth: true,
      body: { name: newCatName.trim(), menuGroup: newCatGroup },
    });
    setNewCatName('');
    setMsg('Category created.');
    await load();
  };

  const toggleCat = async (c: AdminCategory) => {
    await apiRequest(`/api/v1/admin/categories/${c.id}`, {
      method: 'PATCH',
      auth: true,
      body: { isActive: !c.isActive },
    });
    await load();
  };

  const addOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOfferName.trim()) return;
    await apiRequest('/api/v1/admin/offers', {
      method: 'POST',
      auth: true,
      body: {
        name: newOfferName.trim(),
        code: newOfferCode.trim() || undefined,
        discountType: 'percentage',
        discountValue: Math.round(Number(newOfferVal) * 100), // bps
      },
    });
    setNewOfferName('');
    setNewOfferCode('');
    setMsg('Offer created.');
    await load();
  };

  const toggleOffer = async (id: number, isActive: boolean) => {
    await apiRequest(`/api/v1/admin/offers/${id}`, {
      method: 'PATCH',
      auth: true,
      body: { isActive: !isActive },
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#321508]">Categories, Offers &amp; Combos</h1>
        <p className="text-xs text-[#795548]">Manage all 22+ menu categories, promotional coupon codes, and 18+ combos</p>
      </div>
      {msg && <div className="p-3 rounded bg-[#FFFFFF] border border-[#D99A58]/50 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Categories */}
        <section className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
          <h2 className="text-sm font-bold">Category Master ({categories.length})</h2>
          <form onSubmit={addCategory} className="flex gap-2">
            <input
              type="text"
              placeholder="New category name"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <select
              value={newCatGroup}
              onChange={(e) => setNewCatGroup(e.target.value)}
              className="px-2 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            >
              <option value="cafe">Café</option>
              <option value="breakfast">Breakfast</option>
              <option value="chinese">Chinese</option>
              <option value="biryani">Biryani</option>
              <option value="combos">Combos</option>
            </select>
            <button type="submit" className="px-3 py-1.5 rounded bg-[#652900] text-white text-xs font-semibold">
              Add
            </button>
          </form>
          <div className="max-h-80 overflow-y-auto divide-y divide-[#E7CEB5]">
            {categories.map((c) => (
              <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-[#795548] ml-2 uppercase text-[10px]">{c.menuGroup}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleCat(c)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    c.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {c.isActive ? 'Active' : 'Hidden'}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Offers + Combos */}
        <section className="space-y-6">
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
            <h2 className="text-sm font-bold">Offers &amp; Coupons ({offers.length})</h2>
            <form onSubmit={addOffer} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="Offer title"
                value={newOfferName}
                onChange={(e) => setNewOfferName(e.target.value)}
                className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
              <input
                type="text"
                placeholder="Code (e.g. CAFE10)"
                value={newOfferCode}
                onChange={(e) => setNewOfferCode(e.target.value.toUpperCase())}
                className="px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
              <div className="flex gap-1">
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={newOfferVal}
                  onChange={(e) => setNewOfferVal(e.target.value)}
                  className="w-14 px-2 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                  title="Discount %"
                />
                <button type="submit" className="flex-1 px-2.5 py-1.5 rounded bg-[#652900] text-white text-xs font-semibold">
                  Create
                </button>
              </div>
            </form>
            <div className="divide-y divide-[#E7CEB5]">
              {offers.length === 0 ? (
                <p className="text-xs text-[#795548] py-3">No coupon offers configured yet.</p>
              ) : (
                offers.map((o) => (
                  <div key={o.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold">{o.name}</span>
                      {o.code && <code className="ml-2 px-1.5 py-0.5 bg-[#F5DCC0] border rounded">{o.code}</code>}
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleOffer(o.id, o.isActive)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        o.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {o.isActive ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3">
            <h2 className="text-sm font-bold">Combo Master ({combos.length})</h2>
            <div className="max-h-56 overflow-y-auto divide-y divide-[#E7CEB5]">
              {combos.map((cb) => (
                <div key={cb.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="font-medium">{cb.name}</span>
                  <span className="font-bold tabular-nums text-[#652900]">{formatInr(cb.offerPricePaise)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
