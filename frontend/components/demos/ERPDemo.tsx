"use client";

import { useState } from "react";

type Tab = "inventory" | "purchase-orders" | "sales-orders" | "suppliers" | "dashboard";

interface Product {
  id: number;
  name: string;
  sku: string;
  stock: number;
  reorder: number;
  category: string;
  cost: number;
  price: number;
}

interface PurchaseOrder {
  id: string;
  supplier: string;
  item: string;
  qty: number;
  total: number;
  status: "pending" | "approved" | "delivered";
  date: string;
}

interface SalesOrder {
  id: string;
  customer: string;
  items: string;
  total: number;
  status: "pending" | "processing" | "shipped" | "delivered";
  date: string;
}

interface Supplier {
  id: string;
  name: string;
  category: string;
  lead_time: number;
  rating: number;
}

const INIT_PRODUCTS: Product[] = [
  { id: 1, name: "Office Chair Pro",      sku: "FURN-001", stock: 24,  reorder: 10, category: "Furniture",   cost: 120, price: 280  },
  { id: 2, name: "Standing Desk 180cm",   sku: "FURN-002", stock: 8,   reorder: 5,  category: "Furniture",   cost: 350, price: 750  },
  { id: 3, name: "Laptop Cooling Pad",    sku: "TECH-015", stock: 52,  reorder: 20, category: "Electronics", cost: 18,  price: 45   },
  { id: 4, name: "Wireless Keyboard",     sku: "TECH-022", stock: 3,   reorder: 15, category: "Electronics", cost: 40,  price: 95   },
  { id: 5, name: "A4 Paper (500 sheets)", sku: "STAT-003", stock: 120, reorder: 50, category: "Stationery",  cost: 4,   price: 9    },
];

const INIT_PURCHASE_ORDERS: PurchaseOrder[] = [
  { id: "PO-001", supplier: "Office World AM",  item: "Wireless Keyboard",  qty: 30,  total: 1200, status: "approved",  date: "Mar 24" },
  { id: "PO-002", supplier: "TechSupply Ltd",   item: "Laptop Cooling Pad", qty: 50,  total: 900,  status: "pending",   date: "Mar 25" },
  { id: "PO-003", supplier: "FurniturePro AM",  item: "Office Chair Pro",   qty: 10,  total: 1400, status: "delivered", date: "Mar 20" },
  { id: "PO-004", supplier: "PaperDirect LLC",  item: "A4 Paper",           qty: 200, total: 800,  status: "pending",   date: "Mar 26" },
];

const INIT_SALES_ORDERS: SalesOrder[] = [
  { id: "SO-001", customer: "Retail Chain Co.",    items: "Office Chair Pro x5, Wireless Keyboard x10", total: 2350, status: "delivered",  date: "Mar 22" },
  { id: "SO-002", customer: "Startup Hub LLC",     items: "Standing Desk 180cm x2, Laptop Cooling Pad x4", total: 1680, status: "shipped",    date: "Mar 25" },
  { id: "SO-003", customer: "Gov't Dept. Finance", items: "A4 Paper (500 sheets) x50",                  total: 450,  status: "processing", date: "Mar 27" },
  { id: "SO-004", customer: "MedClinic Yerevan",   items: "Office Chair Pro x8, Standing Desk 180cm x3", total: 4490, status: "pending",    date: "Mar 28" },
  { id: "SO-005", customer: "Tech Academy AM",     items: "Laptop Cooling Pad x20, Wireless Keyboard x20", total: 2800, status: "processing", date: "Mar 29" },
];

const INIT_SUPPLIERS: Supplier[] = [
  { id: "sup-1", name: "Office World AM",  category: "Furniture",   lead_time: 7,  rating: 5 },
  { id: "sup-2", name: "TechSupply Ltd",   category: "Electronics", lead_time: 14, rating: 4 },
  { id: "sup-3", name: "FurniturePro AM",  category: "Furniture",   lead_time: 10, rating: 4 },
  { id: "sup-4", name: "PaperDirect LLC",  category: "Stationery",  lead_time: 3,  rating: 3 },
  { id: "sup-5", name: "GlobalTech Dist.", category: "Electronics", lead_time: 21, rating: 5 },
];

const MONTHLY_REVENUE = [41200, 38900, 52300, 47800, 61400, 58700, 72100, 68500, 79300, 84200, 91600, 103400];
const MONTH_LABELS    = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

const PO_STATUS_COLORS  = { pending: "#f59e0b",  approved: "#60a5fa",   delivered: "#34d399" } as const;
const SO_STATUS_COLORS  = { pending: "#f59e0b",  processing: "#60a5fa", shipped: "#a855f7",  delivered: "#34d399" } as const;

export function ERPDemo() {
  const [tab, setTab]                   = useState<Tab>("inventory");
  const [products, setProducts]         = useState<Product[]>(INIT_PRODUCTS);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(INIT_PURCHASE_ORDERS);
  const [salesOrders, setSalesOrders]   = useState<SalesOrder[]>(INIT_SALES_ORDERS);
  const [suppliers, setSuppliers]       = useState<Supplier[]>(INIT_SUPPLIERS);
  const [orderQty, setOrderQty]         = useState<Record<number, number>>({});
  const [alerts, setAlerts]             = useState<string[]>([]);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showAddSO, setShowAddSO]       = useState(false);
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [newProd, setNewProd]           = useState({ name: "", sku: "", stock: "", reorder: "", category: "", cost: "", price: "" });
  const [newSO, setNewSO]               = useState({ customer: "", items: "", total: "" });
  const [newSup, setNewSup]             = useState({ name: "", category: "", lead_time: "", rating: "" });

  function ship(id: number) {
    const qty = orderQty[id] ?? 1;
    setProducts((prev) => prev.map((p) => {
      if (p.id !== id) return p;
      const newStock = Math.max(0, p.stock - qty);
      if (newStock <= p.reorder && p.stock > p.reorder) {
        setAlerts((a) => [`Low stock: ${p.name} (${newStock} left)`, ...a.slice(0, 2)]);
      }
      return { ...p, stock: newStock };
    }));
    setOrderQty((q) => ({ ...q, [id]: 1 }));
  }

  function restock(id: number) {
    setProducts((prev) => prev.map((p) => p.id === id ? { ...p, stock: p.stock + 20 } : p));
  }

  function approvePO(id: string) {
    setPurchaseOrders((prev) => prev.map((o) => o.id === id && o.status === "pending" ? { ...o, status: "approved" } : o));
  }

  function advanceSO(id: string) {
    const order = salesOrders.find((o) => o.id === id);
    if (!order) return;
    const next: Record<SalesOrder["status"], SalesOrder["status"]> = {
      pending: "processing", processing: "shipped", shipped: "delivered", delivered: "delivered",
    };
    setSalesOrders((prev) => prev.map((o) => o.id === id ? { ...o, status: next[o.status] } : o));
  }

  function addProduct() {
    if (!newProd.name || !newProd.sku) return;
    setProducts((prev) => [{
      id: Date.now(), name: newProd.name, sku: newProd.sku,
      stock: parseInt(newProd.stock) || 0, reorder: parseInt(newProd.reorder) || 5,
      category: newProd.category || "General", cost: parseFloat(newProd.cost) || 0, price: parseFloat(newProd.price) || 0,
    }, ...prev]);
    setNewProd({ name: "", sku: "", stock: "", reorder: "", category: "", cost: "", price: "" });
    setShowAddProduct(false);
  }

  function addSalesOrder() {
    if (!newSO.customer || !newSO.total) return;
    setSalesOrders((prev) => [{
      id: `SO-${String(prev.length + 1).padStart(3, "0")}`,
      customer: newSO.customer, items: newSO.items || "—",
      total: parseFloat(newSO.total) || 0, status: "pending", date: "Mar 30",
    }, ...prev]);
    setNewSO({ customer: "", items: "", total: "" });
    setShowAddSO(false);
  }

  function addSupplier() {
    if (!newSup.name) return;
    setSuppliers((prev) => [{
      id: `sup-${Date.now()}`, name: newSup.name, category: newSup.category || "General",
      lead_time: parseInt(newSup.lead_time) || 7, rating: Math.min(5, Math.max(1, parseInt(newSup.rating) || 3)),
    }, ...prev]);
    setNewSup({ name: "", category: "", lead_time: "", rating: "" });
    setShowAddSupplier(false);
  }

  const totalInventoryValue = products.reduce((s, p) => s + p.stock * p.cost, 0);
  const lowStockCount       = products.filter((p) => p.stock <= p.reorder).length;
  const pendingPOs          = purchaseOrders.filter((o) => o.status === "pending").length;
  const totalSalesRevenue   = salesOrders.reduce((s, o) => s + o.total, 0);

  const maxRevenue = Math.max(...MONTHLY_REVENUE);

  const TAB_LABELS: Record<Tab, string> = {
    "inventory": "Inventory", "purchase-orders": "Purchase Orders",
    "sales-orders": "Sales Orders", "suppliers": "Suppliers", "dashboard": "Dashboard",
  };

  return (
    <div className="flex flex-col border border-bg-border bg-bg-card overflow-hidden" style={{ minHeight: 500 }}>
      {/* KPI bar */}
      <div className="grid grid-cols-4 border-b border-bg-border">
        {[
          { label: "Inventory Value", value: `$${totalInventoryValue.toLocaleString()}`,     color: "#60a5fa" },
          { label: "Low Stock",       value: `${lowStockCount} items`,                        color: lowStockCount > 0 ? "#f59e0b" : "#34d399" },
          { label: "Pending POs",     value: `${pendingPOs}`,                                 color: pendingPOs > 0 ? "#f59e0b" : "#34d399" },
          { label: "Sales Revenue",   value: `$${totalSalesRevenue.toLocaleString()}`,        color: "#a855f7" },
        ].map(({ label, value, color }) => (
          <div key={label} className="flex flex-col gap-0.5 px-3 py-2.5 border-r border-bg-border last:border-r-0">
            <span className="font-mono text-[8px] text-text-muted tracking-widest uppercase">{label}</span>
            <span className="font-mono text-sm font-black tabular-nums" style={{ color }}>{value}</span>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-bg-border overflow-x-auto">
        {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 px-3 py-2.5 font-mono text-[9px] tracking-widest uppercase transition-colors border-r border-bg-border last:border-r-0 ${
              tab === t ? "text-cyan-primary bg-bg-surface" : "text-text-muted hover:text-text-secondary"
            }`}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
        {tab === "inventory" && (
          <button onClick={() => setShowAddProduct(!showAddProduct)}
            className="shrink-0 px-4 py-2.5 font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-cyan-primary transition-colors border-l border-bg-border">
            + Product
          </button>
        )}
        {tab === "sales-orders" && (
          <button onClick={() => setShowAddSO(!showAddSO)}
            className="shrink-0 px-4 py-2.5 font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-cyan-primary transition-colors border-l border-bg-border">
            + Order
          </button>
        )}
        {tab === "suppliers" && (
          <button onClick={() => setShowAddSupplier(!showAddSupplier)}
            className="shrink-0 px-4 py-2.5 font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-cyan-primary transition-colors border-l border-bg-border">
            + Supplier
          </button>
        )}
      </div>

      {/* Alerts */}
      {alerts.map((a, i) => (
        <div key={a + i} className="px-4 py-2 bg-amber-400/8 border-b border-amber-400/30 font-mono text-[9px] text-amber-400 tracking-wide">
          ⚠ {a}
        </div>
      ))}

      {/* Add product form */}
      {showAddProduct && (
        <div className="border-b border-cyan-primary/20 bg-cyan-primary/5 px-4 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-4 gap-2">
            {([["name","Name *"],["sku","SKU *"],["stock","Stock"],["reorder","Min Stock"],["category","Category"],["cost","Cost $"],["price","Price $"]] as [keyof typeof newProd, string][]).map(([k, lbl]) => (
              <input key={k} placeholder={lbl} value={newProd[k]}
                onChange={(e) => setNewProd((p) => ({ ...p, [k]: e.target.value }))}
                className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60 transition-colors"
              />
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={addProduct} className="px-4 py-1.5 bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors">Add</button>
            <button onClick={() => setShowAddProduct(false)} className="px-4 py-1.5 border border-bg-border text-text-muted font-mono text-[9px] tracking-widest uppercase hover:border-text-muted transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Add sales order form */}
      {showAddSO && (
        <div className="border-b border-cyan-primary/20 bg-cyan-primary/5 px-4 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <input placeholder="Customer Name *" value={newSO.customer}
              onChange={(e) => setNewSO((p) => ({ ...p, customer: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <input placeholder="Items description" value={newSO.items}
              onChange={(e) => setNewSO((p) => ({ ...p, items: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <input placeholder="Total $" value={newSO.total}
              onChange={(e) => setNewSO((p) => ({ ...p, total: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={addSalesOrder} className="px-4 py-1.5 bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors">Add</button>
            <button onClick={() => setShowAddSO(false)} className="px-4 py-1.5 border border-bg-border text-text-muted font-mono text-[9px] tracking-widest uppercase hover:border-text-muted transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Add supplier form */}
      {showAddSupplier && (
        <div className="border-b border-cyan-primary/20 bg-cyan-primary/5 px-4 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-4 gap-2">
            <input placeholder="Supplier Name *" value={newSup.name}
              onChange={(e) => setNewSup((p) => ({ ...p, name: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <input placeholder="Category" value={newSup.category}
              onChange={(e) => setNewSup((p) => ({ ...p, category: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <input placeholder="Lead time (days)" value={newSup.lead_time}
              onChange={(e) => setNewSup((p) => ({ ...p, lead_time: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <input placeholder="Rating (1–5)" value={newSup.rating}
              onChange={(e) => setNewSup((p) => ({ ...p, rating: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={addSupplier} className="px-4 py-1.5 bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors">Add</button>
            <button onClick={() => setShowAddSupplier(false)} className="px-4 py-1.5 border border-bg-border text-text-muted font-mono text-[9px] tracking-widest uppercase hover:border-text-muted transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Inventory tab */}
      {tab === "inventory" && (
        <div className="flex-1 overflow-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-bg-border">
                {["Product", "SKU", "Category", "Stock", "Margin", "Actions"].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 font-mono text-[9px] text-text-muted tracking-widest uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const isLow  = p.stock <= p.reorder;
                const margin = p.cost > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
                const marginColor = margin > 50 ? "#34d399" : margin > 30 ? "#facc15" : "#ef4444";
                return (
                  <tr key={p.id} className="border-b border-bg-border/40 hover:bg-bg-surface/40 transition-colors">
                    <td className="px-4 py-2.5">
                      <span className="font-body text-xs text-text-primary">{p.name}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-text-muted">{p.sku}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-[8px] px-1.5 py-0.5 border border-bg-border text-text-muted">{p.category}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-xs font-bold tabular-nums" style={{ color: isLow ? "#f59e0b" : "#e2e8f0" }}>{p.stock}</span>
                      <span className="font-mono text-[9px] text-text-muted ml-1">/ {p.reorder}</span>
                      {isLow && <span className="ml-2 font-mono text-[8px] text-amber-400">LOW</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-[9px] px-1.5 py-0.5 font-bold" style={{ color: marginColor, background: `${marginColor}18`, border: `1px solid ${marginColor}40` }}>
                        {margin}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <input type="number" min="1" max={p.stock} value={orderQty[p.id] ?? 1}
                          onChange={(e) => setOrderQty((q) => ({ ...q, [p.id]: parseInt(e.target.value) || 1 }))}
                          className="w-12 bg-bg-surface border border-bg-border px-2 py-1 font-mono text-xs text-text-primary text-center outline-none focus:border-cyan-primary/60"
                        />
                        <button onClick={() => ship(p.id)} disabled={p.stock === 0}
                          className="px-2 py-1 bg-cyan-primary/10 border border-cyan-primary/30 text-cyan-primary font-mono text-[8px] tracking-widest uppercase hover:bg-cyan-primary/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                          Ship
                        </button>
                        <button onClick={() => restock(p.id)}
                          className="px-2 py-1 bg-emerald-400/10 border border-emerald-400/30 text-emerald-400 font-mono text-[8px] tracking-widest uppercase hover:bg-emerald-400/20 transition-colors">
                          +20
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Purchase Orders tab */}
      {tab === "purchase-orders" && (
        <div className="flex-1 overflow-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-bg-border">
                {["PO Number", "Supplier", "Item", "Qty", "Total", "Date", "Status", "Action"].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 font-mono text-[9px] text-text-muted tracking-widest uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {purchaseOrders.map((o) => (
                <tr key={o.id} className="border-b border-bg-border/40 hover:bg-bg-surface/40 transition-colors">
                  <td className="px-4 py-2.5 font-mono text-[10px] text-cyan-primary">{o.id}</td>
                  <td className="px-4 py-2.5 font-body text-xs text-text-primary">{o.supplier}</td>
                  <td className="px-4 py-2.5 font-body text-xs text-text-secondary">{o.item}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-text-muted tabular-nums">{o.qty}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-text-primary tabular-nums">${o.total.toLocaleString()}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-text-muted">{o.date}</td>
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-1.5 font-mono text-[9px]">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: PO_STATUS_COLORS[o.status] }} />
                      <span style={{ color: PO_STATUS_COLORS[o.status] }}>{o.status.toUpperCase()}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {o.status === "pending" && (
                      <button onClick={() => approvePO(o.id)}
                        className="font-mono text-[8px] px-2.5 py-1 border border-blue-500/40 text-blue-400 hover:bg-blue-500/10 transition-colors tracking-widest uppercase">
                        Approve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Sales Orders tab */}
      {tab === "sales-orders" && (
        <div className="flex-1 overflow-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-bg-border">
                {["Order#", "Customer", "Items", "Total", "Date", "Status", "Action"].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 font-mono text-[9px] text-text-muted tracking-widest uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {salesOrders.map((o) => (
                <tr key={o.id} className="border-b border-bg-border/40 hover:bg-bg-surface/40 transition-colors">
                  <td className="px-4 py-2.5 font-mono text-[10px] text-cyan-primary">{o.id}</td>
                  <td className="px-4 py-2.5 font-body text-xs text-text-primary whitespace-nowrap">{o.customer}</td>
                  <td className="px-4 py-2.5 font-body text-[10px] text-text-muted max-w-[200px] truncate">{o.items}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-text-primary tabular-nums whitespace-nowrap">${o.total.toLocaleString()}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-text-muted">{o.date}</td>
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-1.5 font-mono text-[9px]">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: SO_STATUS_COLORS[o.status] }} />
                      <span style={{ color: SO_STATUS_COLORS[o.status] }}>{o.status.toUpperCase()}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {o.status !== "delivered" && (
                      <button onClick={() => advanceSO(o.id)}
                        className="font-mono text-[8px] px-2.5 py-1 border border-purple-500/40 text-purple-400 hover:bg-purple-500/10 transition-colors tracking-widest uppercase">
                        Advance
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Suppliers tab */}
      {tab === "suppliers" && (
        <div className="flex-1 overflow-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-bg-border">
                {["Supplier", "Category", "Lead Time", "Rating"].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 font-mono text-[9px] text-text-muted tracking-widest uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id} className="border-b border-bg-border/40 hover:bg-bg-surface/40 transition-colors">
                  <td className="px-4 py-2.5 font-body text-xs text-text-primary">{s.name}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-mono text-[8px] px-1.5 py-0.5 border border-bg-border text-text-muted">{s.category}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-text-secondary">{s.lead_time} days</td>
                  <td className="px-4 py-2.5">
                    <span className="font-mono text-[11px]" style={{ color: s.rating >= 4 ? "#34d399" : s.rating >= 3 ? "#facc15" : "#ef4444" }}>
                      {"★".repeat(s.rating)}{"☆".repeat(5 - s.rating)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Dashboard tab */}
      {tab === "dashboard" && (
        <div className="flex-1 p-4 flex flex-col gap-4 overflow-auto">
          {/* Monthly revenue bar chart */}
          <div className="p-4 border border-bg-border bg-bg-surface flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Monthly Revenue (12 months)</span>
              <span className="font-mono text-xs text-cyan-primary font-bold">${(MONTHLY_REVENUE[11] / 1000).toFixed(1)}K this month</span>
            </div>
            <div className="flex items-end gap-1 h-20">
              {MONTHLY_REVENUE.map((val, i) => {
                const pct = (val / maxRevenue) * 100;
                const isLatest = i === MONTHLY_REVENUE.length - 1;
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full rounded-sm" style={{ height: `${pct}%`, background: isLatest ? "#00d4d0" : "#00d4d040", minHeight: 2 }} />
                    <span className="font-mono text-[7px] text-text-muted">{MONTH_LABELS[i]}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Top 3 selling products */}
            <div className="p-4 border border-bg-border bg-bg-surface flex flex-col gap-3">
              <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Top Selling Products</span>
              {[
                { name: "Office Chair Pro",   units: 142, revenue: 39760, color: "#00d4d0" },
                { name: "Wireless Keyboard",  units: 98,  revenue: 9310,  color: "#a855f7" },
                { name: "Laptop Cooling Pad", units: 76,  revenue: 3420,  color: "#60a5fa" },
              ].map((p, i) => (
                <div key={p.name} className="flex items-center gap-2">
                  <span className="font-mono text-[9px] text-text-muted w-3">{i + 1}</span>
                  <div className="flex-1 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-body text-[10px] text-text-primary">{p.name}</span>
                      <span className="font-mono text-[9px]" style={{ color: p.color }}>{p.units} units</span>
                    </div>
                    <div className="h-1 bg-bg-card rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${(p.units / 142) * 100}%`, background: p.color }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Stock health summary */}
            <div className="p-4 border border-bg-border bg-bg-surface flex flex-col gap-3">
              <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Stock Health</span>
              {[
                { label: "Healthy",    count: products.filter((p) => p.stock > p.reorder * 2).length,              color: "#34d399" },
                { label: "Watch",      count: products.filter((p) => p.stock > p.reorder && p.stock <= p.reorder * 2).length, color: "#facc15" },
                { label: "Low Stock",  count: products.filter((p) => p.stock <= p.reorder && p.stock > 0).length,  color: "#f59e0b" },
                { label: "Out of Stock", count: products.filter((p) => p.stock === 0).length,                       color: "#ef4444" },
              ].map((s) => (
                <div key={s.label} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-mono text-[9px]">
                    <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                    <span style={{ color: s.color }}>{s.label}</span>
                  </span>
                  <span className="font-mono text-sm font-black tabular-nums" style={{ color: s.color }}>{s.count}</span>
                </div>
              ))}
              <div className="mt-1 h-2 rounded-full overflow-hidden flex">
                {(() => {
                  const healthy  = products.filter((p) => p.stock > p.reorder * 2).length;
                  const watch    = products.filter((p) => p.stock > p.reorder && p.stock <= p.reorder * 2).length;
                  const low      = products.filter((p) => p.stock <= p.reorder && p.stock > 0).length;
                  const out      = products.filter((p) => p.stock === 0).length;
                  const total    = products.length || 1;
                  return [
                    { pct: (healthy / total) * 100, color: "#34d399" },
                    { pct: (watch / total) * 100,   color: "#facc15" },
                    { pct: (low / total) * 100,     color: "#f59e0b" },
                    { pct: (out / total) * 100,     color: "#ef4444" },
                  ].map((seg, i) => (
                    <div key={i} style={{ width: `${seg.pct}%`, background: seg.color }} />
                  ));
                })()}
              </div>
            </div>
          </div>

          {/* Category value breakdown */}
          <div className="p-4 border border-bg-border bg-bg-surface flex flex-col gap-3">
            <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Inventory Value by Category</span>
            {["Furniture", "Electronics", "Stationery"].map((cat) => {
              const catValue = products.filter((p) => p.category === cat).reduce((s, p) => s + p.stock * p.cost, 0);
              const maxVal   = 10000;
              return (
                <div key={cat} className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="font-mono text-[9px] text-text-secondary">{cat}</span>
                    <span className="font-mono text-[9px] text-text-muted tabular-nums">${catValue.toLocaleString()}</span>
                  </div>
                  <div className="h-1.5 bg-bg-card rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-cyan-primary" style={{ width: `${Math.min((catValue / maxVal) * 100, 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="px-4 py-2 border-t border-bg-border bg-bg-surface">
        <p className="font-mono text-[9px] text-text-muted tracking-widest uppercase">
          {tab === "inventory"       ? "SHIP ITEMS · RESTOCK · TRACK MARGINS & STOCK LEVELS"
          : tab === "purchase-orders" ? "APPROVE PURCHASE ORDERS · TRACK SUPPLIER DELIVERIES"
          : tab === "sales-orders"    ? "MANAGE CUSTOMER ORDERS · ADVANCE STATUS THROUGH FULFILLMENT"
          : tab === "suppliers"       ? "SUPPLIER DIRECTORY · LEAD TIMES & RATINGS"
          :                            "REVENUE TRENDS · TOP PRODUCTS · STOCK HEALTH OVERVIEW"}
        </p>
      </div>
    </div>
  );
}
