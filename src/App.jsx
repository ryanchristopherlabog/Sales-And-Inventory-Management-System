import { useState, useEffect, useMemo, useCallback } from "react";
import {
  LayoutDashboard, Package, ShoppingCart, ArrowLeftRight, ClipboardList,
  PlusCircle, Search, AlertTriangle, Building2, X, RefreshCcw,
  TrendingUp, Boxes, Activity, WifiOff,
} from "lucide-react";
import { supabase } from "./supabaseClient";

const TX_TYPES = {
  sale: { label: "Sale", tone: "coral" },
  transfer: { label: "Transfer", tone: "blue" },
  restock: { label: "Restock", tone: "green" },
  defective: { label: "Defective", tone: "amber" },
  office_used: { label: "Office use", tone: "gray" },
  give_away: { label: "Give away", tone: "pink" },
  new_product: { label: "New product", tone: "teal" },
};

const TONE = {
  coral: "bg-orange-50 text-orange-700 border-orange-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  gray: "bg-slate-100 text-slate-600 border-slate-200",
  pink: "bg-pink-50 text-pink-700 border-pink-200",
  teal: "bg-teal-50 text-teal-700 border-teal-200",
};

const LOW_STOCK_THRESHOLD = 5;
const peso = (n) => "\u20b1" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

export default function App() {
  const [branches, setBranches] = useState([]);
  const [products, setProducts] = useState([]);
  const [stock, setStock] = useState([]); // [{branch_id, product_id, quantity}]
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [connError, setConnError] = useState(null);
  const [tab, setTab] = useState("dashboard");
  const [activeBranchId, setActiveBranchId] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setConnError(null);
    try {
      const [b, p, s, t] = await Promise.all([
        supabase.from("branches").select("*").order("name"),
        supabase.from("products").select("*").order("description"),
        supabase.from("branch_stock").select("*"),
        supabase.from("stock_transactions").select("*").order("created_at", { ascending: false }).limit(100),
      ]);
      if (b.error) throw b.error;
      if (p.error) throw p.error;
      if (s.error) throw s.error;
      if (t.error) throw t.error;
      setBranches(b.data || []);
      setProducts(p.data || []);
      setStock(s.data || []);
      setTransactions(t.data || []);
      if (!activeBranchId && b.data?.length) setActiveBranchId(b.data[0].id);
    } catch (err) {
      setConnError(err.message || "Could not reach Supabase. Check your .env values.");
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => { loadAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time: any branch's transaction updates every open tab immediately.
  useEffect(() => {
    const channel = supabase
      .channel("inventory-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "stock_transactions" }, (payload) => {
        setTransactions((cur) => [payload.new, ...cur].slice(0, 100));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "branch_stock" }, () => {
        supabase.from("branch_stock").select("*").then(({ data }) => data && setStock(data));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const getStock = (productId, branchId) =>
    stock.find((s) => s.product_id === productId && s.branch_id === branchId)?.quantity || 0;

  const insertTransaction = async (row) => {
    const { error } = await supabase.from("stock_transactions").insert(row);
    if (error) { setConnError(error.message); return false; }
    return true;
  };

  const recordSale = async (productId, branchId, qty, remark) => {
    await insertTransaction({ type: "sale", product_id: productId, branch_id: branchId, qty, remark });
  };
  const recordTransfer = async (productId, from, to, qty, remark) => {
    await insertTransaction({ type: "transfer", product_id: productId, branch_id: from, to_branch_id: to, qty, remark });
  };
  const recordAdjustment = async (type, productId, branchId, qty, remark) => {
    await insertTransaction({ type, product_id: productId, branch_id: branchId, qty, remark });
  };
  const addProduct = async (draft) => {
    const sku = "PID-" + String(products.length + 1).padStart(5, "0");
    const { data, error } = await supabase.from("products").insert({ sku, ...draft }).select().single();
    if (error) { setConnError(error.message); return; }
    setProducts((cur) => [...cur, data]);
  };

  const totals = useMemo(() => {
    let units = 0, value = 0, lowStock = 0;
    products.forEach((p) => {
      const productUnits = branches.reduce((s, b) => s + getStock(p.id, b.id), 0);
      units += productUnits;
      value += productUnits * (p.capital_price || 0);
      if (productUnits <= LOW_STOCK_THRESHOLD) lowStock++;
    });
    return { units, value, lowStock, skus: products.length };
  }, [products, branches, stock]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeBranch = branches.find((b) => b.id === activeBranchId);

  if (connError) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center bg-[#F6F5F1] p-6">
        <div className="max-w-md bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-3 text-center">
          <WifiOff className="mx-auto text-slate-400" size={28} />
          <div className="text-sm font-medium text-slate-700">Can't reach the database</div>
          <div className="text-xs text-slate-500">{connError}</div>
          <div className="text-xs text-slate-400">
            Check that .env has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set, and that schema.sql has been run in your Supabase project.
          </div>
          <button onClick={loadAll} className="mt-2 bg-[#12203B] text-white text-sm py-2 rounded-lg">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center text-slate-400 text-sm bg-[#F6F5F1]">
        Loading inventory workspace…
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen flex bg-[#F6F5F1] text-slate-800">
      <Sidebar tab={tab} setTab={setTab} onReset={loadAll} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          branches={branches}
          activeBranchId={activeBranchId}
          setActiveBranchId={setActiveBranchId}
          totals={totals}
        />
        <div className="flex-1 overflow-auto p-6">
          {tab === "dashboard" && (
            <Dashboard products={products} branches={branches} totals={totals} getStock={getStock} transactions={transactions} />
          )}
          {tab === "inventory" && (
            <InventoryTab products={products} branches={branches} getStock={getStock} onAddProduct={addProduct} />
          )}
          {tab === "sales" && activeBranch && (
            <SalesTab products={products} activeBranch={activeBranch} getStock={getStock} onSubmit={recordSale} />
          )}
          {tab === "transfer" && activeBranch && (
            <TransferTab products={products} branches={branches} activeBranch={activeBranch} getStock={getStock} onSubmit={recordTransfer} />
          )}
          {tab === "adjustments" && activeBranch && (
            <AdjustmentsTab products={products} activeBranch={activeBranch} getStock={getStock} onSubmit={recordAdjustment} />
          )}
          {tab === "activity" && <ActivityTab transactions={transactions} products={products} branches={branches} />}
        </div>
      </div>
    </div>
  );
}

function NavItem({ icon: Icon, label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
        active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
      }`}
    >
      <Icon size={17} strokeWidth={1.8} />
      {label}
    </button>
  );
}

function Sidebar({ tab, setTab, onReset }) {
  const items = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "inventory", label: "Inventory", icon: Package },
    { id: "sales", label: "Record sale", icon: ShoppingCart },
    { id: "transfer", label: "Transfer stock", icon: ArrowLeftRight },
    { id: "adjustments", label: "Restock / defective", icon: ClipboardList },
    { id: "activity", label: "Activity log", icon: Activity },
  ];
  return (
    <div className="w-60 shrink-0 bg-[#12203B] flex flex-col p-4 gap-1">
      <div className="px-2 pb-4 mb-2 border-b border-white/10">
        <div className="text-white font-medium text-[15px] tracking-tight">Marinduque Inventory</div>
        <div className="text-slate-400 text-xs mt-0.5">Live across all branches</div>
      </div>
      {items.map((it) => (
        <NavItem key={it.id} {...it} active={tab === it.id} onClick={() => setTab(it.id)} />
      ))}
      <div className="mt-auto pt-4 border-t border-white/10">
        <button onClick={onReset} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/5">
          <RefreshCcw size={14} /> Refresh data
        </button>
      </div>
    </div>
  );
}

function TopBar({ branches, activeBranchId, setActiveBranchId, totals }) {
  return (
    <div className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-6 shrink-0">
      <div className="flex items-center gap-2 text-slate-500 text-sm">
        <Building2 size={16} />
        Viewing as
        <select
          value={activeBranchId || ""}
          onChange={(e) => setActiveBranchId(e.target.value)}
          className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm text-slate-800 bg-white"
        >
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <AlertTriangle size={14} className="text-amber-500" />
        {totals.lowStock} product{totals.lowStock === 1 ? "" : "s"} low across all branches
      </div>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon size={15} />
        <span className="text-xs">{label}</span>
      </div>
      <div className="text-2xl font-medium text-slate-800 tracking-tight">{value}</div>
      {sub && <div className="text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

function Dashboard({ products, branches, totals, getStock, transactions }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-4 gap-4">
        <KpiCard icon={Package} label="Active SKUs" value={totals.skus} />
        <KpiCard icon={Boxes} label="Units on hand" value={totals.units.toLocaleString()} sub={`across ${branches.length} branches`} />
        <KpiCard icon={TrendingUp} label="Inventory value" value={peso(totals.value)} sub="at capital price" />
        <KpiCard icon={AlertTriangle} label="Low stock items" value={totals.lowStock} sub={`≤ ${LOW_STOCK_THRESHOLD} units total`} />
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-medium text-slate-700 mb-4">Stock by branch</div>
          <div className="flex flex-col gap-2">
            {branches.map((b) => {
              const total = products.reduce((s, p) => s + getStock(p.id, b.id), 0);
              const max = Math.max(1, ...branches.map((bb) => products.reduce((s, p) => s + getStock(p.id, bb.id), 0)));
              return (
                <div key={b.id} className="flex items-center gap-3">
                  <div className="w-32 text-xs text-slate-500 shrink-0">{b.name}</div>
                  <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#1D9E75] rounded-full" style={{ width: `${(total / max) * 100}%` }} />
                  </div>
                  <div className="w-10 text-xs text-slate-500 text-right">{total}</div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-medium text-slate-700 mb-4">Recent activity</div>
          <div className="flex flex-col gap-3 max-h-64 overflow-auto">
            {transactions.slice(0, 8).map((t) => (
              <ActivityRow key={t.id} t={t} products={products} branches={branches} compact />
            ))}
            {transactions.length === 0 && <div className="text-xs text-slate-400">No transactions yet.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

function InventoryTab({ products, branches, getStock, onAddProduct }) {
  const [q, setQ] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const filtered = products.filter((p) =>
    [p.description, p.model, p.sku, p.brand].join(" ").toLowerCase().includes(q.toLowerCase())
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative w-80">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search description, model, SKU…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm bg-white" />
        </div>
        <button onClick={() => setShowAdd(true)} className="flex items-center gap-1.5 bg-[#12203B] text-white text-sm px-3 py-2 rounded-lg">
          <PlusCircle size={15} /> Add product
        </button>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs border-b border-slate-200">
              <th className="text-left font-normal px-4 py-2.5">SKU</th>
              <th className="text-left font-normal px-4 py-2.5">Description</th>
              <th className="text-left font-normal px-4 py-2.5">Model</th>
              <th className="text-right font-normal px-4 py-2.5">Capital</th>
              <th className="text-right font-normal px-4 py-2.5">Selling</th>
              <th className="text-right font-normal px-4 py-2.5">Total stock</th>
              <th className="text-left font-normal px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => {
              const total = branches.reduce((s, b) => s + getStock(p.id, b.id), 0);
              const low = total <= LOW_STOCK_THRESHOLD;
              return (
                <tr key={p.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-2.5 text-slate-500 text-xs">{p.sku}</td>
                  <td className="px-4 py-2.5">{p.description}</td>
                  <td className="px-4 py-2.5 text-slate-500">{p.model}</td>
                  <td className="px-4 py-2.5 text-right">{peso(p.capital_price)}</td>
                  <td className="px-4 py-2.5 text-right">{peso(p.selling_price)}</td>
                  <td className="px-4 py-2.5 text-right font-medium">{total}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${low ? TONE.amber : TONE.green}`}>
                      {low ? "Low stock" : "In stock"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showAdd && <AddProductModal onClose={() => setShowAdd(false)} onAdd={onAddProduct} />}
    </div>
  );
}

function AddProductModal({ onClose, onAdd }) {
  const [form, setForm] = useState({ description: "", model: "", capital_price: "", selling_price: "", supplier: "", category: "Appliances", brand: "" });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-10 p-4">
      <div className="bg-white rounded-xl w-full max-w-md p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between mb-1">
          <div className="text-sm font-medium text-slate-700">New product</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
        </div>
        <Field label="Description" value={form.description} onChange={set("description")} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Model" value={form.model} onChange={set("model")} />
          <Field label="Brand" value={form.brand} onChange={set("brand")} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Capital price" type="number" value={form.capital_price} onChange={set("capital_price")} />
          <Field label="Selling price" type="number" value={form.selling_price} onChange={set("selling_price")} />
        </div>
        <Field label="Supplier" value={form.supplier} onChange={set("supplier")} />
        <button
          onClick={() => {
            onAdd({ ...form, capital_price: Number(form.capital_price) || 0, selling_price: Number(form.selling_price) || 0 });
            onClose();
          }}
          disabled={!form.description}
          className="mt-2 bg-[#12203B] disabled:opacity-40 text-white text-sm py-2 rounded-lg"
        >
          Add to catalog
        </button>
      </div>
    </div>
  );
}

function Field({ label, ...props }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-slate-500">{label}</label>
      <input {...props} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm" />
    </div>
  );
}

function ProductPicker({ products, value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm w-full">
      <option value="">Select a product…</option>
      {products.map((p) => <option key={p.id} value={p.id}>{p.description} — {p.model}</option>)}
    </select>
  );
}

function SalesTab({ products, activeBranch, getStock, onSubmit }) {
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(1);
  const [remark, setRemark] = useState("");
  const stockQty = productId ? getStock(productId, activeBranch.id) : null;
  return (
    <div className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-4">
      <div>
        <div className="text-sm font-medium text-slate-700">Record a sale — {activeBranch.name}</div>
        <div className="text-xs text-slate-400 mt-1">Deducts stock immediately and logs a sale transaction visible to every branch.</div>
      </div>
      <ProductPicker products={products} value={productId} onChange={setProductId} />
      {productId && <div className="text-xs text-slate-500">Current stock at {activeBranch.name}: <span className="font-medium text-slate-700">{stockQty}</span></div>}
      <Field label="Quantity" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
      <Field label="Remark (optional)" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="DR/SI No., notes…" />
      <button
        disabled={!productId || qty < 1 || qty > (stockQty ?? 0)}
        onClick={async () => { await onSubmit(productId, activeBranch.id, qty, remark); setProductId(""); setQty(1); setRemark(""); }}
        className="bg-[#12203B] disabled:opacity-40 text-white text-sm py-2 rounded-lg"
      >
        Record sale
      </button>
    </div>
  );
}

function TransferTab({ products, branches, activeBranch, getStock, onSubmit }) {
  const [productId, setProductId] = useState("");
  const [from, setFrom] = useState(activeBranch.id);
  const [to, setTo] = useState(branches.find((b) => b.id !== activeBranch.id)?.id || "");
  const [qty, setQty] = useState(1);
  const [remark, setRemark] = useState("");
  const stockQty = productId ? getStock(productId, from) : null;
  useEffect(() => setFrom(activeBranch.id), [activeBranch.id]);
  return (
    <div className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-4">
      <div>
        <div className="text-sm font-medium text-slate-700">Transfer stock between branches</div>
        <div className="text-xs text-slate-400 mt-1">Moves units instantly and logs a transfer both branches can see.</div>
      </div>
      <ProductPicker products={products} value={productId} onChange={setProductId} />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-slate-500">From</label>
          <select value={from} onChange={(e) => setFrom(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm">
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-slate-500">To</label>
          <select value={to} onChange={(e) => setTo(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm">
            {branches.filter((b) => b.id !== from).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>
      {productId && <div className="text-xs text-slate-500">Available at source branch: <span className="font-medium text-slate-700">{stockQty}</span></div>}
      <Field label="Quantity" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
      <Field label="Remark (optional)" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="PTF No., notes…" />
      <button
        disabled={!productId || qty < 1 || qty > (stockQty ?? 0) || from === to}
        onClick={async () => { await onSubmit(productId, from, to, qty, remark); setProductId(""); setQty(1); setRemark(""); }}
        className="bg-[#12203B] disabled:opacity-40 text-white text-sm py-2 rounded-lg"
      >
        Transfer stock
      </button>
    </div>
  );
}

function AdjustmentsTab({ products, activeBranch, getStock, onSubmit }) {
  const [type, setType] = useState("restock");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(1);
  const [remark, setRemark] = useState("");
  const stockQty = productId ? getStock(productId, activeBranch.id) : null;
  const options = [
    { id: "restock", label: "Restock" },
    { id: "defective", label: "Defective" },
    { id: "office_used", label: "Office use" },
    { id: "give_away", label: "Give away" },
  ];
  return (
    <div className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-4">
      <div>
        <div className="text-sm font-medium text-slate-700">Stock adjustment — {activeBranch.name}</div>
      </div>
      <div className="flex gap-2">
        {options.map((o) => (
          <button key={o.id} onClick={() => setType(o.id)}
            className={`text-xs px-3 py-1.5 rounded-full border ${type === o.id ? "bg-[#12203B] text-white border-[#12203B]" : "border-slate-200 text-slate-500"}`}>
            {o.label}
          </button>
        ))}
      </div>
      <ProductPicker products={products} value={productId} onChange={setProductId} />
      {productId && <div className="text-xs text-slate-500">Current stock at {activeBranch.name}: <span className="font-medium text-slate-700">{stockQty}</span></div>}
      <Field label="Quantity" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
      <Field label="Remark (optional)" value={remark} onChange={(e) => setRemark(e.target.value)} />
      <button
        disabled={!productId || qty < 1 || (type !== "restock" && qty > (stockQty ?? 0))}
        onClick={async () => { await onSubmit(type, productId, activeBranch.id, qty, remark); setProductId(""); setQty(1); setRemark(""); }}
        className="bg-[#12203B] disabled:opacity-40 text-white text-sm py-2 rounded-lg"
      >
        Save adjustment
      </button>
    </div>
  );
}

function ActivityRow({ t, products, branches, compact }) {
  const p = products.find((x) => x.id === t.product_id);
  const from = branches.find((b) => b.id === t.branch_id)?.name;
  const to = branches.find((b) => b.id === t.to_branch_id)?.name;
  const meta = TX_TYPES[t.type] || TX_TYPES.new_product;
  return (
    <div className="flex items-start gap-3">
      <span className={`text-[11px] px-2 py-0.5 rounded-full border shrink-0 ${TONE[meta.tone]}`}>{meta.label}</span>
      <div className="min-w-0 flex-1">
        <div className="text-xs text-slate-700 truncate">
          {p ? p.description : "Unknown product"}{t.qty ? ` · ${t.qty} unit${t.qty === 1 ? "" : "s"}` : ""}
        </div>
        <div className="text-[11px] text-slate-400">
          {from}{to ? ` → ${to}` : ""}{!compact ? ` · ${new Date(t.created_at).toLocaleString()}` : ""}
          {!compact && t.remark ? ` · ${t.remark}` : ""}
        </div>
      </div>
    </div>
  );
}

function ActivityTab({ transactions, products, branches }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="text-sm font-medium text-slate-700 mb-4">Full activity log</div>
      <div className="flex flex-col gap-3 max-h-[520px] overflow-auto">
        {transactions.map((t) => <ActivityRow key={t.id} t={t} products={products} branches={branches} />)}
        {transactions.length === 0 && <div className="text-xs text-slate-400">No transactions recorded yet.</div>}
      </div>
    </div>
  );
}
