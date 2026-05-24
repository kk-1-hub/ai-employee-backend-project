import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';

const id = (name = 'id') =>
  text(name)
    .primaryKey()
    .$defaultFn(() => nanoid(21));

const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

export const accountStatusEnum = pgEnum('account_status', ['active', 'banned']);
export const developerLevelEnum = pgEnum('developer_level', ['gold', 'silver', 'bronze', 'pending']);
export const developerStatusEnum = pgEnum('developer_status', ['pending', 'approved', 'rejected', 'frozen']);
export const agentLevelEnum = pgEnum('agent_level', ['junior', 'senior', 'expert']);
export const agentStatusEnum = pgEnum('agent_status', ['draft', 'pending_review', 'online', 'offline']);
export const pricingModeEnum = pgEnum('pricing_mode', [
  'monthly',
  'daily',
  'per_task',
  'base_plus',
  'commission_only',
]);
export const providerEnum = pgEnum('provider_type', ['coze', 'dify', 'openai', 'webhook']);
export const providerHealthEnum = pgEnum('provider_health_status', [
  'healthy',
  'degraded',
  'down',
  'unknown',
]);
export const orderStatusEnum = pgEnum('order_status', [
  'pending_payment',
  'paid',
  'cancelled',
  'refunded',
]);
export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'active',
  'expiring',
  'expired',
  'cancelled',
  'refunded',
]);
export const interviewStatusEnum = pgEnum('interview_status', ['active', 'closed', 'timeout']);
export const messageRoleEnum = pgEnum('message_role', ['user', 'ai', 'system']);
export const revenueSourceEnum = pgEnum('revenue_source', [
  'subscription',
  'commission',
  'refund_deduction',
]);
export const revenueStatusEnum = pgEnum('revenue_status', ['pending', 'settled', 'withdrawn']);
export const withdrawalStatusEnum = pgEnum('withdrawal_status', [
  'pending',
  'approved',
  'rejected',
  'paid',
]);

export const accounts = pgTable('accounts', {
  id: id(),
  openId: text('open_id').notNull().unique(),
  unionId: text('union_id').unique(),
  phone: text('phone'),
  nickname: text('nickname'),
  avatarUrl: text('avatar_url'),
  status: accountStatusEnum('status').notNull().default('active'),
  createdAt,
  updatedAt,
});

export const userProfiles = pgTable('user_profiles', {
  accountId: text('account_id')
    .primaryKey()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  companyName: text('company_name'),
  badge: text('badge'),
  certified: boolean('certified').notNull().default(false),
  createdAt,
  updatedAt,
});

export const developerProfiles = pgTable('developer_profiles', {
  accountId: text('account_id')
    .primaryKey()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  studioName: text('studio_name'),
  level: developerLevelEnum('level').notNull().default('pending'),
  revShare: numeric('rev_share', { precision: 5, scale: 2 }).notNull().default('0.15'),
  totalRevenue: numeric('total_revenue', { precision: 12, scale: 2 }).notNull().default('0'),
  status: developerStatusEnum('status').notNull().default('pending'),
  auditNote: text('audit_note'),
  appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
});

export const agents = pgTable(
  'agents',
  {
    id: id(),
    developerId: text('developer_id')
      .notNull()
      .references(() => accounts.id),
    name: text('name').notNull(),
    shortName: text('short_name'),
    category: text('category'),
    level: agentLevelEnum('level').notNull().default('junior'),
    description: text('description'),
    certBadge: boolean('cert_badge').notNull().default(false),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    capabilities: jsonb('capabilities').$type<Array<{ label: string; value: string }>>().notNull().default([]),
    canDo: jsonb('can_do').$type<string[]>().notNull().default([]),
    cannotDo: jsonb('cannot_do').$type<string[]>().notNull().default([]),
    platforms: jsonb('platforms').$type<string[]>().notNull().default([]),
    status: agentStatusEnum('status').notNull().default('draft'),
    rating: numeric('rating', { precision: 3, scale: 2 }).notNull().default('0'),
    ratingCount: integer('rating_count').notNull().default(0),
    hireCount: integer('hire_count').notNull().default(0),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (table) => [
    index('agents_status_category_level_idx').on(table.status, table.category, table.level),
    index('agents_rating_idx').on(table.rating),
    index('agents_hire_count_idx').on(table.hireCount),
  ],
);

export const agentPricing = pgTable('agent_pricing', {
  id: id(),
  agentId: text('agent_id')
    .notNull()
    .references(() => agents.id, { onDelete: 'cascade' }),
  mode: pricingModeEnum('mode').notNull(),
  basePrice: numeric('base_price', { precision: 12, scale: 2 }).notNull().default('0'),
  commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }),
  description: text('description'),
  isDefault: boolean('is_default').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const agentProviderBindings = pgTable(
  'agent_provider_bindings',
  {
    agentId: text('agent_id')
      .primaryKey()
      .references(() => agents.id, { onDelete: 'cascade' }),
    provider: providerEnum('provider').notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    enabled: boolean('enabled').notNull().default(true),
    healthStatus: providerHealthEnum('health_status').notNull().default('unknown'),
    lastHealthAt: timestamp('last_health_at', { withTimezone: true }),
  },
  (table) => [index('agent_provider_bindings_provider_enabled_idx').on(table.provider, table.enabled)],
);

export const reviews = pgTable('reviews', {
  id: id(),
  agentId: text('agent_id')
    .notNull()
    .references(() => agents.id, { onDelete: 'cascade' }),
  userId: text('user_id')
    .notNull()
    .references(() => accounts.id),
  rating: smallint('rating').notNull(),
  content: text('content'),
  daysUsed: integer('days_used'),
  createdAt,
});

export const orders = pgTable(
  'orders',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => accounts.id),
    agentId: text('agent_id')
      .notNull()
      .references(() => agents.id),
    pricingId: text('pricing_id')
      .notNull()
      .references(() => agentPricing.id),
    mode: pricingModeEnum('mode').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    period: integer('period').notNull(),
    status: orderStatusEnum('status').notNull().default('pending_payment'),
    wechatPrepayId: text('wechat_prepay_id'),
    wechatTransactionId: text('wechat_transaction_id'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (table) => [
    index('orders_user_status_created_at_idx').on(table.userId, table.status, table.createdAt),
    uniqueIndex('orders_wechat_transaction_id_uidx').on(table.wechatTransactionId),
  ],
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: id(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    userId: text('user_id')
      .notNull()
      .references(() => accounts.id),
    agentId: text('agent_id')
      .notNull()
      .references(() => agents.id),
    pricingMode: pricingModeEnum('pricing_mode').notNull(),
    status: subscriptionStatusEnum('status').notNull().default('active'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    remainingUnits: integer('remaining_units'),
    autoRenew: boolean('auto_renew').notNull().default(false),
    createdAt,
    updatedAt,
  },
  (table) => [
    index('subscriptions_user_status_idx').on(table.userId, table.status),
    index('subscriptions_active_expires_at_idx')
      .on(table.expiresAt)
      .where(sql`${table.status} = 'active'`),
  ],
);

export const interviewSessions = pgTable('interview_sessions', {
  id: id(),
  userId: text('user_id')
    .notNull()
    .references(() => accounts.id),
  agentId: text('agent_id')
    .notNull()
    .references(() => agents.id),
  status: interviewStatusEnum('status').notNull().default('active'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  tokenUsed: integer('token_used').notNull().default(0),
});

export const interviewMessages = pgTable(
  'interview_messages',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => interviewSessions.id, { onDelete: 'cascade' }),
    role: messageRoleEnum('role').notNull(),
    content: text('content').notNull(),
    tokenCount: integer('token_count').notNull().default(0),
    createdAt,
  },
  (table) => [index('interview_messages_session_id_id_idx').on(table.sessionId, table.id)],
);

export const workLogs = pgTable(
  'work_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    subscriptionId: text('subscription_id')
      .notNull()
      .references(() => subscriptions.id, { onDelete: 'cascade' }),
    taskType: text('task_type').notNull(),
    tokens: integer('tokens').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    conversionValue: numeric('conversion_value', { precision: 12, scale: 2 }),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('work_logs_subscription_occurred_at_idx').on(table.subscriptionId, table.occurredAt)],
);

export const revenueLedger = pgTable(
  'revenue_ledger',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    developerId: text('developer_id')
      .notNull()
      .references(() => accounts.id),
    agentId: text('agent_id')
      .notNull()
      .references(() => agents.id),
    orderId: text('order_id').references(() => orders.id),
    source: revenueSourceEnum('source').notNull(),
    gross: numeric('gross', { precision: 12, scale: 2 }).notNull(),
    platformFee: numeric('platform_fee', { precision: 12, scale: 2 }).notNull(),
    net: numeric('net', { precision: 12, scale: 2 }).notNull(),
    status: revenueStatusEnum('status').notNull().default('pending'),
    settledAt: timestamp('settled_at', { withTimezone: true }),
    createdAt,
  },
  (table) => [index('revenue_ledger_developer_status_created_at_idx').on(table.developerId, table.status, table.createdAt)],
);

export const withdrawalRequests = pgTable('withdrawal_requests', {
  id: id(),
  developerId: text('developer_id')
    .notNull()
    .references(() => accounts.id),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  status: withdrawalStatusEnum('status').notNull().default('pending'),
  auditNote: text('audit_note'),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
});

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    link: text('link'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt,
  },
  (table) => [
    index('notifications_account_read_created_at_idx').on(table.accountId, table.readAt, table.createdAt),
  ],
);

export const wechatSubscribeGrants = pgTable('wechat_subscribe_grants', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  accountId: text('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull(),
  grantedCount: integer('granted_count').notNull(),
  usedCount: integer('used_count').notNull().default(0),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
});
