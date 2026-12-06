import productSeo from "@/data/seo/product-seo.json";
import wpPosts from "@/data/seo/wp-posts.json";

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
  // Live-store options (variants). Rewritten on 2026-12-03 to handle both earlier catalogue shapes instead of embedding
  // the demo catalogue; a database that already ran the first version keeps its (demo-shape) result. Prices and option sets come from data/products.json via
  // scripts/sync-catalogue.mts.
  `
  -- Live-store options (variants). Works for both earlier catalogue shapes: the demo (packs of 100 sheets) and the
  -- first spreadsheet import (packs of 25 sheets). Pack size f = labelsPerUnit / labelsPerSheet.
  create temp table pack_conv on commit drop as
    select id, sku, round((data->>'labelsPerUnit')::numeric / coalesce(nullif((data->>'labelsPerSheet')::numeric, 0), 1))::int as f
      from products where data->>'unitName' = 'pack';

  -- 1. Stock: packs -> sheets.
  update inventory i set on_hand = i.on_hand * c.f, reserved = i.reserved * c.f, safety_stock = i.safety_stock * c.f
    from pack_conv c where i.sku = c.sku;
  update stock_reservations r set qty = r.qty * c.f from pack_conv c where r.sku = c.sku;

  -- 2. Past order lines and saved carts: record the option (one pack = an option of f sheets; other products = 1 unit).
  update orders set lines = (
    select coalesce(jsonb_agg(case
      when l ? 'option' then l
      else l || jsonb_build_object(
        'option', coalesce((select f from pack_conv where id = l->>'productId'), 1),
        'units', (l->>'qty')::int * coalesce((select f from pack_conv where id = l->>'productId'), 1)) end), '[]'::jsonb)
    from jsonb_array_elements(lines) l);
  update carts set lines = (
    select coalesce(jsonb_agg(case
      when l ? 'option' then l
      else l || jsonb_build_object('option', coalesce((select f from pack_conv where id = l->>'productId'), 1)) end), '[]'::jsonb)
    from jsonb_array_elements(lines) l);

  -- 3. Products: each tier becomes an option in sheets ("500 Sheets"); option names use the live store's wording.
  update products p set data = p.data || jsonb_build_object(
      'unitName', 'sheet',
      'labelsPerUnit', round((p.data->>'labelsPerUnit')::numeric / c.f)::int,
      'tiers', (select jsonb_agg(t || jsonb_build_object(
                  'minQty', (t->>'minQty')::int * c.f,
                  'unitPrice', (t->>'unitPrice')::numeric / c.f,
                  'label', to_char((t->>'minQty')::int * c.f, 'FM999,999,999') || ' Sheets'))
                from jsonb_array_elements(p.data->'tiers') t))
    from pack_conv c where p.id = c.id;
  update products set data = data || jsonb_build_object('optionName', case data->>'unitName'
      when 'sheet' then 'Sheet Quantity' when 'case' then 'Case Quantity' when 'roll' then 'Roll Quantity'
      when 'stack' then 'Stack Quantity' else 'Quantity' end)
    where not data ? 'optionName';

  -- 4. Demo-era slugs -> the live store's slugs (only where the demo slug is still in use).
  update products set slug = v.new, data = data || jsonb_build_object('slug', v.new)
    from (values
      ('universal-shipping-labels-fedex-ups-paper-receipts', 'universal-shipping-labels-for-fedex-ups-with-paper-receipts'),
      ('usps-click-n-ship-labels-paper-receipts', 'usps-click-n-ship-labels-with-paper-receipts'),
      ('1-label-per-sheet-single-vertical-back-cut-8-5x11', '1-label-per-sheet-with-single-vertical-back-cut-8-50-x-11-00'),
      ('2x1-direct-thermal-labels-1-inch-cores-32-rolls', '2-x-1-direct-thermal-labels-on-1-cores-32-rolls-in-case'),
      ('2x1-thermal-transfer-labels-3-inch-cores', '2-x-1-thermal-transfer-labels-on-3-cores')
    ) as v(old, new)
    where products.slug = v.old;

  -- 5. Old URLs: live-store paths that are not real routes here, and the demo's earlier product slugs.
  insert into redirects(from_path, to_path, code) values
    ('/refund_returns', '/returns', 301),
    ('/wp-login.php', '/login', 301),
    ('/my-account/wishlist', '/wishlist', 301),
    ('/my-account/compare', '/compare', 301),
    ('/product/universal-shipping-labels-fedex-ups-paper-receipts', '/product/universal-shipping-labels-for-fedex-ups-with-paper-receipts', 301),
    ('/product/usps-click-n-ship-labels-paper-receipts', '/product/usps-click-n-ship-labels-with-paper-receipts', 301),
    ('/product/1-label-per-sheet-single-vertical-back-cut-8-5x11', '/product/1-label-per-sheet-with-single-vertical-back-cut-8-50-x-11-00', 301),
    ('/product/2x1-direct-thermal-labels-1-inch-cores-32-rolls', '/product/2-x-1-direct-thermal-labels-on-1-cores-32-rolls-in-case', 301),
    ('/product/2x1-thermal-transfer-labels-3-inch-cores', '/product/2-x-1-thermal-transfer-labels-on-3-cores', 301)
  on conflict do nothing;
  `,

  // Admin parity: staff users/roles, media, content, commerce extras, tools. Postgres only (same stack).
  `
  alter table users drop constraint if exists users_role_check;
  alter table users
    add column username text,
    add column first_name text not null default '',
    add column last_name text not null default '',
    add column nickname text not null default '',
    add column display_name text not null default '',
    add column website text not null default '',
    add column bio text not null default '',
    add column avatar_id bigint,
    add column color_scheme text not null default 'default',
    add column billing jsonb not null default '{}',
    add column shipping jsonb not null default '{}',
    add column app_passwords jsonb not null default '[]',
    add column totp_secret text,
    add column totp_enabled boolean not null default false,
    add column recovery_codes jsonb not null default '[]',
    add column prefs jsonb not null default '{}',
    add column last_login_at timestamptz,
    add column trashed_at timestamptz;
  create unique index users_username_idx on users(lower(username)) where username is not null;
  alter table sessions add column user_agent text, add column ip text;

  create table roles (
    slug text primary key,
    label text not null,
    caps jsonb not null default '[]',
    builtin boolean not null default false
  );

  create table media (
    id bigserial primary key,
    filename text not null,
    mime text not null,
    size int not null,
    width int,
    height int,
    title text not null default '',
    alt text not null default '',
    caption text not null default '',
    description text not null default '',
    uploaded_by uuid,
    folder text not null default '',
    data bytea not null,
    thumb bytea,
    medium bytea,
    large bytea,
    version int not null default 1,
    status text not null default 'active' check (status in ('active','trash')),
    trashed_at timestamptz,
    created_at timestamptz not null default now()
  );

  create table terms (
    id bigserial primary key,
    taxonomy text not null,
    parent_id bigint,
    name text not null,
    slug text not null,
    description text not null default '',
    image_id bigint,
    sort int not null default 0,
    meta jsonb not null default '{}',
    unique (taxonomy, slug)
  );
  create table object_terms (
    object_type text not null,
    object_id text not null,
    term_id bigint not null references terms(id) on delete cascade,
    primary key (object_type, object_id, term_id)
  );

  alter table products drop constraint if exists products_status_check;
  alter table products add constraint products_status_check check (status in ('draft','pending','private','scheduled','published','archived','trash'));
  alter table products
    add column admin jsonb not null default '{}',
    add column publish_at timestamptz,
    add column trashed_at timestamptz;

  create table reviews (
    id bigserial primary key,
    product_id text not null,
    author text not null,
    email text not null default '',
    rating int not null check (rating between 1 and 5),
    body text not null default '',
    verified boolean not null default false,
    status text not null default 'pending' check (status in ('pending','approved','spam','trash')),
    reply text not null default '',
    trashed_at timestamptz,
    created_at timestamptz not null default now()
  );

  alter table orders drop constraint if exists orders_status_check;
  alter table orders add constraint orders_status_check check (status in ('pending_payment','paid','processing','on_hold','shipped','delivered','cancelled','refunded','failed','needs_review','draft'));
  alter table orders add column invoice_no int, add column trashed_at timestamptz, add column payment_method text;
  create sequence invoice_seq start 1001;
  create table order_notes (
    id bigserial primary key,
    order_id uuid not null references orders(id) on delete cascade,
    note text not null,
    customer_note boolean not null default false,
    system boolean not null default false,
    author text,
    created_at timestamptz not null default now()
  );
  create index on order_notes(order_id, created_at desc);
  create table refunds (
    id bigserial primary key,
    order_id uuid not null references orders(id) on delete cascade,
    amount_cents int not null,
    reason text not null default '',
    lines jsonb not null default '[]',
    restock boolean not null default false,
    method text not null default 'gateway',
    credit_no int,
    by_user uuid,
    created_at timestamptz not null default now()
  );
  create sequence credit_seq start 1;

  alter table promo_codes drop constraint if exists promo_codes_type_check;
  alter table promo_codes add constraint promo_codes_type_check check (type in ('percent','fixed','fixed_product','free_shipping'));
  alter table promo_codes
    add column description text not null default '',
    add column max_spend_cents int,
    add column individual_use boolean not null default false,
    add column exclude_sale boolean not null default false,
    add column product_ids jsonb not null default '[]',
    add column excluded_product_ids jsonb not null default '[]',
    add column category_ids jsonb not null default '[]',
    add column excluded_category_ids jsonb not null default '[]',
    add column allowed_emails jsonb not null default '[]',
    add column per_user_limit int,
    add column limit_items int,
    add column free_shipping boolean not null default false,
    add column used_by jsonb not null default '[]',
    add column trashed_at timestamptz,
    add column created_at timestamptz not null default now();

  create table posts (
    id bigserial primary key,
    type text not null check (type in ('post','page')),
    title text not null default '',
    slug text not null,
    content jsonb not null default '[]',
    excerpt text not null default '',
    featured_id bigint,
    author_id uuid,
    status text not null default 'draft' check (status in ('draft','pending','scheduled','published','private','trash')),
    password text,
    sticky boolean not null default false,
    comments_open boolean not null default true,
    parent_id bigint,
    template text not null default 'default',
    menu_order int not null default 0,
    seo jsonb not null default '{}',
    publish_at timestamptz,
    published_at timestamptz,
    lock_user uuid,
    lock_at timestamptz,
    trashed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (type, slug)
  );
  create table revisions (
    id bigserial primary key,
    post_id bigint not null references posts(id) on delete cascade,
    user_id uuid,
    title text not null default '',
    content jsonb not null default '[]',
    excerpt text not null default '',
    autosave boolean not null default false,
    created_at timestamptz not null default now()
  );
  create index on revisions(post_id, created_at desc);
  create table comments (
    id bigserial primary key,
    post_id bigint not null references posts(id) on delete cascade,
    parent_id bigint,
    author text not null,
    email text not null default '',
    content text not null,
    user_id uuid,
    status text not null default 'pending' check (status in ('pending','approved','spam','trash')),
    ip text,
    user_agent text,
    created_at timestamptz not null default now()
  );

  create table menus (
    id bigserial primary key,
    name text not null,
    location text,
    items jsonb not null default '[]'
  );

  create table forms (
    id bigserial primary key,
    name text not null,
    slug text not null unique,
    fields jsonb not null default '[]',
    notify_email text not null default '',
    success_message text not null default 'Thanks - we received your message.',
    active boolean not null default true,
    created_at timestamptz not null default now()
  );
  create table form_submissions (
    id bigserial primary key,
    form_id bigint not null references forms(id) on delete cascade,
    data jsonb not null,
    ip text,
    status text not null default 'new' check (status in ('new','read','spam','trash')),
    created_at timestamptz not null default now()
  );
  create table subscribers (
    id bigserial primary key,
    email text not null unique,
    status text not null default 'subscribed' check (status in ('subscribed','unsubscribed')),
    source text not null default 'site',
    created_at timestamptz not null default now()
  );

  alter table redirects add column is_regex boolean not null default false, add column note text not null default '', add column created_at timestamptz not null default now();
  create table not_found_log (
    path text primary key,
    hits int not null default 1,
    referrer text,
    last_at timestamptz not null default now()
  );

  create table jobs (
    id bigserial primary key,
    name text not null,
    payload jsonb not null default '{}',
    run_at timestamptz not null default now(),
    status text not null default 'pending' check (status in ('pending','running','completed','failed','cancelled')),
    attempts int not null default 0,
    last_error text,
    result jsonb,
    created_at timestamptz not null default now(),
    finished_at timestamptz
  );
  create index on jobs(status, run_at);
  create table api_keys (
    id bigserial primary key,
    user_id uuid,
    description text not null,
    key_prefix text not null,
    key_hash text not null,
    permission text not null default 'read' check (permission in ('read','write','read_write')),
    last_access timestamptz,
    revoked boolean not null default false,
    created_at timestamptz not null default now()
  );
  create table webhooks (
    id bigserial primary key,
    name text not null,
    topic text not null,
    url text not null,
    secret text not null,
    status text not null default 'active' check (status in ('active','paused','disabled')),
    created_at timestamptz not null default now()
  );
  create table webhook_deliveries (
    id bigserial primary key,
    webhook_id bigint not null references webhooks(id) on delete cascade,
    topic text not null,
    payload jsonb not null,
    status_code int,
    response text,
    ok boolean not null default false,
    attempts int not null default 1,
    created_at timestamptz not null default now()
  );
  create table app_logs (
    id bigserial primary key,
    level text not null default 'info',
    source text not null default 'app',
    message text not null,
    context jsonb,
    at timestamptz not null default now()
  );
  create table privacy_requests (
    id bigserial primary key,
    kind text not null check (kind in ('export','erase')),
    email text not null,
    status text not null default 'pending' check (status in ('pending','confirmed','completed','failed')),
    token_hash text,
    created_at timestamptz not null default now(),
    completed_at timestamptz
  );
  create table ip_blocks (ip text primary key, reason text not null default '', created_at timestamptz not null default now());
  create table backups (
    id bigserial primary key,
    kind text not null default 'manual',
    size int not null,
    tables jsonb not null default '{}',
    data bytea not null,
    created_at timestamptz not null default now()
  );
  `,

  // Orders: fees, billing address, manual orders, customer note.
  `
  alter table orders
    add column fees jsonb not null default '[]',
    add column billing jsonb not null default '{}',
    add column manual boolean not null default false,
    add column customer_note text not null default '',
    add column created_by uuid;
  create index on orders(lower(email));
  `,
  // Product image inventory: which media item is the primary thumbnail / an additional image of which SKU (and colour or pack
  // variant). Filled by scripts/import-product-images.mts from the "Organized by SKU" folders. media.sha1 lets identical files
  // (shared across SKUs) be stored once.
  `
  alter table media add column sha1 text;
  create index on media(sha1);
  create table product_images (
    id bigserial primary key,
    sku text not null,
    variant text not null default '',
    role text not null check (role in ('primary','additional')),
    position int not null default 0,
    media_id bigint not null references media(id) on delete cascade,
    source_path text not null,
    created_at timestamptz not null default now(),
    unique (sku, variant, source_path)
  );
  create index on product_images(sku);
  create index on product_images(media_id);
  `,
  // Verified-buyer reviews: a delivered order's customer gets one review link per product (order + product is unique);
  // orders remember when the review email went out so it is sent once. Product star ratings now come only from approved
  // reviews (the demo ratings are reset).
  `
  alter table reviews add column order_id text;
  create unique index reviews_order_product on reviews(order_id, product_id) where order_id is not null;
  create index on reviews(product_id, status);
  alter table orders add column review_requested_at timestamptz;
  update products p set data = p.data || jsonb_build_object('rating', coalesce(x.avg, 0), 'reviewCount', x.n)
    from (select pp.id, round(avg(r.rating)::numeric, 1) as avg, count(r.id)::int as n
          from products pp left join reviews r on r.product_id = pp.id and r.status = 'approved' group by pp.id) x
    where x.id = p.id;
  `,
  // Customer photos attached to a review. Kept apart from the media library and served only once the review is approved
  // (or to staff). Stored re-encoded as WebP: a display size (max 1600px) and a square thumbnail.
  `
  create table review_photos (
    id bigserial primary key,
    review_id bigint not null references reviews(id) on delete cascade,
    position int not null default 0,
    width int,
    height int,
    data bytea not null,
    thumb bytea not null,
    created_at timestamptz not null default now()
  );
  create index on review_photos(review_id);
  `,
  // SEO: search titles, descriptions and focus keywords for every product (only where an admin has not set any),
  // the 15 WordPress blog posts moved to /blog, and 301s from every old WordPress URL that changed.
  `
  update products p set admin = p.admin || jsonb_build_object('seo', x.value), updated_at = now()
    from jsonb_each($seo$${JSON.stringify(productSeo)}$seo$::jsonb) x
   where p.sku = x.key and coalesce(p.admin->'seo', '{}'::jsonb) = '{}'::jsonb;

  insert into posts(type, title, slug, content, excerpt, status, published_at, created_at, updated_at, seo, comments_open)
  select 'post', x->>'title', x->>'slug', x->'blocks', x->>'excerpt', 'published',
         (x->>'date')::timestamptz, (x->>'date')::timestamptz, (x->>'modified')::timestamptz, x->'seo', true
    from jsonb_array_elements($wp$${JSON.stringify(wpPosts)}$wp$::jsonb) x
  on conflict (type, slug) do nothing;

  insert into redirects(from_path, to_path, code, note) values
    ('/product/4-x-1-fanfold-thermal-transfer-labels', '/product/4-x-1-thermal-transfer-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-2-fanfold-thermal-transfer-labels', '/product/4-x-2-thermal-transfer-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-3-fanfold-thermal-transfer-labels', '/product/4-x-3-thermal-transfer-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-4-fanfold-thermal-transfer-labels', '/product/4-x-4-thermal-transfer-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-6-fanfold-thermal-transfer-labels', '/product/4-x-6-thermal-transfer-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-6-5-fanfold-thermal-transfer-labels', '/product/4-x-6-5-thermal-transfer-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-8-fanfold-thermal-transfer-labels', '/product/4-x-8-thermal-transfer-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-2-fanfold-direct-thermal-labels', '/product/4-x-2-direct-thermal-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-3-fanfold-direct-thermal-labels', '/product/4-x-3-direct-thermal-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-4-fanfold-direct-thermal-labels', '/product/4-x-4-direct-thermal-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-6-fanfold-direct-thermal-labels', '/product/4-x-6-direct-thermal-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-6-50-fanfold-direct-thermal-labels', '/product/4-x-6-50-direct-thermal-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/4-x-8-fanfold-direct-thermal-labels', '/product/4-x-8-direct-thermal-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/product/3-x-1-direct-thermal-labels-on-3-cores', '/shop/rolls/direct-thermal-rolls', 301, 'WordPress URL (SEO migration)'),
    ('/product/3-x-2-direct-thermal-labels-on-3-cores', '/shop/rolls/direct-thermal-rolls', 301, 'WordPress URL (SEO migration)'),
    ('/labeling-hacks-how-to-make-your-own-stickers-at-home', '/blog/labeling-hacks-how-to-make-your-own-stickers-at-home', 301, 'WordPress URL (SEO migration)'),
    ('/how-small-businesses-can-use-labels-for-diy-packaging', '/blog/how-small-businesses-can-use-labels-for-diy-packaging', 301, 'WordPress URL (SEO migration)'),
    ('/how-custom-printed-labels-can-increase-sales', '/blog/how-custom-printed-labels-can-increase-sales', 301, 'WordPress URL (SEO migration)'),
    ('/creative-ways-to-use-blank-labels-for-promotions-and-events', '/blog/creative-ways-to-use-blank-labels-for-promotions-and-events', 301, 'WordPress URL (SEO migration)'),
    ('/diy-custom-labels-how-to-print-professional-quality-labels-at-home', '/blog/diy-custom-labels-how-to-print-professional-quality-labels-at-home', 301, 'WordPress URL (SEO migration)'),
    ('/label-printing-mistakes-to-avoid-tips-for-a-smooth-printing-process', '/blog/label-printing-mistakes-to-avoid-tips-for-a-smooth-printing-process', 301, 'WordPress URL (SEO migration)'),
    ('/how-to-properly-store-blank-labels-to-prevent-damage', '/blog/how-to-properly-store-blank-labels-to-prevent-damage', 301, 'WordPress URL (SEO migration)'),
    ('/choosing-the-right-labels-for-warehouse-and-inventory-management', '/blog/choosing-the-right-labels-for-warehouse-and-inventory-management', 301, 'WordPress URL (SEO migration)'),
    ('/best-blank-labels-for-e-commerce-and-small-businesses', '/blog/best-blank-labels-for-e-commerce-and-small-businesses', 301, 'WordPress URL (SEO migration)'),
    ('/10-creative-uses-for-blank-labels-you-havent-thought-of', '/blog/10-creative-uses-for-blank-labels-you-havent-thought-of', 301, 'WordPress URL (SEO migration)'),
    ('/a-comprehensive-guide-to-sheet-labels-for-desktop-and-office-printers', '/blog/a-comprehensive-guide-to-sheet-labels-for-desktop-and-office-printers', 301, 'WordPress URL (SEO migration)'),
    ('/common-printing-mistakes-and-how-to-avoid-them-best-practices-for-label-printing', '/blog/common-printing-mistakes-and-how-to-avoid-them-best-practices-for-label-printing', 301, 'WordPress URL (SEO migration)'),
    ('/choosing-the-right-label-material-a-guide-to-paper-weatherproof-and-specialty-labels', '/blog/choosing-the-right-label-material-a-guide-to-paper-weatherproof-and-specialty-labels', 301, 'WordPress URL (SEO migration)'),
    ('/top-10-uses-for-sheet-labels-in-personal-and-professional-projects', '/blog/top-10-uses-for-sheet-labels-in-personal-and-professional-projects', 301, 'WordPress URL (SEO migration)'),
    ('/comprehensive-guide-to-blank-labels', '/blog/comprehensive-guide-to-blank-labels', 301, 'WordPress URL (SEO migration)'),
    ('/custom-orders', '/custom-labels', 301, 'WordPress URL (SEO migration)'),
    ('/sample-page', '/', 301, 'WordPress URL (SEO migration)'),
    ('/home', '/', 301, 'WordPress URL (SEO migration)'),
    ('/my-account', '/', 301, 'WordPress URL (SEO migration)'),
    ('/category/news', '/blog', 301, 'WordPress URL (SEO migration)'),
    ('/category', '/blog', 301, 'WordPress URL (SEO migration)'),
    ('/tag', '/blog', 301, 'WordPress URL (SEO migration)'),
    ('/author', '/blog', 301, 'WordPress URL (SEO migration)'),
    ('/feed', '/blog', 301, 'WordPress URL (SEO migration)'),
    ('/collections/4x6-thermal-labels', '/product/4-x-6-direct-thermal-labels-fanfolded', 301, 'WordPress URL (SEO migration)'),
    ('/collections/sheet-labels', '/shop/sheet-labels', 301, 'WordPress URL (SEO migration)'),
    ('/collections/thermal-labels', '/shop/rolls', 301, 'WordPress URL (SEO migration)'),
    ('/collections', '/shop', 301, 'WordPress URL (SEO migration)'),
    ('/templates', '/shop/sheet-labels', 301, 'WordPress URL (SEO migration)'),
    ('/product-category', '/shop', 301, 'WordPress URL (SEO migration)'),
    ('/shop/thermal-transfer-labels', '/shop/rolls/thermal-transfer-rolls', 301, 'WordPress URL (SEO migration)')
  on conflict (from_path) do nothing;
  `,
];
