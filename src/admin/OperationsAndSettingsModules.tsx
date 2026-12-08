import React, { useEffect, useState, useCallback } from 'react';
import { Download, Printer, QrCode } from 'lucide-react';
import { apiRequest, formatInr, formatIstTime } from '../lib/api';

const REPORT_TYPES = [
  ['sales_summary', 'Daily & Period Sales Summary'],
  ['product_sales', 'Product-Wise Sales'],
  ['category_sales', 'Category-Wise Sales'],
  ['channel_sales', 'Channel-Wise Sales (Dine-In / Takeaway / Delivery)'],
  ['cashier_closing', 'Cashier Closing & Collections'],
  ['gross_profit_estimate', 'Estimated Gross Profit & Operating Margin'],
  ['discounts', 'Offer & Discount Report'],
  ['tax_summary', 'Tax Summary'],
  ['stock_valuation', 'Current Stock Valuation'],
  ['low_stock', 'Low Stock Alerts'],
  ['wastage', 'Wastage & Spoilage Report'],
  ['purchases', 'Purchase & GRN Summary'],
  ['expenses', 'Operating Expenses'],
] as const;

export function ChannelsTablesZonesModule() {
  const [channels, setChannels] = useState<Array<{ id: number; channel: string; displayName: string; isEnabled: boolean; isPaused: boolean; closureMessage: string | null; minOrderPaise: number }>>([]);
  const [tables, setTables] = useState<Array<{ id: number; code: string; name: string; capacity: number; area: string | null; qrToken: string; qrDataUrl?: string; isActive: boolean }>>([]);
  const [zones, setZones] = useState<Array<{ id: number; name: string; pinCodesJson: string[]; areaNamesJson: string[]; maxRadiusKm: number | null; deliveryChargePaise: number; minOrderPaise: number; isBlocked: boolean; isActive: boolean }>>([]);
  const [zoneName, setZoneName] = useState('');
  const [zonePins, setZonePins] = useState('411045');
  const [zoneFeeRupees, setZoneFeeRupees] = useState('30');
  const [zoneMinRupees, setZoneMinRupees] = useState('200');
  const [tableCode, setTableCode] = useState('');
  const [tableName, setTableName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [ch, tb, zn] = await Promise.all([
      apiRequest<{ channels: typeof channels }>('/api/v1/admin/service-channels', { auth: true }),
      apiRequest<{ tables: typeof tables }>('/api/v1/admin/tables', { auth: true }),
      apiRequest<{ zones: typeof zones }>('/api/v1/admin/delivery-zones', { auth: true }),
    ]);
    setChannels(ch.channels || []);
    setTables(tb.tables || []);
    setZones(zn.zones || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleChannel = async (ch: (typeof channels)[number], field: 'isEnabled' | 'isPaused') => {
    await apiRequest(`/api/v1/admin/service-channels/${ch.channel}`, {
      method: 'PATCH',
      auth: true,
      body: { [field]: !ch[field] },
    });
    setMsg(`Updated ${ch.displayName} availability — live storefront synced.`);
    await load();
  };

  const addTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableCode.trim() || !tableName.trim()) return;
    await apiRequest('/api/v1/admin/tables', {
      method: 'POST',
      auth: true,
      body: { code: tableCode.trim(), name: tableName.trim(), capacity: 4 },
    });
    setTableCode('');
    setTableName('');
    setMsg('Dining table & QR token generated.');
    await load();
  };

  const addZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) return;
    await apiRequest('/api/v1/admin/delivery-zones', {
      method: 'POST',
      auth: true,
      body: {
        name: zoneName.trim(),
        pinCodes: zonePins.split(',').map((s) => s.trim()).filter(Boolean),
        deliveryChargePaise: Math.round((Number(zoneFeeRupees) || 0) * 100),
        minOrderPaise: Math.round((Number(zoneMinRupees) || 0) * 100),
      },
    });
    setZoneName('');
    setMsg('Delivery zone created.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#321508]">Service Channels, Tables &amp; Delivery Zones</h1>
        <p className="text-xs text-[#795548]">
          Instant global ON/OFF control for Dine-In, Takeaway &amp; Delivery, table QR codes, and delivery restrictions
        </p>
      </div>
      {msg && <div className="p-3 rounded bg-[#FFFFFF] border border-[#D99A58]/50 text-xs">{msg}</div>}

      {/* Service Channels */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {channels.map((ch) => (
          <div key={ch.id} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">{ch.displayName}</h2>
              <span
                className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                  ch.isEnabled && !ch.isPaused
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-800'
                }`}
              >
                {ch.isEnabled ? (ch.isPaused ? 'Paused' : 'ON') : 'OFF'}
              </span>
            </div>
            <p className="text-xs text-[#795548]">
              Min order: {formatInr(ch.minOrderPaise)}
              {ch.closureMessage ? ` · ${ch.closureMessage}` : ''}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void toggleChannel(ch, 'isEnabled')}
                className={`flex-1 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  ch.isEnabled ? 'bg-red-50 text-red-800 border border-red-200' : 'bg-emerald-700 text-white'
                }`}
              >
                {ch.isEnabled ? 'Turn OFF' : 'Turn ON'}
              </button>
              <button
                type="button"
                onClick={() => void toggleChannel(ch, 'isPaused')}
                className="px-3 py-1.5 rounded border border-[#E7CEB5] text-xs font-medium cursor-pointer"
              >
                {ch.isPaused ? 'Resume' : 'Pause'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Tables & Delivery Zones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <QrCode className="h-4 w-4 text-[#652900]" />
              <span>Dining Tables &amp; QR Codes ({tables.length})</span>
            </h2>
          </div>
          <form onSubmit={addTable} className="flex gap-2">
            <input
              type="text"
              placeholder="Code (T-09)"
              value={tableCode}
              onChange={(e) => setTableCode(e.target.value)}
              className="w-24 px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="text"
              placeholder="Table label"
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              className="flex-1 px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <button type="submit" className="px-3 py-1.5 rounded bg-[#652900] text-white text-xs font-semibold">
              Add
            </button>
          </form>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {tables.map((t) => (
              <div key={t.id} className="border border-[#E7CEB5] rounded-lg p-2.5 text-center">
                {t.qrDataUrl && <img src={t.qrDataUrl} alt={t.code} className="w-20 h-20 mx-auto" />}
                <div className="font-bold text-xs mt-1">{t.code}</div>
                <div className="text-[10px] text-[#795548] truncate">{t.name}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
          <h2 className="text-sm font-bold">Delivery Zones &amp; PIN Restrictions ({zones.length})</h2>
          <form onSubmit={addZone} className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="Zone name (e.g. Baner Core)"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              className="col-span-2 px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="text"
              placeholder="PIN codes (comma sep)"
              value={zonePins}
              onChange={(e) => setZonePins(e.target.value)}
              className="col-span-2 px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="number"
              placeholder="Fee (INR)"
              value={zoneFeeRupees}
              onChange={(e) => setZoneFeeRupees(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="number"
              placeholder="Min Order (INR)"
              value={zoneMinRupees}
              onChange={(e) => setZoneMinRupees(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <button type="submit" className="col-span-2 py-2 rounded bg-[#652900] text-white text-xs font-semibold">
              Add Delivery Zone
            </button>
          </form>
          <div className="divide-y divide-[#E7CEB5] text-xs">
            {zones.length === 0 ? (
              <p className="py-4 text-[#795548]">
                No delivery zones configured yet. Add zones and store coordinates before enabling Delivery.
              </p>
            ) : (
              zones.map((z) => (
                <div key={z.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{z.name}</div>
                    <div className="text-[11px] text-[#795548]">
                      PINs: {(z.pinCodesJson || []).join(', ') || 'All'} · Fee {formatInr(z.deliveryChargePaise)} · Min {formatInr(z.minOrderPaise)}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold uppercase">{z.isBlocked ? 'Blocked' : 'Active'}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function ReportsAndExpensesModule() {
  const [reportType, setReportType] = useState<string>('sales_summary');
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportData, setReportData] = useState<{
    reportType: string;
    disclaimer?: string;
    summary?: Record<string, unknown>;
    rows: Array<Record<string, string | number>>;
  } | null>(null);
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expenses, setExpenses] = useState<Array<{ id: number; description: string; amountPaise: number; status: string; incurredAt: string }>>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    const qs = new URLSearchParams({ type: reportType, from, to });
    const res = await apiRequest<typeof reportData>(`/api/v1/admin/reports?${qs.toString()}`, { auth: true });
    setReportData(res);
  }, [reportType, from, to]);

  const loadExpenses = useCallback(async () => {
    const res = await apiRequest<{ expenses: typeof expenses }>('/api/v1/admin/expenses', { auth: true }).catch(() => ({ expenses: [] }));
    setExpenses(res.expenses || []);
  }, []);

  useEffect(() => {
    void loadReport();
    void loadExpenses();
  }, [loadReport, loadExpenses]);

  const downloadCsv = async () => {
    const qs = new URLSearchParams({ type: reportType, from, to, format: 'csv' });
    const csv = await apiRequest<string>(`/api/v1/admin/reports?${qs.toString()}`, { auth: true });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `seven-eleven-${reportType}-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDesc.trim() || !expAmount) return;
    await apiRequest('/api/v1/admin/expenses', {
      method: 'POST',
      auth: true,
      body: {
        description: expDesc.trim(),
        amountPaise: Math.round(Number(expAmount) * 100),
      },
    });
    setExpDesc('');
    setExpAmount('');
    setMsg('Expense recorded.');
    await loadExpenses();
    await loadReport();
  };

  const cols = reportData?.rows?.[0] ? Object.keys(reportData.rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#321508]">Reports &amp; Expenses</h1>
          <p className="text-xs text-[#795548]">
            Filtered operational &amp; financial reports with live CSV export and management profit estimates
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => void downloadCsv()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#652900] text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white border border-[#E7CEB5] text-xs font-medium cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {msg && <div className="p-3 rounded bg-[#FFFFFF] border border-[#D99A58]/50 text-xs">{msg}</div>}

      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 flex flex-wrap gap-3 items-end no-print">
        <div className="flex-1 min-w-[220px]">
          <label className="block text-[11px] font-semibold text-[#795548] mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
          >
            {REPORT_TYPES.map(([val, lbl]) => (
              <option key={val} value={val}>
                {lbl}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#795548] mb-1">From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#795548] mb-1">To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[#E7CEB5] rounded-md" />
        </div>
      </div>

      {reportData?.disclaimer && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {reportData.disclaimer}
        </div>
      )}

      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F5DCC0] border-b border-[#E7CEB5] text-[#795548]">
              <tr>
                {cols.map((c) => (
                  <th key={c} className="px-4 py-2.5 font-semibold uppercase text-[11px]">
                    {c.replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7CEB5]">
              {!reportData || reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, cols.length)} className="px-4 py-8 text-center text-[#795548]">
                    No records in selected period for this report.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, i) => (
                  <tr key={i}>
                    {cols.map((c) => (
                      <td key={c} className="px-4 py-2.5 tabular-nums">
                        {String(row[c] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Expense Entry */}
      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4 no-print">
        <h2 className="text-sm font-bold">Quick Expense Entry</h2>
        <form onSubmit={addExpense} className="flex flex-wrap gap-2">
          <input
            type="text"
            required
            placeholder="Expense description (e.g., LPG cylinder refill, milk crates)"
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
            className="flex-1 min-w-[240px] px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
          />
          <input
            type="number"
            step="0.01"
            required
            placeholder="Amount (INR)"
            value={expAmount}
            onChange={(e) => setExpAmount(e.target.value)}
            className="w-36 px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md tabular-nums"
          />
          <button type="submit" className="px-4 py-1.5 rounded bg-[#321508] text-white text-xs font-semibold">
            Log Expense
          </button>
        </form>
        {expenses.length > 0 && (
          <div className="divide-y divide-[#E7CEB5] text-xs max-h-48 overflow-y-auto">
            {expenses.slice(0, 10).map((ex) => (
              <div key={ex.id} className="py-2 flex justify-between">
                <span>{ex.description}</span>
                <span className="font-bold tabular-nums">{formatInr(ex.amountPaise)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CmsAndHeroModule() {
  const [cmsTab, setCmsTab] = useState<'hero' | 'sections' | 'qr' | 'pages'>('hero');
  const [slides, setSlides] = useState<Array<{ id: number; heading: string | null; subheading: string | null; mediaType: string; desktopImageUrl: string | null; videoUrl: string | null; status: string; isActive: boolean }>>([]);
  const [sections, setSections] = useState<Array<{ id: number; sectionKey: string; title: string; subtitle: string | null; status: string; isVisible: boolean; displayOrder: number }>>([]);
  const [qrLinks, setQrLinks] = useState<Array<{ id: number; code: string; qrType: string; label: string; destinationUrl: string; isActive: boolean; scanCount: number; qrDataUrl?: string }>>([]);
  const [selectedSlug, setSelectedSlug] = useState<'terms' | 'refund-policy' | 'delivery-policy' | 'faq'>('terms');
  const [pageTitle, setPageTitle] = useState('');
  const [pageJsonText, setPageJsonText] = useState('');

  // Hero form
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [mediaUrl, setMediaUrl] = useState('/assets/images/hero/hero-1.webp');

  // QR Redirect form
  const [qrCode, setQrCode] = useState('');
  const [qrType, setQrType] = useState('general_menu');
  const [qrLabel, setQrLabel] = useState('');
  const [qrDest, setQrDest] = useState('/menu/?source=qr_menu');

  // Store Links form
  const [googleBizUrl, setGoogleBizUrl] = useState('');
  const [googleRevUrl, setGoogleRevUrl] = useState('');
  const [ga4Id, setGa4Id] = useState('');

  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [heroRes, secRes, qrRes] = await Promise.all([
      apiRequest<{ slides: typeof slides }>('/api/v1/admin/hero', { auth: true }).catch(() => ({ slides: [] })),
      apiRequest<{ sections: typeof sections }>('/api/v1/admin/website/sections', { auth: true }).catch(() => ({ sections: [] })),
      apiRequest<{ redirects: typeof qrLinks }>('/api/v1/admin/qr-redirects', { auth: true }).catch(() => ({ redirects: [] })),
    ]);
    setSlides(heroRes.slides || []);
    setSections(secRes.sections || []);
    setQrLinks(qrRes.redirects || []);
  }, []);

  const loadPage = useCallback(async (slug: string) => {
    const res = await apiRequest<{ page: { title: string; contentJson: unknown } | null }>(
      `/api/v1/admin/website/pages/${slug}`,
      { auth: true },
    ).catch(() => ({ page: null }));
    if (res.page) {
      setPageTitle(res.page.title);
      setPageJsonText(JSON.stringify(res.page.contentJson, null, 2));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (cmsTab === 'pages') {
      void loadPage(selectedSlug);
    }
  }, [cmsTab, selectedSlug, loadPage]);

  const addSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    if (!title.trim()) return;
    const isVideo = mediaUrl.trim().endsWith('.mp4');
    await apiRequest('/api/v1/admin/hero', {
      method: 'POST',
      auth: true,
      body: {
        heading: title.trim(),
        subheading: subtitle.trim() || undefined,
        mediaType: isVideo ? 'video' : 'image',
        desktopImageUrl: isVideo ? '/assets/images/hero/hero-1.webp' : mediaUrl.trim(),
        videoUrl: isVideo ? mediaUrl.trim() : null,
        status: 'published',
      },
    });
    setTitle('');
    setSubtitle('');
    setMsg('Hero slide published to live storefront.');
    await load();
  };

  const toggleSlide = async (s: (typeof slides)[number]) => {
    await apiRequest(`/api/v1/admin/hero/${s.id}`, {
      method: 'PATCH',
      auth: true,
      body: { isActive: !s.isActive },
    });
    await load();
  };

  const toggleSection = async (sec: (typeof sections)[number], patch: { isVisible?: boolean; status?: string; displayOrder?: number }) => {
    await apiRequest(`/api/v1/admin/website/sections/${sec.id}`, {
      method: 'PATCH',
      auth: true,
      body: patch,
    });
    setMsg(`Updated section "${sec.title}".`);
    await load();
  };

  const createQr = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setMsg(null);
    try {
      await apiRequest('/api/v1/admin/qr-redirects', {
        method: 'POST',
        auth: true,
        body: {
          code: qrCode.trim(),
          qrType,
          label: qrLabel.trim(),
          destinationUrl: qrDest.trim(),
        },
      });
      setQrCode('');
      setQrLabel('');
      setMsg('Permanent QR redirect created.');
      await load();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create QR redirect.');
    }
  };

  const toggleQrActive = async (q: (typeof qrLinks)[number]) => {
    await apiRequest(`/api/v1/admin/qr-redirects/${q.id}`, {
      method: 'PATCH',
      auth: true,
      body: { isActive: !q.isActive },
    });
    await load();
  };

  const saveCmsPage = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    try {
      const parsed = JSON.parse(pageJsonText);
      await apiRequest(`/api/v1/admin/website/pages/${selectedSlug}`, {
        method: 'PUT',
        auth: true,
        body: { title: pageTitle.trim() || selectedSlug, contentJson: parsed, status: 'published' },
      });
      setMsg(`Saved CMS page "${selectedSlug}".`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Invalid JSON format.');
    }
  };

  const saveStoreLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    try {
      await apiRequest('/api/v1/admin/website/store-profile', {
        method: 'PATCH',
        auth: true,
        body: {
          googleBusinessUrl: googleBizUrl.trim() || undefined,
          googleReviewUrl: googleRevUrl.trim() || undefined,
          analyticsConfigJson: ga4Id.trim() ? { ga4MeasurementId: ga4Id.trim() } : undefined,
        },
      });
      setMsg('Store links & analytics IDs saved.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save store profile links.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#321508]">Website CMS, Sections &amp; Permanent QR Manager</h1>
          <p className="text-xs text-[#795548]">
            Manage hero banners, homepage section order/visibility, permanent dynamic QR destinations, and policy drafts
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['hero', 'Hero Slider'],
              ['sections', `Homepage Sections (${sections.length})`],
              ['qr', `Permanent QRs (${qrLinks.length})`],
              ['pages', 'Pages & Links'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setCmsTab(key);
                setMsg(null);
                setErrMsg(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                cmsTab === key
                  ? 'bg-[#652900] text-white border-[#652900]'
                  : 'bg-white text-[#321508] border-[#E7CEB5] hover:bg-[#F5DCC0]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{msg}</div>}
      {errMsg && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">{errMsg}</div>}

      {cmsTab === 'hero' && (
        <div className="space-y-5">
          <form onSubmit={addSlide} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Slide headline"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="text"
              placeholder="Subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="text"
              placeholder="/assets/images/hero/hero-1.webp or /uploads/..."
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <button type="submit" className="px-4 py-1.5 rounded bg-[#652900] text-white text-xs font-semibold cursor-pointer">
              Publish Slide
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {slides.map((s) => (
              <div key={s.id} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
                <img
                  src={s.desktopImageUrl || '/assets/images/hero/hero-1.webp'}
                  alt={s.heading || 'Hero slide'}
                  className="h-36 w-full object-cover bg-[#321508]"
                />
                <div className="p-4 flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-xs">{s.heading || 'Untitled Slide'}</div>
                    <div className="text-[11px] text-[#795548] mt-0.5 line-clamp-2">{s.subheading}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleSlide(s)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 cursor-pointer ${
                      s.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {s.isActive ? 'Live' : 'Hidden'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {cmsTab === 'sections' && (
        <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] divide-y divide-[#E7CEB5]">
          {sections.map((sec) => (
            <div key={sec.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-[#321508]">
                  #{sec.displayOrder} · {sec.title}{' '}
                  <span className="font-mono text-[10px] text-[#795548]">({sec.sectionKey})</span>
                </div>
                {sec.subtitle && <p className="text-[#795548] mt-0.5">{sec.subtitle}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleSection(sec, { displayOrder: Math.max(1, sec.displayOrder - 1) })}
                  className="px-2 py-1 rounded border border-[#E7CEB5] text-[11px] cursor-pointer"
                >
                  Move Up
                </button>
                <button
                  type="button"
                  onClick={() => void toggleSection(sec, { displayOrder: sec.displayOrder + 1 })}
                  className="px-2 py-1 rounded border border-[#E7CEB5] text-[11px] cursor-pointer"
                >
                  Move Down
                </button>
                <button
                  type="button"
                  onClick={() => void toggleSection(sec, { status: sec.status === 'published' ? 'draft' : 'published' })}
                  className="px-2.5 py-1 rounded border border-[#E7CEB5] text-[11px] font-semibold cursor-pointer"
                >
                  {sec.status === 'published' ? 'Published' : 'Draft'}
                </button>
                <button
                  type="button"
                  onClick={() => void toggleSection(sec, { isVisible: !sec.isVisible })}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    sec.isVisible ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {sec.isVisible ? 'Visible' : 'Hidden'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {cmsTab === 'qr' && (
        <div className="space-y-5">
          <form onSubmit={createQr} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 grid grid-cols-1 md:grid-cols-5 gap-3">
            <input
              type="text"
              required
              placeholder="Code (e.g. menu-summer)"
              value={qrCode}
              onChange={(e) => setQrCode(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <select
              value={qrType}
              onChange={(e) => setQrType(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            >
              <option value="general_menu">General Menu</option>
              <option value="branch_menu">Branch Menu</option>
              <option value="table_order">Table Order</option>
              <option value="google_review">Google Review</option>
              <option value="promo_campaign">Promo Campaign</option>
            </select>
            <input
              type="text"
              required
              placeholder="Label"
              value={qrLabel}
              onChange={(e) => setQrLabel(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <input
              type="text"
              required
              placeholder="/menu/?source=qr_menu or https://g.page/..."
              value={qrDest}
              onChange={(e) => setQrDest(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <button type="submit" className="px-4 py-1.5 rounded bg-[#652900] text-white text-xs font-semibold cursor-pointer">
              Create QR Link
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {qrLinks.map((q) => (
              <div key={q.id} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-4 flex gap-3 items-start">
                {q.qrDataUrl && (
                  <img src={q.qrDataUrl} alt={`QR ${q.code}`} className="h-20 w-20 rounded-lg border border-[#E7CEB5] shrink-0" />
                )}
                <div className="flex-1 min-w-0 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#652900]">/qr/{q.code}</span>
                    <button
                      type="button"
                      onClick={() => void toggleQrActive(q)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        q.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {q.isActive ? 'Active' : 'Disabled'}
                    </button>
                  </div>
                  <div className="font-semibold text-[#321508] truncate">{q.label}</div>
                  <div className="text-[11px] text-[#795548] truncate" title={q.destinationUrl}>
                    → {q.destinationUrl}
                  </div>
                  <div className="text-[10px] text-[#795548]">Scans: {q.scanCount}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {cmsTab === 'pages' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={saveCmsPage} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#321508]">Policy &amp; FAQ CMS Pages</h2>
              <select
                value={selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value as typeof selectedSlug)}
                className="px-2.5 py-1 text-xs border border-[#E7CEB5] rounded-md"
              >
                <option value="terms">Terms &amp; Conditions (Draft)</option>
                <option value="refund-policy">Refund Policy (Draft)</option>
                <option value="delivery-policy">Delivery Policy (Draft)</option>
                <option value="faq">FAQ Items</option>
              </select>
            </div>
            <input
              type="text"
              value={pageTitle}
              onChange={(e) => setPageTitle(e.target.value)}
              placeholder="Page title"
              className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
            />
            <textarea
              rows={10}
              value={pageJsonText}
              onChange={(e) => setPageJsonText(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#E7CEB5] rounded-md"
            />
            <button type="submit" className="px-4 py-2 rounded bg-[#652900] text-white text-xs font-semibold cursor-pointer">
              Save CMS Page
            </button>
          </form>

          <form onSubmit={saveStoreLinks} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#321508]">Google Business, Review &amp; Analytics Config</h2>
            <p className="text-[11px] text-[#795548]">
              Only safe HTTPS Google Maps / Business links are permitted. Analytics tracking stays inactive until an explicit GA4 Measurement ID is configured.
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-[#795548] mb-1">Google Business Profile URL</label>
              <input
                type="url"
                value={googleBizUrl}
                onChange={(e) => setGoogleBizUrl(e.target.value)}
                placeholder="https://www.google.com/maps/..."
                className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#795548] mb-1">Google Review URL</label>
              <input
                type="url"
                value={googleRevUrl}
                onChange={(e) => setGoogleRevUrl(e.target.value)}
                placeholder="https://g.page/r/..."
                className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#795548] mb-1">Optional GA4 Measurement ID</label>
              <input
                type="text"
                value={ga4Id}
                onChange={(e) => setGa4Id(e.target.value)}
                placeholder="G-XXXXXXXXXX"
                className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded bg-[#321508] text-white text-xs font-semibold cursor-pointer">
              Save Store Links
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function SettingsUsersAuditModule() {
  const [store, setStore] = useState<{
    id: number;
    fullName: string;
    phone: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
    isOpen: boolean;
    temporaryClosureMessage: string | null;
  } | null>(null);
  const [taxes, setTaxes] = useState<Array<{ id: number; name: string; rateBps: number; isInclusive: boolean; approvedByOwner: boolean }>>([]);
  const [users, setUsers] = useState<Array<{ id: number; email: string; displayName: string | null; roles: Array<{ id: number; code: string; name: string }> }>>([]);
  const [allRoles, setAllRoles] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [logs, setLogs] = useState<Array<{ id: number; action: string; entityType: string; entityId: string | null; createdAt: string }>>([]);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [taxPct, setTaxPct] = useState('0');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [sRes, uRes, aRes] = await Promise.all([
      apiRequest<{ store: typeof store; taxConfigurations: typeof taxes }>('/api/v1/admin/settings', { auth: true }).catch(() => null),
      apiRequest<{ users: typeof users; roles: typeof allRoles }>('/api/v1/admin/users', { auth: true }).catch(() => null),
      apiRequest<{ logs: typeof logs }>('/api/v1/admin/audit-logs', { auth: true }).catch(() => null),
    ]);
    if (sRes?.store) {
      setStore(sRes.store);
      setLat(sRes.store.latitude != null ? String(sRes.store.latitude) : '');
      setLng(sRes.store.longitude != null ? String(sRes.store.longitude) : '');
    }
    if (sRes?.taxConfigurations) {
      setTaxes(sRes.taxConfigurations);
      if (sRes.taxConfigurations[0]) {
        setTaxPct(String(sRes.taxConfigurations[0].rateBps / 100));
      }
    }
    if (uRes) {
      setUsers(uRes.users || []);
      setAllRoles(uRes.roles || []);
    }
    if (aRes) setLogs(aRes.logs || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;
    await apiRequest('/api/v1/admin/settings/store', {
      method: 'PATCH',
      auth: true,
      body: {
        isOpen: store.isOpen,
        temporaryClosureMessage: store.temporaryClosureMessage,
        latitude: lat.trim() ? Number(lat) : null,
        longitude: lng.trim() ? Number(lng) : null,
      },
    });
    setMsg('Store profile & coordinates saved.');
    await load();
  };

  const saveTax = async () => {
    const t = taxes[0];
    if (!t) return;
    const rateBps = Math.round((Number(taxPct) || 0) * 100);
    await apiRequest(`/api/v1/admin/settings/tax/${t.id}`, {
      method: 'PATCH',
      auth: true,
      body: {
        name: rateBps === 0 ? 'Tax Exempt (0%)' : `GST (${(rateBps / 100).toFixed(1)}%)`,
        rateBps,
        cgstBps: Math.floor(rateBps / 2),
        sgstBps: Math.ceil(rateBps / 2),
        approvedByOwner: true,
      },
    });
    setMsg('Tax configuration updated.');
    await load();
  };

  const assignRole = async (userId: number, roleCode: string) => {
    await apiRequest(`/api/v1/admin/users/${userId}/roles`, {
      method: 'POST',
      auth: true,
      body: { roleCodes: [roleCode] },
    });
    setMsg('Staff role updated.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#321508]">Settings, 8-Role RBAC &amp; Audit Logs</h1>
        <p className="text-xs text-[#795548]">
          Store open/closed switch, Baner coordinates, editable tax rate (0% default), staff roles, and immutable audit trail
        </p>
      </div>
      {msg && <div className="p-3 rounded bg-[#FFFFFF] border border-[#D99A58]/50 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {store && (
          <form onSubmit={saveStore} className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
            <h2 className="text-sm font-bold">Store Status &amp; Verified Baner Coordinates</h2>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={store.isOpen}
                onChange={(e) => setStore({ ...store, isOpen: e.target.checked })}
              />
              <span>Store Open for Online Ordering</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#795548] mb-1">Latitude</label>
                <input
                  type="text"
                  placeholder="Enter verified latitude"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#795548] mb-1">Longitude</label>
                <input
                  type="text"
                  placeholder="Enter verified longitude"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#E7CEB5] rounded-md"
                />
              </div>
            </div>
            <button type="submit" className="px-4 py-2 rounded bg-[#652900] text-white text-xs font-semibold">
              Save Store Settings
            </button>
          </form>
        )}

        <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-4">
          <h2 className="text-sm font-bold">Tax Configuration (Default 0% Until Accountant Approves)</h2>
          <div className="flex items-center gap-3">
            <input
              type="number"
              step="0.5"
              min="0"
              max="28"
              value={taxPct}
              onChange={(e) => setTaxPct(e.target.value)}
              className="w-28 px-3 py-1.5 text-sm border border-[#E7CEB5] rounded-md tabular-nums"
            />
            <span className="text-xs text-[#795548]">% total GST (split 50/50 CGST + SGST)</span>
            <button
              type="button"
              onClick={() => void saveTax()}
              className="ml-auto px-4 py-1.5 rounded bg-[#321508] text-white text-xs font-semibold"
            >
              Update Tax
            </button>
          </div>
          <p className="text-[11px] text-[#795548]">
            Offline payment modes active: Cash (Counter/COD) and Manual UPI (Counter QR). Zero online payment gateways configured.
          </p>
        </div>
      </div>

      {/* Staff Roles */}
      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] p-5 space-y-3">
        <h2 className="text-sm font-bold">Staff &amp; 8-Role RBAC ({users.length})</h2>
        <div className="divide-y divide-[#E7CEB5]">
          {users.map((u) => (
            <div key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold">{u.displayName || u.email}</div>
                <div className="text-[#795548]">{u.email}</div>
              </div>
              <select
                value={u.roles[0]?.code || ''}
                onChange={(e) => void assignRole(u.id, e.target.value)}
                className="px-2.5 py-1 text-xs border border-[#E7CEB5] rounded-md"
              >
                {allRoles.map((r) => (
                  <option key={r.id} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E7CEB5] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#E7CEB5] font-bold text-xs uppercase text-[#795548]">
          Immutable Audit Trail ({logs.length})
        </div>
        <div className="max-h-64 overflow-y-auto divide-y divide-[#E7CEB5] text-xs">
          {logs.slice(0, 40).map((l) => (
            <div key={l.id} className="px-5 py-2 flex items-center justify-between">
              <span>
                <strong className="font-mono text-[#652900]">{l.action}</strong> · {l.entityType}
                {l.entityId ? ` #${l.entityId}` : ''}
              </span>
              <span className="text-[#795548]">{formatIstTime(l.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
