-- Marinduque Inventory System — core schema
-- Target: Postgres / Supabase

create extension if not exists "pgcrypto";

create table branches (
  id uuid primary key default gen_random_uuid(),
  name text unique not null
);

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  branch_id uuid references branches(id),
  role text not null default 'staff', -- staff | branch_admin | super_admin
  created_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  description text not null,
  model text,
  capital_price numeric(12,2) not null default 0,
  selling_price numeric(12,2) not null default 0,
  supplier text,
  category text,
  brand text,
  created_at timestamptz not null default now()
);

create table branch_stock (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  product_id uuid not null references products(id),
  quantity integer not null default 0 check (quantity >= 0),
  unique (branch_id, product_id)
);

-- Unified transaction log: replaces Sales_Record, Transfer_DB, Deffective_Records,
-- Restock_Record, Office Used_Records, Give Away Items_Records
create table stock_transactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in
    ('sale','transfer','restock','defective','office_used','give_away','new_product')),
  product_id uuid not null references products(id),
  branch_id uuid not null references branches(id),      -- source / affected branch
  to_branch_id uuid references branches(id),             -- only for transfers
  qty integer not null check (qty >= 0),
  remark text,
  user_id uuid references users(id),
  created_at timestamptz not null default now()
);

create index on stock_transactions (branch_id, created_at desc);
create index on stock_transactions (product_id);

-- Keep branch_stock in sync automatically whenever a transaction is inserted,
-- so the frontend only ever needs to INSERT into stock_transactions.
create or replace function apply_stock_transaction()
returns trigger as $$
begin
  if new.type = 'sale' then
    update branch_stock set quantity = quantity - new.qty
      where branch_id = new.branch_id and product_id = new.product_id;

  elsif new.type = 'transfer' then
    update branch_stock set quantity = quantity - new.qty
      where branch_id = new.branch_id and product_id = new.product_id;
    insert into branch_stock (branch_id, product_id, quantity)
      values (new.to_branch_id, new.product_id, new.qty)
      on conflict (branch_id, product_id)
      do update set quantity = branch_stock.quantity + new.qty;

  elsif new.type = 'restock' then
    insert into branch_stock (branch_id, product_id, quantity)
      values (new.branch_id, new.product_id, new.qty)
      on conflict (branch_id, product_id)
      do update set quantity = branch_stock.quantity + new.qty;

  elsif new.type in ('defective','office_used','give_away') then
    update branch_stock set quantity = quantity - new.qty
      where branch_id = new.branch_id and product_id = new.product_id;
  end if;

  return new;
end;
$$ language plpgsql;

create trigger trg_apply_stock_transaction
  after insert on stock_transactions
  for each row execute function apply_stock_transaction();

-- Row Level Security: branch staff can read everything (for real-time
-- cross-branch visibility) but only write transactions for their own branch.
alter table stock_transactions enable row level security;
alter table branch_stock enable row level security;

create policy "read all stock" on branch_stock for select using (true);
create policy "read all transactions" on stock_transactions for select using (true);

create policy "insert own branch transactions" on stock_transactions
  for insert with check (
    branch_id in (select branch_id from users where id = auth.uid())
    or exists (select 1 from users where id = auth.uid() and role = 'super_admin')
  );

-- Enable realtime for cross-branch live updates
alter publication supabase_realtime add table stock_transactions;
alter publication supabase_realtime add table branch_stock;
