// Append-only list of migrations. Never edit an applied entry; add a new one.
export const MIGRATIONS: string[] = [
  `
  create table users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    password_hash text not null,
    name text not null default '',
    phone text,
    company text,
    role text not null default 'customer' check (role in ('customer','content','fulfilment','manager','admin')),
    email_verified boolean not null default false,
    failed_logins int not null default 0,
    locked_until timestamptz,
    saved_printers jsonb not null default '[]',
    addresses jsonb not null default '[]',
    created_at timestamptz not null default now()
  );
  create table sessions (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
  );
  create table user_tokens (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    kind text not null check (kind in ('verify','reset')),
    expires_at timestamptz not null,
    used_at timestamptz
  );
  create table products (
    id text primary key,
    sku text not null unique,
    slug text not null unique,
    category_id text not null,
    status text not null default 'published' check (status in ('draft','published','archived')),
    data jsonb not null,
    updated_at timestamptz not null default now()
  );
  create table inventory (
    sku text primary key references products(sku) on update cascade,
    on_hand int not null default 0 check (on_hand >= 0),
    reserved int not null default 0 check (reserved >= 0),
    safety_stock int not null default 0 check (safety_stock >= 0),
    low_stock_threshold int not null default 25,
    check (reserved <= on_hand)
  );
  create table inventory_movements (
    id bigserial primary key,
    sku text not null,
    qty int not null,
    type text not null check (type in ('sale','return','adjust','receipt','sync','cancel')),
    ref_type text,
    ref_id text,
    user_id uuid,
    note text,
    created_at timestamptz not null default now()
  );
  create index on inventory_movements(sku, created_at desc);
  create sequence order_seq start 100001;
  create table orders (
    id uuid primary key default gen_random_uuid(),
    number text not null unique,
    lookup_token text not null,
    user_id uuid references users(id) on delete set null,
    email text not null,
    channel text not null default 'web',
    status text not null default 'pending_payment' check (status in ('pending_payment','paid','processing','shipped','delivered','cancelled','refunded','needs_review')),
    payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded','partially_refunded')),
    lines jsonb not null,
    subtotal_cents int not null,
    discount_cents int not null default 0,
    shipping_cents int not null default 0,
    tax_cents int not null default 0,
    total_cents int not null,
    refunded_cents int not null default 0,
    promo_code text,
    delivery text not null,
    customer jsonb not null,
    shipping_address jsonb not null,
    payment_provider text,
    payment_ref text unique,
    tracking jsonb not null default '[]',
    timeline jsonb not null default '[]',
    notes text,
    expires_at timestamptz,
    paid_at timestamptz,
    created_at timestamptz not null default now()
  );
  create index on orders(user_id, created_at desc);
  create index on orders(status, created_at desc);
  create table stock_reservations (
    id bigserial primary key,
    order_id uuid not null references orders(id) on delete cascade,
    sku text not null,
    qty int not null check (qty > 0),
    status text not null default 'active' check (status in ('active','committed','released')),
    created_at timestamptz not null default now()
  );
  create index on stock_reservations(order_id);
  create table promo_codes (
    code text primary key,
    type text not null check (type in ('percent','fixed','free_shipping')),
    value int not null default 0,
    min_spend_cents int not null default 0,
    usage_limit int,
    used int not null default 0,
    starts_at timestamptz,
    ends_at timestamptz,
    active boolean not null default true
  );
  create table webhook_events (
    provider text not null,
    event_id text not null,
    type text not null,
    processed_at timestamptz not null default now(),
    primary key (provider, event_id)
  );
  create table settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
  create table redirects (
    from_path text primary key,
    to_path text not null,
    code int not null default 301 check (code in (301,302)),
    hits int not null default 0
  );
  create table contact_messages (
    id bigserial primary key,
    name text not null,
    email text not null,
    phone text,
    topic text not null,
    message text not null,
    status text not null default 'new' check (status in ('new','handled','spam')),
    ip text,
    created_at timestamptz not null default now()
  );
  create table rate_limits (key text primary key, count int not null, reset_at timestamptz not null);
  create table audit_logs (
    id bigserial primary key,
    user_id uuid,
    action text not null,
    entity text not null,
    entity_id text,
    before jsonb,
    after jsonb,
    ip text,
    at timestamptz not null default now()
  );
  create table email_outbox (
    id bigserial primary key,
    to_addr text not null,
    subject text not null,
    kind text not null,
    status text not null,
    error text,
    created_at timestamptz not null default now()
  );
  create table carts (
    user_id uuid primary key references users(id) on delete cascade,
    lines jsonb not null default '[]',
    promo text,
    updated_at timestamptz not null default now()
  );
  `,
];
