export type RoleCode =
  | 'owner_super_admin'
  | 'restaurant_manager'
  | 'cashier'
  | 'kitchen_operator'
  | 'purchase_operator'
  | 'inventory_operator'
  | 'delivery_operator'
  | 'website_content_manager';

export interface RoleDefinition {
  code: RoleCode;
  name: string;
  description: string;
  permissions: string[];
}

export const ALL_PERMISSIONS: Array<{ code: string; module: string; action: string; description: string }> = [
  { code: 'dashboard:read', module: 'dashboard', action: 'read', description: 'View Admin Dashboard KPIs and charts' },
  { code: 'orders:read', module: 'orders', action: 'read', description: 'View customer orders' },
  { code: 'orders:manage', module: 'orders', action: 'manage', description: 'Accept, reject, cancel and update order status' },
  { code: 'orders:delivery', module: 'orders', action: 'delivery', description: 'Manage assigned delivery order dispatch and delivery' },
  { code: 'kds:read', module: 'kds', action: 'read', description: 'View Kitchen Order Display (without financial PII)' },
  { code: 'kds:manage', module: 'kds', action: 'manage', description: 'Mark KOT items Preparing and Ready' },
  { code: 'payments:read', module: 'payments', action: 'read', description: 'View bills, payments and outstanding balances' },
  { code: 'payments:record', module: 'payments', action: 'record', description: 'Record cash and manual UPI payments' },
  { code: 'payments:refund', module: 'payments', action: 'refund', description: 'Approve and post manual refunds' },
  { code: 'catalog:read', module: 'catalog', action: 'read', description: 'View categories, products, variants and add-ons' },
  { code: 'catalog:write', module: 'catalog', action: 'write', description: 'Create, edit and archive products, categories and pricing' },
  { code: 'offers:manage', module: 'offers', action: 'manage', description: 'Manage offers, coupons and combos' },
  { code: 'cms:manage', module: 'cms', action: 'manage', description: 'Manage hero slides, CMS pages, gallery and SEO' },
  { code: 'channels:manage', module: 'channels', action: 'manage', description: 'Control Dine-In, Takeaway, Delivery, tables and delivery zones' },
  { code: 'purchases:read', module: 'purchases', action: 'read', description: 'View suppliers, purchase orders, GRNs and invoices' },
  { code: 'purchases:manage', module: 'purchases', action: 'manage', description: 'Create suppliers, POs, GRNs, invoices and returns' },
  { code: 'inventory:read', module: 'inventory', action: 'read', description: 'View raw materials, stock balances and ledger' },
  { code: 'inventory:manage', module: 'inventory', action: 'manage', description: 'Post opening stock, adjustments, counts and wastage' },
  { code: 'recipes:read', module: 'recipes', action: 'read', description: 'View recipes and BOM costing' },
  { code: 'recipes:write', module: 'recipes', action: 'write', description: 'Create and edit draft recipes' },
  { code: 'recipes:approve', module: 'recipes', action: 'approve', description: 'Approve recipes for automatic inventory deduction' },
  { code: 'sop:read', module: 'sop', action: 'read', description: 'View approved preparation SOPs and kitchen checklists' },
  { code: 'sop:write', module: 'sop', action: 'write', description: 'Create and edit draft preparation SOPs' },
  { code: 'sop:approve', module: 'sop', action: 'approve', description: 'Approve and activate kitchen preparation SOPs' },
  { code: 'costing:read', module: 'costing', action: 'read', description: 'View internal food cost, packaging cost, and gross margin analysis' },
  { code: 'expenses:manage', module: 'expenses', action: 'manage', description: 'Create and approve operational expenses' },
  { code: 'reports:read', module: 'reports', action: 'read', description: 'View and export sales, inventory and financial reports' },
  { code: 'users:manage', module: 'users', action: 'manage', description: 'Manage staff accounts and role assignments' },
  { code: 'settings:manage', module: 'settings', action: 'manage', description: 'Manage store profile, tax config and payment modes' },
  { code: 'audit:read', module: 'audit', action: 'read', description: 'View immutable audit logs' },
];

const ALL_PERM_CODES = ALL_PERMISSIONS.map((p) => p.code);

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    code: 'owner_super_admin',
    name: 'Owner / Super Admin',
    description: 'Full access across all ERP, financial, inventory, CMS, and security settings.',
    permissions: ALL_PERM_CODES,
  },
  {
    code: 'restaurant_manager',
    name: 'Restaurant Manager',
    description: 'Daily restaurant operations, catalog, pricing, orders, KDS, purchases, inventory, and reporting.',
    permissions: [
      'dashboard:read',
      'orders:read',
      'orders:manage',
      'kds:read',
      'kds:manage',
      'payments:read',
      'payments:record',
      'catalog:read',
      'catalog:write',
      'offers:manage',
      'cms:manage',
      'channels:manage',
      'purchases:read',
      'purchases:manage',
      'inventory:read',
      'inventory:manage',
      'recipes:read',
      'recipes:write',
      'sop:read',
      'sop:write',
      'sop:approve',
      'costing:read',
      'expenses:manage',
      'reports:read',
      'users:manage',
    ],
  },
  {
    code: 'cashier',
    name: 'Cashier',
    description: 'Counter billing, order completion, manual payment collection, and daily closing reports.',
    permissions: [
      'dashboard:read',
      'orders:read',
      'orders:manage',
      'payments:read',
      'payments:record',
      'catalog:read',
      'reports:read',
    ],
  },
  {
    code: 'kitchen_operator',
    name: 'Kitchen Operator',
    description: 'Kitchen Order Display queue (Preparing / Ready), approved Preparation SOPs, and kitchen wastage logging without financial exposure.',
    permissions: ['kds:read', 'kds:manage', 'catalog:read', 'sop:read', 'inventory:manage'],
  },
  {
    code: 'purchase_operator',
    name: 'Purchase Operator',
    description: 'Suppliers, purchase requests/orders, Goods Received Notes, invoices, returns, and supplier payments.',
    permissions: ['purchases:read', 'purchases:manage', 'inventory:read', 'reports:read'],
  },
  {
    code: 'inventory_operator',
    name: 'Inventory Operator',
    description: 'Raw material master, opening stock, stock counts, adjustments, wastage, and draft recipes.',
    permissions: [
      'purchases:read',
      'inventory:read',
      'inventory:manage',
      'recipes:read',
      'recipes:write',
      'sop:read',
      'sop:write',
      'costing:read',
      'reports:read',
    ],
  },
  {
    code: 'delivery_operator',
    name: 'Delivery Operator',
    description: 'Assigned delivery orders, dispatch/delivered status updates, and COD handover recording.',
    permissions: ['orders:read', 'orders:delivery', 'payments:record'],
  },
  {
    code: 'website_content_manager',
    name: 'Website Content Manager',
    description: 'Hero slides, gallery, CMS pages, SEO metadata, and product descriptions/images.',
    permissions: ['catalog:read', 'catalog:write', 'cms:manage'],
  },
];

export const ORDER_TRANSITIONS: Record<string, string[]> = {
  new: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'served', 'collected', 'completed', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: ['completed'],
  served: ['completed'],
  collected: ['completed'],
  completed: [],
  cancelled: [],
  rejected: [],
};

export function canTransitionOrder(fromStatus: string, toStatus: string): boolean {
  const allowed = ORDER_TRANSITIONS[fromStatus] ?? [];
  return allowed.includes(toStatus);
}
