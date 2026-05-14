-- ============================================================
-- StockControl — Complete Supabase Schema
-- Run this entire file in: Supabase Dashboard > SQL Editor
-- ============================================================

-- ── PROFILES ────────────────────────────────────────────────
CREATE TABLE profiles (
  id         UUID REFERENCES auth.users ON DELETE CASCADE,
  full_name  TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT 'regular'
               CHECK (role IN ('admin','manager','regular')),
  email      TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (id)
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_own ON profiles
  FOR ALL USING (auth.uid() = id);

CREATE POLICY profiles_admin ON profiles
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'New User'),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role', 'regular')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();


-- ── CATEGORIES ──────────────────────────────────────────────
CREATE TABLE categories (
  id         SERIAL PRIMARY KEY,
  name_en    TEXT NOT NULL UNIQUE,
  name_ar    TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO categories (name_en, name_ar) VALUES
  ('Cookware',                 'أدوات الطهي'),
  ('Tableware',                'أدوات المائدة'),
  ('Kitchen Accessories',      'إكسسوارات المطبخ'),
  ('Storage & Organisation',   'التخزين والتنظيم'),
  ('Small Kitchen Appliances', 'الأجهزة المنزلية الصغيرة'),
  ('Decoration',               'الديكور');


-- ── PRODUCTS ────────────────────────────────────────────────
CREATE TABLE products (
  id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sku                 TEXT NOT NULL UNIQUE,
  name_en             TEXT NOT NULL,   -- English name (required)
  name_ar             TEXT NOT NULL,   -- Arabic  name (required)
  category_id         INTEGER REFERENCES categories(id),
  quantity            INTEGER NOT NULL DEFAULT 0,
  cost_price          DECIMAL(10,2) NOT NULL,
  sale_price          DECIMAL(10,2) NOT NULL,
  location            TEXT,
  image_url           TEXT,
  low_stock_threshold INTEGER DEFAULT 5,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;

CREATE POLICY products_read ON products
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY products_write ON products
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role IN ('admin','manager')
    )
  );

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── CUSTOMERS ───────────────────────────────────────────────
CREATE TABLE customers (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT,
  phone      TEXT,
  address    TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY customers_auth ON customers
  FOR ALL USING (auth.role() = 'authenticated');


-- ── INVOICES ────────────────────────────────────────────────
CREATE TABLE invoices (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  customer_id    UUID REFERENCES customers(id),
  status         TEXT DEFAULT 'unpaid'
                   CHECK (status IN ('paid','unpaid','pending','cancelled')),
  due_date       DATE,
  total          DECIMAL(10,2) DEFAULT 0,
  notes          TEXT,
  language       TEXT DEFAULT 'en' CHECK (language IN ('en','ar')),
  created_by     UUID REFERENCES profiles(id),
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY invoices_auth ON invoices
  FOR ALL USING (auth.role() = 'authenticated');

CREATE TABLE invoice_items (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_id  UUID REFERENCES invoices(id) ON DELETE CASCADE,
  product_id  UUID REFERENCES products(id),
  quantity    INTEGER NOT NULL,
  unit_price  DECIMAL(10,2) NOT NULL,
  cost_price  DECIMAL(10,2) NOT NULL DEFAULT 0
);

ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY invoice_items_auth ON invoice_items
  FOR ALL USING (auth.role() = 'authenticated');


-- ── SUPPLIERS ───────────────────────────────────────────────
CREATE TABLE suppliers (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name           TEXT NOT NULL,
  contact_person TEXT,
  email          TEXT,
  phone          TEXT,
  categories     TEXT[],
  payment_terms  TEXT DEFAULT 'Net 30',
  lead_time_days INTEGER DEFAULT 7,
  status         TEXT DEFAULT 'active'
                   CHECK (status IN ('active','inactive','under_review')),
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY suppliers_auth ON suppliers
  FOR ALL USING (auth.role() = 'authenticated');

CREATE TABLE supplier_logs (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE CASCADE,
  log_type    TEXT NOT NULL
                CHECK (log_type IN
                  ('delivery','order','payment','return','price_update','note')),
  description TEXT NOT NULL,
  detail      TEXT,
  amount      DECIMAL(10,2),
  created_by  UUID REFERENCES profiles(id),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE supplier_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY supplier_logs_auth ON supplier_logs
  FOR ALL USING (auth.role() = 'authenticated');


-- ── PURCHASE ORDERS ─────────────────────────────────────────
CREATE TABLE purchase_orders (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  po_number         TEXT NOT NULL UNIQUE,
  supplier_id       UUID REFERENCES suppliers(id),
  status            TEXT DEFAULT 'draft'
                      CHECK (status IN ('draft','submitted','delivered','cancelled')),
  expected_delivery DATE,
  notes             TEXT,
  created_by        UUID REFERENCES profiles(id),
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY po_auth ON purchase_orders
  FOR ALL USING (auth.role() = 'authenticated');

CREATE TABLE purchase_order_items (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  po_id      UUID REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id),
  quantity   INTEGER NOT NULL,
  unit_cost  DECIMAL(10,2) NOT NULL
);

ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY po_items_auth ON purchase_order_items
  FOR ALL USING (auth.role() = 'authenticated');


-- ── HELPER: update stock on PO delivery ─────────────────────
CREATE OR REPLACE FUNCTION update_stock_on_delivery(p_po_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE products p
  SET quantity = p.quantity + poi.quantity
  FROM purchase_order_items poi
  WHERE poi.po_id = p_po_id
    AND poi.product_id = p.id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ── SAMPLE DATA (optional — delete if not needed) ───────────
INSERT INTO customers (name, email, phone) VALUES
  ('Al-Rashid Trading',   'b2b@alrashid.eg',          '+20 2 2200 1100'),
  ('Home Essentials Co.', 'orders@homeessentials.eg',  '+20 2 3300 2200'),
  ('Nile Interiors LLC',  'purchasing@nileinteriors.eg','+20 2 4400 3300'),
  ('Cairo Home Center',   'info@cairohome.eg',         '+20 2 5500 4400');

INSERT INTO suppliers (name, contact_person, email, phone, payment_terms, lead_time_days, status) VALUES
  ('KitchenTrade Co.',  'Ahmed Hassan',    'orders@kitchentrade.eg',  '+20 2 4422 8800', 'Net 30', 7,  'active'),
  ('Gulf Home Supplies','Sara Al-Mansoori','sara@gulfhome.eg',        '+20 2 5511 3300', 'Net 15', 5,  'active'),
  ('Delta Kitchen World','Khaled Samir',   'info@deltakitchen.eg',    '+20 2 6622 7700', 'Net 30', 10, 'active'),
  ('Egypt Tableware Ltd','Fatma Rashid',   'fatma@egytableware.eg',   '+20 2 7733 6600', 'Net 30', 14, 'under_review');
