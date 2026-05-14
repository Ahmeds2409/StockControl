# StockControl — Cookware & Kitchen Egypt

Bilingual (EN/AR) inventory management system built with React + Supabase + Vercel.

## Features

- **Bilingual** — full English / Arabic UI toggle; products store both `name_en` and `name_ar`
- **Bilingual invoices** — PDF invoices render in English (LTR) or Arabic (RTL) with one click
- **Inventory** — products with SKU, cost/sale price, profit per unit, low-stock alerts
- **Invoices** — create, track status, download PDF in EN or AR
- **Customers** — full directory with contact details
- **Suppliers** — directory + detailed activity log (deliveries, orders, payments, returns, notes)
- **Purchase orders** — create orders, track delivery status, auto-update stock
- **Reports** — monthly sales chart, category breakdown, margin analysis
- **Role-based access** — Admin / Manager / Regular with different permissions

## Tech Stack

| Layer     | Tool                    | Cost          |
|-----------|-------------------------|---------------|
| Frontend  | React 18 + Vite         | Free          |
| Styling   | Tailwind CSS            | Free          |
| Backend   | Supabase (Postgres)     | Free (500 MB) |
| Auth      | Supabase Auth           | Free          |
| PDF       | @react-pdf/renderer     | Free          |
| i18n      | react-i18next           | Free          |
| Hosting   | Vercel                  | Free          |
| **Total** |                         | **~$0/month** |

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Set up Supabase

1. Create a free project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run the entire contents of `supabase/schema.sql`
3. Go to **Settings > API** and copy your Project URL and anon key

### 3. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in your values:

```
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY_HERE
```

### 4. Create your first admin user

1. Go to Supabase Dashboard → **Authentication → Users → Add user**
2. Enter email and password
3. In **SQL Editor** run:
   ```sql
   UPDATE profiles SET role = 'admin' WHERE email = 'your@email.com';
   ```

### 5. Start the development server

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Deploy to Vercel

1. Push this folder to a GitHub repository
2. Go to [vercel.com](https://vercel.com) → **Add New Project** → import from GitHub
3. In **Environment Variables** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
4. Click **Deploy** — your site will be live in ~90 seconds

Every `git push` to `main` auto-deploys.

---

## Project Structure

```
src/
├── components/
│   ├── layout/       Sidebar, Topbar, Layout
│   ├── ui/           Button, Card, DataTable, MetricCard, StatusPill
│   ├── forms/        ProductForm (bilingual), PurchaseOrderForm
│   └── pdf/          InvoicePDF (EN + AR)
├── pages/            Login, Dashboard, Inventory, Invoices,
│                     Customers, Suppliers, PurchaseOrders,
│                     Reports, Settings
├── hooks/            useInventory, useInvoices, useCustomers, useSuppliers
├── i18n/             en.json, ar.json, i18next config
├── context/          AuthContext (roles: admin / manager / regular)
└── lib/              supabase.js client
supabase/
└── schema.sql        Complete database schema — run this first
```

---

## Bilingual Product Names

Every product has two required name fields:

- `name_en` — English name (e.g. "Non-stick Frying Pan 28cm")
- `name_ar` — Arabic name (e.g. "مقلاة تيفال 28 سم")

The UI shows the active-language name as primary, with the other language shown smaller underneath. Invoice PDFs use the matching language automatically.

## Bilingual Invoices

On the Invoices page, each invoice row has EN / AR toggle buttons. Clicking "PDF" downloads a fully formatted invoice in the chosen language — English with LTR layout, Arabic with RTL layout and Cairo font.

---

## Important Notes

- **Never commit `.env`** — it contains your Supabase secret key
- `node_modules/` is excluded from this zip — run `npm install` before starting
- The `supabase/schema.sql` file must be run **before** the app will work
- Low-stock threshold defaults to 5 units — configurable per product in the form
