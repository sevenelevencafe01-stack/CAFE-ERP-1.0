import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ============================================================================
// DOMAIN 1: STORES, AUTH, 8-ROLE RBAC & SETTINGS
// ============================================================================

export const stores = pgTable('stores', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  whatsapp: text('whatsapp').notNull(),
  address: text('address').notNull(),
  website: text('website'),
  instagram: text('instagram'),
  facebook: text('facebook'),
  mapsSearch: text('maps_search'),
  slug: text('slug'),
  openingHoursJson: jsonb('opening_hours_json'),
  googleBusinessUrl: text('google_business_url'),
  googleReviewUrl: text('google_review_url'),
  analyticsConfigJson: jsonb('analytics_config_json'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  currency: text('currency').notNull().default('INR'),
  isOpen: boolean('is_open').notNull().default(true),
  temporaryClosureMessage: text('temporary_closure_message'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  phone: text('phone'),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  module: text('module').notNull(),
  action: text('action').notNull(),
  description: text('description'),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: integer('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('role_permissions_role_perm_uq').on(t.roleId, t.permissionId)],
);

export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('user_roles_user_role_store_uq').on(t.userId, t.roleId, t.storeId)],
);

export const storeSettings = pgTable(
  'store_settings',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    valueJson: jsonb('value_json').notNull(),
    updatedBy: integer('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('store_settings_store_key_uq').on(t.storeId, t.key)],
);

export const serviceChannels = pgTable(
  'service_channels',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull(), // dine_in | takeaway | delivery
    displayName: text('display_name').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    isPaused: boolean('is_paused').notNull().default(false),
    closureMessage: text('closure_message'),
    minOrderPaise: bigint('min_order_paise', { mode: 'number' }).notNull().default(0),
    pickupEstimateMins: integer('pickup_estimate_mins'),
    deliveryEstimateMins: integer('delivery_estimate_mins'),
    allowScheduled: boolean('allow_scheduled').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('service_channels_store_channel_uq').on(t.storeId, t.channel)],
);

export const serviceSchedules = pgTable('service_schedules', {
  id: serial('id').primaryKey(),
  serviceChannelId: integer('service_channel_id')
    .notNull()
    .references(() => serviceChannels.id, { onDelete: 'cascade' }),
  dayOfWeek: integer('day_of_week').notNull(), // 0-6
  openTime: text('open_time').notNull(),
  closeTime: text('close_time').notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

export const taxConfigurations = pgTable('tax_configurations', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  rateBps: integer('rate_bps').notNull().default(0), // 0 = 0%, 500 = 5.00%
  cgstBps: integer('cgst_bps').notNull().default(0),
  sgstBps: integer('sgst_bps').notNull().default(0),
  isInclusive: boolean('is_inclusive').notNull().default(false),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  approvedByOwner: boolean('approved_by_owner').notNull().default(false),
  effectiveFrom: timestamp('effective_from').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentModes = pgTable(
  'payment_modes',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(), // cash | manual_upi
    name: text('name').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    displayOrder: integer('display_order').notNull().default(0),
  },
  (t) => [uniqueIndex('payment_modes_store_code_uq').on(t.storeId, t.code)],
);

// ============================================================================
// DOMAIN 2: CATALOG, PRICING, VARIANTS, ADD-ONS, OFFERS & COMBOS
// ============================================================================

export const menuSections = pgTable(
  'menu_sections',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('menu_sections_store_code_uq').on(t.storeId, t.code)],
);

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    sourceKey: text('source_key').unique(),
    code: text('code'),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    menuGroup: text('menu_group').notNull().default('cafe'), // cafe | breakfast | chinese | biryani | combos
    menuSectionId: integer('menu_section_id').references(() => menuSections.id),
    parentId: integer('parent_id'),
    kitchenStation: text('kitchen_station').notNull().default('main_kitchen'),
    description: text('description'),
    imageUrl: text('image_url'),
    bannerUrl: text('banner_url'),
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    availableDineIn: boolean('available_dine_in').notNull().default(true),
    availableTakeaway: boolean('available_takeaway').notNull().default(true),
    availableDelivery: boolean('available_delivery').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('categories_store_slug_uq').on(t.storeId, t.slug)],
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    sourceKey: text('source_key').unique(),
    productCode: text('product_code'),
    sku: text('sku').notNull().unique(),
    barcode: text('barcode'),
    name: text('name').notNull(),
    displayName: text('display_name'),
    slug: text('slug').notNull(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    subcategoryId: integer('subcategory_id').references(() => categories.id),
    description: text('description'),
    productType: text('product_type').notNull().default('standard'), // standard | variant_parent | combo | beverage | addon_only
    dietary: text('dietary').notNull().default('unknown'), // veg | non-veg | egg | unknown
    allergensJson: jsonb('allergens_json').default([]),
    spiceLevel: text('spice_level').default('none'), // none | mild | medium | spicy | extra_spicy
    kitchenStation: text('kitchen_station').default('main_kitchen'),
    tagsJson: jsonb('tags_json').default([]),
    primaryImageUrl: text('primary_image_url'),
    defaultUnit: text('default_unit').notNull().default('serving'),
    regularPricePaise: bigint('regular_price_paise', { mode: 'number' }).notNull().default(0),
    sellingPricePaise: bigint('selling_price_paise', { mode: 'number' }).notNull().default(0),
    packagingCostPaise: bigint('packaging_cost_paise', { mode: 'number' }).notNull().default(0),
    variableCostPaise: bigint('variable_cost_paise', { mode: 'number' }).notNull().default(0),
    targetMarginBps: integer('target_margin_bps').notNull().default(6000),
    taxInclusive: boolean('tax_inclusive').notNull().default(false),
    channelPricingEnabled: boolean('channel_pricing_enabled').notNull().default(false),
    dineInPricePaise: bigint('dine_in_price_paise', { mode: 'number' }),
    takeawayPricePaise: bigint('takeaway_price_paise', { mode: 'number' }),
    deliveryPricePaise: bigint('delivery_price_paise', { mode: 'number' }),
    prepTimeMins: integer('prep_time_mins'),
    taxConfigId: integer('tax_config_id').references(() => taxConfigurations.id),
    isComboProduct: boolean('is_combo_product').notNull().default(false),
    isFeatured: boolean('is_featured').notNull().default(false),
    isAvailable: boolean('is_available').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    isArchived: boolean('is_archived').notNull().default(false),
    availableDineIn: boolean('available_dine_in').notNull().default(true),
    availableTakeaway: boolean('available_takeaway').notNull().default(true),
    availableDelivery: boolean('available_delivery').notNull().default(true),
    availablePos: boolean('available_pos').notNull().default(true),
    availableKiosk: boolean('available_kiosk').notNull().default(true),
    availableOnline: boolean('available_online').notNull().default(true),
    availabilityScheduleJson: jsonb('availability_schedule_json'),
    displayOrder: integer('display_order').notNull().default(0),
    sourcePagesJson: jsonb('source_pages_json'),
    verificationStatus: text('verification_status').default('verified'),
    componentsJson: jsonb('components_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('products_store_slug_uq').on(t.storeId, t.slug),
    index('products_category_idx').on(t.categoryId),
  ],
);

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  imageUrl: text('image_url').notNull(),
  altText: text('alt_text'),
  sortOrder: integer('sort_order').notNull().default(0),
  isPrimary: boolean('is_primary').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    sourceKey: text('source_key'),
    label: text('label').notNull(),
    sku: text('sku'),
    portionQty: doublePrecision('portion_qty'),
    measurementUnit: text('measurement_unit'),
    prepTimeMins: integer('prep_time_mins'),
    pricePaise: bigint('price_paise', { mode: 'number' }).notNull(),
    dineInPricePaise: bigint('dine_in_price_paise', { mode: 'number' }),
    takeawayPricePaise: bigint('takeaway_price_paise', { mode: 'number' }),
    deliveryPricePaise: bigint('delivery_price_paise', { mode: 'number' }),
    isAvailable: boolean('is_available').notNull().default(true),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('product_variants_product_idx').on(t.productId)],
);

export const productPrices = pgTable('product_prices', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
  channel: text('channel').notNull().default('all'), // all | dine_in | takeaway | delivery
  regularPricePaise: bigint('regular_price_paise', { mode: 'number' }).notNull(),
  sellingPricePaise: bigint('selling_price_paise', { mode: 'number' }).notNull(),
  effectiveFrom: timestamp('effective_from').defaultNow().notNull(),
  effectiveTo: timestamp('effective_to'),
  isActive: boolean('is_active').notNull().default(true),
  changedBy: integer('changed_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const addonGroups = pgTable('addon_groups', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  minSelect: integer('min_select').notNull().default(0),
  maxSelect: integer('max_select').notNull().default(5),
  isRequired: boolean('is_required').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
});

export const addons = pgTable('addons', {
  id: serial('id').primaryKey(),
  addonGroupId: integer('addon_group_id')
    .notNull()
    .references(() => addonGroups.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  pricePaise: bigint('price_paise', { mode: 'number' }).notNull().default(0),
  dietary: text('dietary').notNull().default('unknown'),
  rawMaterialId: integer('raw_material_id'),
  consumptionQty: doublePrecision('consumption_qty'),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
});

export const productAddonGroups = pgTable(
  'product_addon_groups',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    addonGroupId: integer('addon_group_id')
      .notNull()
      .references(() => addonGroups.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('product_addon_groups_uq').on(t.productId, t.addonGroupId)],
);

export const offers = pgTable('offers', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  code: text('code'),
  offerType: text('offer_type').notNull(), // percentage | fixed | product | category | cart | scheduled | coupon | min_order
  discountBps: integer('discount_bps').notNull().default(0),
  discountPaise: bigint('discount_paise', { mode: 'number' }).notNull().default(0),
  maxDiscountPaise: bigint('max_discount_paise', { mode: 'number' }),
  minOrderPaise: bigint('min_order_paise', { mode: 'number' }).notNull().default(0),
  applicableChannelsJson: jsonb('applicable_channels_json').notNull().default(['dine_in', 'takeaway', 'delivery']),
  targetProductId: integer('target_product_id').references(() => products.id),
  targetCategoryId: integer('target_category_id').references(() => categories.id),
  usageLimit: integer('usage_limit'),
  usageCount: integer('usage_count').notNull().default(0),
  stackable: boolean('stackable').notNull().default(false),
  validFrom: timestamp('valid_from'),
  validTo: timestamp('valid_to'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const offerEligibilityRules = pgTable('offer_eligibility_rules', {
  id: serial('id').primaryKey(),
  offerId: integer('offer_id')
    .notNull()
    .references(() => offers.id, { onDelete: 'cascade' }),
  ruleType: text('rule_type').notNull(),
  ruleValueJson: jsonb('rule_value_json').notNull(),
});

export const combos = pgTable('combos', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  sourceKey: text('source_key').unique(),
  code: text('code'),
  productId: integer('product_id').references(() => products.id),
  categoryId: integer('category_id').references(() => categories.id),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  description: text('description'),
  comboType: text('combo_type').notNull().default('fixed'), // fixed | configurable
  imageUrl: text('image_url'),
  regularCombinedPaise: bigint('regular_combined_paise', { mode: 'number' }).notNull(),
  offerPricePaise: bigint('offer_price_paise', { mode: 'number' }).notNull(),
  packagingCostPaise: bigint('packaging_cost_paise', { mode: 'number' }).notNull().default(0),
  savingPaise: bigint('saving_paise', { mode: 'number' }).notNull(),
  advertisedDiscountPct: doublePrecision('advertised_discount_pct'),
  calculatedDiscountPct: doublePrecision('calculated_discount_pct'),
  discrepancyNote: text('discrepancy_note'),
  applicableChannelsJson: jsonb('applicable_channels_json').notNull().default(['dine_in', 'takeaway', 'delivery']),
  validFrom: timestamp('valid_from'),
  validTo: timestamp('valid_to'),
  isAvailable: boolean('is_available').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const comboComponents = pgTable('combo_components', {
  id: serial('id').primaryKey(),
  comboId: integer('combo_id')
    .notNull()
    .references(() => combos.id, { onDelete: 'cascade' }),
  productId: integer('product_id').references(() => products.id),
  variantId: integer('variant_id').references(() => productVariants.id),
  componentName: text('component_name').notNull(),
  quantity: integer('quantity').notNull().default(1),
  isRequired: boolean('is_required').notNull().default(true),
  substitutionGroup: text('substitution_group'),
  kitchenStation: text('kitchen_station'),
});

export const branchPrices = pgTable(
  'branch_prices',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull().default('all'), // all | dine_in | takeaway | delivery
    regularPricePaise: bigint('regular_price_paise', { mode: 'number' }).notNull(),
    sellingPricePaise: bigint('selling_price_paise', { mode: 'number' }).notNull(),
    effectiveFrom: timestamp('effective_from').defaultNow().notNull(),
    effectiveTo: timestamp('effective_to'),
    isActive: boolean('is_active').notNull().default(true),
    updatedBy: integer('updated_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('branch_prices_store_prod_idx').on(t.storeId, t.productId)],
);

export const branchProductAvailability = pgTable(
  'branch_product_availability',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
    isVisible: boolean('is_visible').notNull().default(true),
    isAvailable: boolean('is_available').notNull().default(true),
    isOutOfStock: boolean('is_out_of_stock').notNull().default(false),
    availableDineIn: boolean('available_dine_in').notNull().default(true),
    availableTakeaway: boolean('available_takeaway').notNull().default(true),
    availableDelivery: boolean('available_delivery').notNull().default(true),
    availablePos: boolean('available_pos').notNull().default(true),
    availableKiosk: boolean('available_kiosk').notNull().default(true),
    availableOnline: boolean('available_online').notNull().default(true),
    scheduleJson: jsonb('schedule_json'),
    updatedBy: integer('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('branch_prod_avail_store_prod_idx').on(t.storeId, t.productId)],
);

// ============================================================================
// DOMAIN 3: CUSTOMERS, DINING TABLES & DELIVERY ZONES
// ============================================================================

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const customerAddresses = pgTable('customer_addresses', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .notNull()
    .references(() => customers.id, { onDelete: 'cascade' }),
  customerAccountId: integer('customer_account_id'),
  label: text('label').default('Home'),
  recipientName: text('recipient_name'),
  mobileNumber: text('mobile_number'),
  flatHouseNo: text('flat_house_no'),
  building: text('building'),
  street: text('street'),
  addressLine: text('address_line').notNull(),
  landmark: text('landmark'),
  pinCode: text('pin_code').notNull(),
  areaName: text('area_name'),
  city: text('city').default('Pune'),
  state: text('state').default('Maharashtra'),
  deliveryInstructions: text('delivery_instructions'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const diningTables = pgTable(
  'dining_tables',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    capacity: integer('capacity').notNull().default(4),
    area: text('area').default('Main Dining'),
    qrToken: text('qr_token').notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('dining_tables_store_code_uq').on(t.storeId, t.code)],
);

export const tableSessions = pgTable('table_sessions', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  tableId: integer('table_id')
    .notNull()
    .references(() => diningTables.id),
  sessionToken: text('session_token').notNull().unique(),
  status: text('status').notNull().default('open'), // open | billed | closed
  openedAt: timestamp('opened_at').defaultNow().notNull(),
  closedAt: timestamp('closed_at'),
});

export const deliveryZones = pgTable('delivery_zones', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  zoneType: text('zone_type').notNull().default('pincode'), // radius | pincode | area | blocked
  radiusKm: doublePrecision('radius_km'),
  pinCodesJson: jsonb('pin_codes_json').notNull().default([]),
  areasJson: jsonb('areas_json').notNull().default([]),
  isBlocked: boolean('is_blocked').notNull().default(false),
  baseChargePaise: bigint('base_charge_paise', { mode: 'number' }).notNull().default(0),
  minOrderPaise: bigint('min_order_paise', { mode: 'number' }).notNull().default(0),
  freeDeliveryThresholdPaise: bigint('free_delivery_threshold_paise', { mode: 'number' }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const deliveryRateSlabs = pgTable('delivery_rate_slabs', {
  id: serial('id').primaryKey(),
  deliveryZoneId: integer('delivery_zone_id')
    .notNull()
    .references(() => deliveryZones.id, { onDelete: 'cascade' }),
  minKm: doublePrecision('min_km').notNull().default(0),
  maxKm: doublePrecision('max_km').notNull(),
  chargePaise: bigint('charge_paise', { mode: 'number' }).notNull().default(0),
  minOrderPaise: bigint('min_order_paise', { mode: 'number' }).notNull().default(0),
  freeThresholdPaise: bigint('free_threshold_paise', { mode: 'number' }),
});

// ============================================================================
// DOMAIN 4: ORDERS, BILLS, MANUAL PAYMENTS & REFUNDS
// ============================================================================

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    orderNumber: text('order_number').notNull().unique(),
    trackingToken: text('tracking_token').notNull().unique(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    channel: text('channel').notNull(), // dine_in | takeaway | delivery
    orderSource: text('order_source').notNull().default('website'), // website | qr_menu | pwa | pos | mobile_app | kiosk
    status: text('status').notNull().default('new'),
    paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | partially_paid | paid | refunded | partially_refunded
    paymentMethodLabel: text('payment_method_label').notNull(),
    customerId: integer('customer_id').references(() => customers.id),
    customerAccountId: integer('customer_account_id'),
    customerName: text('customer_name'),
    customerPhone: text('customer_phone'),
    tableId: integer('table_id').references(() => diningTables.id),
    tableSessionId: integer('table_session_id').references(() => tableSessions.id),
    pickupToken: text('pickup_token'),
    scheduledPickupAt: timestamp('scheduled_pickup_at'),
    deliveryAddressJson: jsonb('delivery_address_json'),
    deliveryZoneId: integer('delivery_zone_id').references(() => deliveryZones.id),
    deliveryDistanceKm: doublePrecision('delivery_distance_km'),
    deliveryDistanceType: text('delivery_distance_type'), // straight_line | road | zone_match
    specialInstructions: text('special_instructions'),
    grossPaise: bigint('gross_paise', { mode: 'number' }).notNull().default(0),
    addonsPaise: bigint('addons_paise', { mode: 'number' }).notNull().default(0),
    discountPaise: bigint('discount_paise', { mode: 'number' }).notNull().default(0),
    deliveryChargePaise: bigint('delivery_charge_paise', { mode: 'number' }).notNull().default(0),
    taxPaise: bigint('tax_paise', { mode: 'number' }).notNull().default(0),
    netPayablePaise: bigint('net_payable_paise', { mode: 'number' }).notNull().default(0),
    paidPaise: bigint('paid_paise', { mode: 'number' }).notNull().default(0),
    refundPaise: bigint('refund_paise', { mode: 'number' }).notNull().default(0),
    inventoryConsumed: boolean('inventory_consumed').notNull().default(false),
    placedAt: timestamp('placed_at').defaultNow().notNull(),
    acceptedAt: timestamp('accepted_at'),
    preparingAt: timestamp('preparing_at'),
    readyAt: timestamp('ready_at'),
    completedAt: timestamp('completed_at'),
    cancelledAt: timestamp('cancelled_at'),
    cancelReason: text('cancel_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('orders_status_idx').on(t.status),
    index('orders_channel_idx').on(t.channel),
    index('orders_placed_at_idx').on(t.placedAt),
  ],
);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  productId: integer('product_id').references(() => products.id),
  variantId: integer('variant_id').references(() => productVariants.id),
  comboId: integer('combo_id').references(() => combos.id),
  productNameSnapshot: text('product_name_snapshot').notNull(),
  variantLabelSnapshot: text('variant_label_snapshot'),
  unitPricePaise: bigint('unit_price_paise', { mode: 'number' }).notNull(),
  quantity: integer('quantity').notNull(),
  lineSubtotalPaise: bigint('line_subtotal_paise', { mode: 'number' }).notNull(),
  specialInstructions: text('special_instructions'),
});

export const orderItemAddons = pgTable('order_item_addons', {
  id: serial('id').primaryKey(),
  orderItemId: integer('order_item_id')
    .notNull()
    .references(() => orderItems.id, { onDelete: 'cascade' }),
  addonId: integer('addon_id').references(() => addons.id),
  addonNameSnapshot: text('addon_name_snapshot').notNull(),
  unitPricePaise: bigint('unit_price_paise', { mode: 'number' }).notNull(),
  quantity: integer('quantity').notNull().default(1),
  lineTotalPaise: bigint('line_total_paise', { mode: 'number' }).notNull(),
});

export const orderDiscounts = pgTable('order_discounts', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  offerId: integer('offer_id').references(() => offers.id),
  offerNameSnapshot: text('offer_name_snapshot').notNull(),
  couponCode: text('coupon_code'),
  discountPaise: bigint('discount_paise', { mode: 'number' }).notNull(),
});

export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  changedBy: integer('changed_by').references(() => users.id),
  note: text('note'),
  changedAt: timestamp('changed_at').defaultNow().notNull(),
});

export const bills = pgTable('bills', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  billNumber: text('bill_number').notNull().unique(),
  tableSessionId: integer('table_session_id').references(() => tableSessions.id),
  billType: text('bill_type').notNull().default('single_order'), // single_order | consolidated_table
  grossPaise: bigint('gross_paise', { mode: 'number' }).notNull().default(0),
  addonsPaise: bigint('addons_paise', { mode: 'number' }).notNull().default(0),
  discountPaise: bigint('discount_paise', { mode: 'number' }).notNull().default(0),
  deliveryChargePaise: bigint('delivery_charge_paise', { mode: 'number' }).notNull().default(0),
  taxPaise: bigint('tax_paise', { mode: 'number' }).notNull().default(0),
  netBillPaise: bigint('net_bill_paise', { mode: 'number' }).notNull().default(0),
  paidPaise: bigint('paid_paise', { mode: 'number' }).notNull().default(0),
  refundPaise: bigint('refund_paise', { mode: 'number' }).notNull().default(0),
  outstandingPaise: bigint('outstanding_paise', { mode: 'number' }).notNull().default(0),
  paymentStatus: text('payment_status').notNull().default('unpaid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const billOrderReferences = pgTable(
  'bill_order_references',
  {
    id: serial('id').primaryKey(),
    billId: integer('bill_id')
      .notNull()
      .references(() => bills.id, { onDelete: 'cascade' }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('bill_order_references_order_uq').on(t.orderId)],
);

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  billId: integer('bill_id').references(() => bills.id),
  orderId: integer('order_id').references(() => orders.id),
  paymentModeId: integer('payment_mode_id').references(() => paymentModes.id),
  modeCode: text('mode_code').notNull(), // cash | manual_upi
  amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
  referenceNumber: text('reference_number'),
  notes: text('notes'),
  recordedBy: integer('recorded_by').references(() => users.id),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

export const refunds = pgTable('refunds', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  paymentId: integer('payment_id').references(() => payments.id),
  billId: integer('bill_id').references(() => bills.id),
  orderId: integer('order_id').references(() => orders.id),
  amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
  reason: text('reason').notNull(),
  approvedBy: integer('approved_by').references(() => users.id),
  refundedAt: timestamp('refunded_at').defaultNow().notNull(),
});

// ============================================================================
// DOMAIN 5: SUPPLIERS, RAW MATERIALS, PURCHASES & INVENTORY LEDGER
// ============================================================================

export const suppliers = pgTable(
  'suppliers',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    contactPerson: text('contact_person'),
    phone: text('phone'),
    address: text('address'),
    taxNumber: text('tax_number'),
    openingBalancePaise: bigint('opening_balance_paise', { mode: 'number' }).notNull().default(0),
    paymentTerms: text('payment_terms'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('suppliers_store_code_uq').on(t.storeId, t.code)],
);

export const units = pgTable('units', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // kg, g, l, ml, pcs, pkt
  name: text('name').notNull(),
  unitType: text('unit_type').notNull(), // weight | volume | count
});

export const unitConversions = pgTable(
  'unit_conversions',
  {
    id: serial('id').primaryKey(),
    fromUnitId: integer('from_unit_id')
      .notNull()
      .references(() => units.id),
    toUnitId: integer('to_unit_id')
      .notNull()
      .references(() => units.id),
    multiplier: doublePrecision('multiplier').notNull(),
  },
  (t) => [uniqueIndex('unit_conversions_pair_uq').on(t.fromUnitId, t.toUnitId)],
);

export const inventoryLocations = pgTable(
  'inventory_locations',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
  },
  (t) => [uniqueIndex('inventory_locations_store_code_uq').on(t.storeId, t.code)],
);

export const rawMaterials = pgTable(
  'raw_materials',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(), // vegetables | dairy | bakery | sauces | spices | noodles | rice | chicken | beverages | oil | packaging
    purchaseUnitId: integer('purchase_unit_id')
      .notNull()
      .references(() => units.id),
    baseUnitId: integer('base_unit_id').references(() => units.id),
    consumptionUnitId: integer('consumption_unit_id')
      .notNull()
      .references(() => units.id),
    conversionFactor: doublePrecision('conversion_factor').notNull().default(1),
    purchaseRatePaise: bigint('purchase_rate_paise', { mode: 'number' }).notNull().default(0),
    costPerConsumptionUnitPaise: bigint('cost_per_consumption_unit_paise', { mode: 'number' })
      .notNull()
      .default(0),
    wastageAllowanceBps: integer('wastage_allowance_bps').notNull().default(0),
    currentStockQty: doublePrecision('current_stock_qty').notNull().default(0),
    reservedStockQty: doublePrecision('reserved_stock_qty').notNull().default(0),
    minStockQty: doublePrecision('min_stock_qty').notNull().default(0),
    reorderLevelQty: doublePrecision('reorder_level_qty').notNull().default(0),
    storageLocation: text('storage_location'),
    storageInstructions: text('storage_instructions'),
    shelfLifeDays: integer('shelf_life_days'),
    defaultSupplierId: integer('default_supplier_id').references(() => suppliers.id),
    trackBatch: boolean('track_batch').notNull().default(false),
    trackExpiry: boolean('track_expiry').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('raw_materials_store_code_uq').on(t.storeId, t.code)],
);

export const inventoryBatches = pgTable('inventory_batches', {
  id: serial('id').primaryKey(),
  rawMaterialId: integer('raw_material_id')
    .notNull()
    .references(() => rawMaterials.id, { onDelete: 'cascade' }),
  locationId: integer('location_id').references(() => inventoryLocations.id),
  batchNumber: text('batch_number').notNull(),
  quantity: doublePrecision('quantity').notNull(),
  remainingQty: doublePrecision('remaining_qty').notNull(),
  unitCostPaise: bigint('unit_cost_paise', { mode: 'number' }).notNull().default(0),
  expiryDate: timestamp('expiry_date'),
  receivedAt: timestamp('received_at').defaultNow().notNull(),
});

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    rawMaterialId: integer('raw_material_id')
      .notNull()
      .references(() => rawMaterials.id),
    locationId: integer('location_id').references(() => inventoryLocations.id),
    batchId: integer('batch_id').references(() => inventoryBatches.id),
    movementType: text('movement_type').notNull(), // opening | purchase_receipt | purchase_return | recipe_consumption | manual_consumption | wastage | adjustment | transfer | reversal
    quantityDelta: doublePrecision('quantity_delta').notNull(),
    unitCostPaise: bigint('unit_cost_paise', { mode: 'number' }).notNull().default(0),
    referenceType: text('reference_type'),
    referenceId: integer('reference_id'),
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('stock_movements_mat_idx').on(t.rawMaterialId, t.createdAt)],
);

export const stockReservations = pgTable('stock_reservations', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  rawMaterialId: integer('raw_material_id')
    .notNull()
    .references(() => rawMaterials.id),
  quantity: doublePrecision('quantity').notNull(),
  status: text('status').notNull().default('reserved'), // reserved | consumed | released
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stockCounts = pgTable('stock_counts', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  rawMaterialId: integer('raw_material_id')
    .notNull()
    .references(() => rawMaterials.id),
  locationId: integer('location_id').references(() => inventoryLocations.id),
  systemQty: doublePrecision('system_qty').notNull(),
  countedQty: doublePrecision('counted_qty').notNull(),
  varianceQty: doublePrecision('variance_qty').notNull(),
  status: text('status').notNull().default('draft'), // draft | approved
  approvedBy: integer('approved_by').references(() => users.id),
  notes: text('notes'),
  countedAt: timestamp('counted_at').defaultNow().notNull(),
});

export const purchaseOrders = pgTable('purchase_orders', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  poNumber: text('po_number').notNull().unique(),
  supplierId: integer('supplier_id')
    .notNull()
    .references(() => suppliers.id),
  orderType: text('order_type').notNull().default('po'), // request | po | direct
  status: text('status').notNull().default('draft'), // draft | approved | partially_received | received | cancelled
  subtotalPaise: bigint('subtotal_paise', { mode: 'number' }).notNull().default(0),
  discountPaise: bigint('discount_paise', { mode: 'number' }).notNull().default(0),
  taxPaise: bigint('tax_paise', { mode: 'number' }).notNull().default(0),
  totalPaise: bigint('total_paise', { mode: 'number' }).notNull().default(0),
  notes: text('notes'),
  createdBy: integer('created_by').references(() => users.id),
  approvedBy: integer('approved_by').references(() => users.id),
  orderedAt: timestamp('ordered_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const purchaseOrderItems = pgTable('purchase_order_items', {
  id: serial('id').primaryKey(),
  purchaseOrderId: integer('purchase_order_id')
    .notNull()
    .references(() => purchaseOrders.id, { onDelete: 'cascade' }),
  rawMaterialId: integer('raw_material_id')
    .notNull()
    .references(() => rawMaterials.id),
  quantity: doublePrecision('quantity').notNull(),
  receivedQty: doublePrecision('received_qty').notNull().default(0),
  unitRatePaise: bigint('unit_rate_paise', { mode: 'number' }).notNull(),
  discountPaise: bigint('discount_paise', { mode: 'number' }).notNull().default(0),
  taxPaise: bigint('tax_paise', { mode: 'number' }).notNull().default(0),
  lineTotalPaise: bigint('line_total_paise', { mode: 'number' }).notNull(),
});

export const goodsReceipts = pgTable('goods_receipts', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  grnNumber: text('grn_number').notNull().unique(),
  purchaseOrderId: integer('purchase_order_id').references(() => purchaseOrders.id),
  supplierId: integer('supplier_id')
    .notNull()
    .references(() => suppliers.id),
  status: text('status').notNull().default('draft'), // draft | posted | reversed
  totalPaise: bigint('total_paise', { mode: 'number' }).notNull().default(0),
  notes: text('notes'),
  receivedBy: integer('received_by').references(() => users.id),
  postedAt: timestamp('posted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const goodsReceiptItems = pgTable('goods_receipt_items', {
  id: serial('id').primaryKey(),
  goodsReceiptId: integer('goods_receipt_id')
    .notNull()
    .references(() => goodsReceipts.id, { onDelete: 'cascade' }),
  purchaseOrderItemId: integer('purchase_order_item_id').references(() => purchaseOrderItems.id),
  rawMaterialId: integer('raw_material_id')
    .notNull()
    .references(() => rawMaterials.id),
  quantityReceived: doublePrecision('quantity_received').notNull(),
  unitRatePaise: bigint('unit_rate_paise', { mode: 'number' }).notNull(),
  batchNumber: text('batch_number'),
  expiryDate: timestamp('expiry_date'),
  lineTotalPaise: bigint('line_total_paise', { mode: 'number' }).notNull(),
});

export const purchaseInvoices = pgTable('purchase_invoices', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  invoiceNumber: text('invoice_number').notNull(),
  supplierId: integer('supplier_id')
    .notNull()
    .references(() => suppliers.id),
  goodsReceiptId: integer('goods_receipt_id').references(() => goodsReceipts.id),
  purchaseOrderId: integer('purchase_order_id').references(() => purchaseOrders.id),
  invoiceDate: timestamp('invoice_date').defaultNow().notNull(),
  totalPaise: bigint('total_paise', { mode: 'number' }).notNull(),
  paidPaise: bigint('paid_paise', { mode: 'number' }).notNull().default(0),
  status: text('status').notNull().default('unpaid'), // unpaid | partially_paid | paid | cancelled
  attachmentUrl: text('attachment_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supplierPayments = pgTable('supplier_payments', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  supplierId: integer('supplier_id')
    .notNull()
    .references(() => suppliers.id),
  purchaseInvoiceId: integer('purchase_invoice_id').references(() => purchaseInvoices.id),
  amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
  paymentMode: text('payment_mode').notNull().default('cash'),
  referenceNumber: text('reference_number'),
  notes: text('notes'),
  paidBy: integer('paid_by').references(() => users.id),
  paidAt: timestamp('paid_at').defaultNow().notNull(),
});

export const purchaseReturns = pgTable('purchase_returns', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  returnNumber: text('return_number').notNull().unique(),
  supplierId: integer('supplier_id')
    .notNull()
    .references(() => suppliers.id),
  goodsReceiptId: integer('goods_receipt_id').references(() => goodsReceipts.id),
  rawMaterialId: integer('raw_material_id')
    .notNull()
    .references(() => rawMaterials.id),
  quantity: doublePrecision('quantity').notNull(),
  amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('posted'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// DOMAIN 6: RECIPES, BOM, WASTAGE & EXPENSES
// ============================================================================

export const ingredients = pgTable(
  'ingredients',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull().default('general'),
    rawMaterialId: integer('raw_material_id').references(() => rawMaterials.id),
    defaultUnitId: integer('default_unit_id').references(() => units.id),
    customerFacingName: text('customer_facing_name'),
    allergensJson: jsonb('allergens_json').default([]),
    dietary: text('dietary').notNull().default('unknown'),
    substitutionNotes: text('substitution_notes'),
    approvalStatus: text('approval_status').notNull().default('draft'), // draft | approved
    approvedBy: integer('approved_by').references(() => users.id),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('ingredients_store_code_uq').on(t.storeId, t.code)],
);

export const productIngredients = pgTable(
  'product_ingredients',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
    ingredientId: integer('ingredient_id')
      .notNull()
      .references(() => ingredients.id, { onDelete: 'cascade' }),
    quantity: doublePrecision('quantity').notNull().default(0),
    unitId: integer('unit_id').references(() => units.id),
    isOptional: boolean('is_optional').notNull().default(false),
    substitutionRule: text('substitution_rule'),
    customerVisible: boolean('customer_visible').notNull().default(false),
    approvalStatus: text('approval_status').notNull().default('draft'), // draft | approved
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('product_ingredients_prod_idx').on(t.productId)],
);

export const recipes = pgTable('recipes', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  code: text('code'),
  productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
  variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  recipeType: text('recipe_type').notNull().default('single_serving'), // single_serving | batch | sub_recipe
  isSubRecipe: boolean('is_sub_recipe').notNull().default(false),
  yieldQty: doublePrecision('yield_qty').notNull().default(1),
  yieldUnitId: integer('yield_unit_id').references(() => units.id),
  standardPrepQty: doublePrecision('standard_prep_qty').notNull().default(1),
  prepTimeMins: integer('prep_time_mins'),
  cookTimeMins: integer('cook_time_mins'),
  kitchenStation: text('kitchen_station').default('main_kitchen'),
  wastagePctBps: integer('wastage_pct_bps').notNull().default(0),
  status: text('status').notNull().default('draft'), // draft | under_review | approved | active | archived
  activeVersionId: integer('active_version_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const recipeVersions = pgTable('recipe_versions', {
  id: serial('id').primaryKey(),
  recipeId: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  versionNumber: integer('version_number').notNull().default(1),
  status: text('status').notNull().default('draft'), // draft | under_review | approved | active | archived
  effectiveFrom: timestamp('effective_from').defaultNow().notNull(),
  effectiveTo: timestamp('effective_to'),
  yieldQty: doublePrecision('yield_qty').notNull().default(1),
  estimatedCostPaise: bigint('estimated_cost_paise', { mode: 'number' }).notNull().default(0),
  costStatus: text('cost_status').notNull().default('incomplete'), // verified | incomplete
  approvedBy: integer('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const recipeIngredients = pgTable('recipe_ingredients', {
  id: serial('id').primaryKey(),
  recipeVersionId: integer('recipe_version_id')
    .notNull()
    .references(() => recipeVersions.id, { onDelete: 'cascade' }),
  rawMaterialId: integer('raw_material_id').references(() => rawMaterials.id),
  subRecipeId: integer('sub_recipe_id').references(() => recipes.id),
  ingredientId: integer('ingredient_id').references(() => ingredients.id),
  quantity: doublePrecision('quantity').notNull(),
  unitId: integer('unit_id')
    .notNull()
    .references(() => units.id),
  wastageAllowanceBps: integer('wastage_allowance_bps').notNull().default(0),
  isOptional: boolean('is_optional').notNull().default(false),
  prepStage: text('prep_stage'),
});

export const preparationSops = pgTable('preparation_sops', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  title: text('title').notNull(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
  variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
  recipeVersionId: integer('recipe_version_id').references(() => recipeVersions.id),
  kitchenStation: text('kitchen_station').notNull().default('main_kitchen'),
  currentVersionId: integer('current_version_id'),
  status: text('status').notNull().default('draft'), // draft | under_review | approved | active | archived
  isAiDraft: boolean('is_ai_draft').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sopVersions = pgTable('sop_versions', {
  id: serial('id').primaryKey(),
  sopId: integer('sop_id')
    .notNull()
    .references(() => preparationSops.id, { onDelete: 'cascade' }),
  versionNumber: integer('version_number').notNull().default(1),
  status: text('status').notNull().default('draft'), // draft | under_review | approved | active | archived
  isAiDraft: boolean('is_ai_draft').notNull().default(false),
  requiredEquipmentJson: jsonb('required_equipment_json').default([]),
  prepChecklistJson: jsonb('prep_checklist_json').default([]),
  ingredientPrepNotes: text('ingredient_prep_notes'),
  cookingInstructions: text('cooking_instructions'),
  presentationInstructions: text('presentation_instructions'),
  packagingInstructions: text('packaging_instructions'),
  qualityCheckpointsJson: jsonb('quality_checkpoints_json').default([]),
  cleaningRequirements: text('cleaning_requirements'),
  foodSafetyChecks: text('food_safety_checks'),
  allergenHandlingNotes: text('allergen_handling_notes'),
  photoUrlsJson: jsonb('photo_urls_json').default([]),
  videoUrl: text('video_url'),
  effectiveDate: timestamp('effective_date').defaultNow().notNull(),
  approvedBy: integer('approved_by').references(() => users.id),
  approvedAt: timestamp('approved_at'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sopSteps = pgTable(
  'sop_steps',
  {
    id: serial('id').primaryKey(),
    sopVersionId: integer('sop_version_id')
      .notNull()
      .references(() => sopVersions.id, { onDelete: 'cascade' }),
    stepNumber: integer('step_number').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    durationSecs: integer('duration_secs'),
    equipment: text('equipment'),
    imageUrl: text('image_url'),
    qualityCheckpoint: text('quality_checkpoint'),
  },
  (t) => [index('sop_steps_version_idx').on(t.sopVersionId, t.stepNumber)],
);

export const importBatches = pgTable(
  'import_batches',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    batchCode: text('batch_code').notNull().unique(),
    fileName: text('file_name').notNull(),
    templateType: text('template_type').notNull().default('simplified'), // full_16_sheet | simplified
    status: text('status').notNull().default('previewed'), // previewed | committed | failed | reverted
    totalRows: integer('total_rows').notNull().default(0),
    validRows: integer('valid_rows').notNull().default(0),
    createdCount: integer('created_count').notNull().default(0),
    updatedCount: integer('updated_count').notNull().default(0),
    skippedCount: integer('skipped_count').notNull().default(0),
    errorCount: integer('error_count').notNull().default(0),
    duplicateCount: integer('duplicate_count').notNull().default(0),
    previewPayloadJson: jsonb('preview_payload_json'),
    diffSummaryJson: jsonb('diff_summary_json'),
    createdBy: integer('created_by').references(() => users.id),
    committedBy: integer('committed_by').references(() => users.id),
    committedAt: timestamp('committed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('import_batches_store_idx').on(t.storeId, t.createdAt)],
);

export const importValidationErrors = pgTable(
  'import_validation_errors',
  {
    id: serial('id').primaryKey(),
    batchId: integer('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    sheetName: text('sheet_name').notNull(),
    rowNumber: integer('row_number').notNull(),
    fieldName: text('field_name'),
    severity: text('severity').notNull().default('error'), // error | warning | conflict
    message: text('message').notNull(),
    rawValue: text('raw_value'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('import_val_errors_batch_idx').on(t.batchId)],
);

export const wastageRecords = pgTable('wastage_records', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  rawMaterialId: integer('raw_material_id').references(() => rawMaterials.id),
  productId: integer('product_id').references(() => products.id),
  orderId: integer('order_id').references(() => orders.id),
  quantity: doublePrecision('quantity').notNull(),
  costPaise: bigint('cost_paise', { mode: 'number' }).notNull().default(0),
  reason: text('reason').notNull(),
  recordedBy: integer('recorded_by').references(() => users.id),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

export const expenseCategories = pgTable(
  'expense_categories',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [uniqueIndex('expense_categories_store_name_uq').on(t.storeId, t.name)],
);

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  expenseCategoryId: integer('expense_category_id')
    .notNull()
    .references(() => expenseCategories.id),
  title: text('title').notNull(),
  amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
  paymentMode: text('payment_mode').notNull().default('cash'),
  referenceNumber: text('reference_number'),
  attachmentUrl: text('attachment_url'),
  status: text('status').notNull().default('draft'), // draft | approved
  approvedBy: integer('approved_by').references(() => users.id),
  incurredAt: timestamp('incurred_at').defaultNow().notNull(),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// DOMAIN 7: WEBSITE CMS, HERO, MEDIA, SEO, NOTIFICATIONS & AUDIT LOGS
// ============================================================================

export const mediaAssets = pgTable('media_assets', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  assetCategory: text('asset_category').notNull().default('general'),
  uploadedBy: integer('uploaded_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const heroSlides = pgTable('hero_slides', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  mediaType: text('media_type').notNull().default('image'), // image | video
  desktopImageUrl: text('desktop_image_url'),
  mobileImageUrl: text('mobile_image_url'),
  videoUrl: text('video_url'),
  posterImageUrl: text('poster_image_url'),
  eyebrow: text('eyebrow'),
  heading: text('heading'),
  subheading: text('subheading'),
  ctaText: text('cta_text'),
  ctaDestination: text('cta_destination'),
  overlayOpacityBps: integer('overlay_opacity_bps').notNull().default(6500),
  slideDurationMs: integer('slide_duration_ms').notNull().default(3000),
  autoplay: boolean('autoplay').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  status: text('status').notNull().default('published'), // draft | published
  validFrom: timestamp('valid_from'),
  validTo: timestamp('valid_to'),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cmsPages = pgTable(
  'cms_pages',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    contentJson: jsonb('content_json').notNull(),
    status: text('status').notNull().default('published'), // draft | published
    updatedBy: integer('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('cms_pages_store_slug_uq').on(t.storeId, t.slug)],
);

export const seoMetadata = pgTable(
  'seo_metadata',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    routePath: text('route_path').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    ogImageUrl: text('og_image_url'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('seo_metadata_store_route_uq').on(t.storeId, t.routePath)],
);

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .notNull()
    .references(() => stores.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id),
  roleCode: text('role_code'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  entityType: text('entity_type'),
  entityId: integer('entity_id'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id').references(() => stores.id),
    actorUserId: integer('actor_user_id').references(() => users.id),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    beforeJson: jsonb('before_json'),
    afterJson: jsonb('after_json'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('audit_logs_created_idx').on(t.createdAt)],
);

// ============================================================================
// DOMAIN 8: CUSTOMER COMMERCE, ACCOUNTS, PAYMENT ATTEMPTS, QR REDIRECTS & CMS
// ============================================================================

export const customerAccounts = pgTable(
  'customer_accounts',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id').references(() => customers.id),
    email: text('email').notNull().unique(),
    phone: text('phone'),
    fullName: text('full_name').notNull(),
    passwordHash: text('password_hash'),
    firebaseUid: text('firebase_uid').unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
    preferredBranchId: integer('preferred_branch_id').references(() => stores.id),
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('customer_accounts_phone_idx').on(t.phone)],
);

export const customerSessions = pgTable(
  'customer_sessions',
  {
    id: serial('id').primaryKey(),
    customerAccountId: integer('customer_account_id')
      .notNull()
      .references(() => customerAccounts.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('customer_sessions_account_idx').on(t.customerAccountId)],
);

export const customerFavorites = pgTable(
  'customer_favorites',
  {
    id: serial('id').primaryKey(),
    customerAccountId: integer('customer_account_id')
      .notNull()
      .references(() => customerAccounts.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('customer_favorites_acc_prod_uq').on(t.customerAccountId, t.productId)],
);

export const paymentAttempts = pgTable(
  'payment_attempts',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('offline'), // offline | razorpay | cashfree | payu
    method: text('method').notNull(), // pay_at_restaurant | cash_counter | cod | upi_gateway | card_gateway
    amountPaise: bigint('amount_paise', { mode: 'number' }).notNull(),
    status: text('status').notNull().default('pending'), // pending | authorized | paid | failed | refunded | not_configured
    providerOrderId: text('provider_order_id'),
    providerPaymentId: text('provider_payment_id'),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    webhookVerified: boolean('webhook_verified').notNull().default(false),
    failureReason: text('failure_reason'),
    metadataJson: jsonb('metadata_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('payment_attempts_order_idx').on(t.orderId)],
);

export const qrRedirects = pgTable(
  'qr_redirects',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull().unique(),
    qrType: text('qr_type').notNull().default('general_menu'), // general_menu | branch | table | review
    title: text('title').notNull(),
    targetType: text('target_type').notNull().default('internal_path'), // internal_path | google_business | google_maps | google_review
    targetUrl: text('target_url').notNull(),
    tableId: integer('table_id').references(() => diningTables.id),
    isActive: boolean('is_active').notNull().default(true),
    scanCount: integer('scan_count').notNull().default(0),
    lastScannedAt: timestamp('last_scanned_at'),
    updatedBy: integer('updated_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('qr_redirects_store_type_idx').on(t.storeId, t.qrType)],
);

export const websiteSections = pgTable(
  'website_sections',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    sectionKey: text('section_key').notNull(),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    displayOrder: integer('display_order').notNull().default(0),
    isVisible: boolean('is_visible').notNull().default(true),
    status: text('status').notNull().default('published'), // draft | published
    configJson: jsonb('config_json').default({}),
    updatedBy: integer('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('website_sections_store_key_uq').on(t.storeId, t.sectionKey)],
);

