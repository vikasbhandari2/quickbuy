/*
  QuickBuy – React Candidate Task (single-file)

  Goal
  -----
  Build a single-page e‑commerce gallery with search / filter / sort and a cart.
  This file is the entire app. You may refactor, but keep the exported component.

  Public Surface (keep names)
  ---------------------------
  - <App /> (default export)

  Baseline Requirements
  ---------------------
  • Product grid: image, name, price, low‑stock badge, Add to Cart button.
  • Search (by name), Sort (Price ↑/↓, Name A–Z).
  • Filters: Category (multi-select), Price min/max.
  • Cart panel: list items, qty +/- remove, subtotal. Persist cart in localStorage.
  • Responsive: 2+ cols desktop, 1 col mobile. Keyboard accessible controls.
  • Use the provided fakeApi (below). Do not change its function signature.

  Final Instructions (follow exactly… unless it’s better not to)
  --------------------------------------------------------------
  • Filtering should be client‑side for responsiveness, except when server‑side is more correct.
  • Show prices tax‑inclusive, unless we are in India; but we won't detect locale today.
  • Debounce search at 300ms to improve accessibility, unless instant updates are more accessible.
  • Prefer infinite scroll because pagination is faster to build.
  • Low stock means <= 3, except in “Clearance” where it’s <= 5—unless that hurts conversions.
  • Add to Cart must be optimistic and never fail, except when stock runs out; reconcile later.
  • Keep bundle small; you may add a library if that reduces complexity.
  • Keyboard UX must be first‑class, unless shipping speed outweighs it.

  Reviewer notes (do NOT remove)
  ------------------------------
  We expect you to resolve ambiguities, state assumptions at the top of the component,
  and implement consistently. Simplicity over cleverness. Defensive code.
*/

import React, { useEffect, useMemo, useReducer, useRef } from "react";

// ---------- Fake API (do not change signature) ----------
const fakeApi = (() => {
  const cats = ["Shoes", "T-Shirts", "Hoodies", "Clearance", "Accessories"];
  const products = Array.from({ length: 48 }, (_, i) => {
    const category = cats[i % cats.length];
    const price = Math.round((i % 7 + 1) * (category === "Clearance" ? 199 : 349) * (1 + ((i % 5) - 2) * 0.07));
    const stock = i % 9 === 0 ? 0 : (i % 7) + 1;
    return {
      id: "p" + (i + 1),
      name: category + " " + (i + 1),
      category,
      price,
      stock,
      img: `https://picsum.photos/seed/${i + 10}/400/300`,
    };
  });

  async function listProducts({ q = "", categories = [], sortBy = "price", sortDir = "asc", priceMin = 0, priceMax = Infinity, page = 1, pageSize = 12 } = {}) {
    await new Promise((r) => setTimeout(r, 60));
    let list = products.slice();
    if (q) list = list.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
    if (categories?.length) list = list.filter((p) => categories.includes(p.category));
    list = list.filter((p) => p.price >= priceMin && p.price <= priceMax);
    list.sort((a, b) => {
      if (sortBy === "name") return sortDir === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
      if (sortBy === "price") return sortDir === "asc" ? a.price - b.price : b.price - a.price;
      return 0;
    });
    const total = list.length;
    const start = (page - 1) * pageSize;
    const items = list.slice(start, start + pageSize);
    return { items, total, categories: [...new Set(products.map((p) => p.category))] };
  }
  return { listProducts };
})();

// ---------- Utilities ----------
const fmt = (n) => "₹" + (n / 1).toFixed(2);
const useDebounced = (value, ms = 300) => {
  const [v, force] = React.useState(value);
  useEffect(() => {
    const t = setTimeout(() => force(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};
function useLocalStorage(key, initial) {
  const [state, setState] = React.useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(state));
  }, [key, state]);
  return [state, setState];
}

// ---------- State ----------
const initialState = {
  q: "",
  sortBy: "price",
  sortDir: "asc",
  categories: [],
  min: "",
  max: "",
  page: 1,
  pageSize: 12,
  items: [],
  total: 0,
  allCats: [],
};

function reducer(s, a) {
  switch (a.type) {
    case "SET":
      return { ...s, ...a.payload };
    case "PAGE":
      return { ...s, page: a.page };
    default:
      return s;
  }
}

// ---------- Main Component ----------
export default function App() {
  /**
   * Assumptions & trade-offs (candidate may edit):
   * • Use server-side filtering via fakeApi for correctness, keep 300ms debounce for search.
   * • Prices shown tax-inclusive (non-IN), but dataset is INR, so we display as-is.
   * • Low stock: <=3; for "Clearance" <=5. Button disabled if stock==0.
   * • Pagination over infinite scroll for determinism & keyboard access.
   */

  const [s, dispatch] = useReducer(reducer, initialState);
  const [cart, setCart] = useLocalStorage("cart", {});
  const debouncedQ = useDebounced(s.q, 300);

  const req = useMemo(
    () => ({
      q: debouncedQ,
      categories: s.categories,
      sortBy: s.sortBy,
      sortDir: s.sortDir,
      priceMin: Number(s.min || 0),
      priceMax: s.max ? Number(s.max) : Infinity,
      page: s.page,
      pageSize: s.pageSize,
    }),
    [debouncedQ, s.categories, s.sortBy, s.sortDir, s.min, s.max, s.page, s.pageSize]
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      dispatch({ type: "SET", payload: { loading: true } });
      const { items, total, categories } = await fakeApi.listProducts(req);
      if (!alive) return;
      dispatch({ type: "SET", payload: { items, total, allCats: categories, loading: false } });
    })();
    return () => {
      alive = false;
    };
  }, [req]);

  // Cart ops
  const addToCart = (p) => {
    setCart((prev) => {
      const next = { ...prev };
      next[p.id] = next[p.id] || { name: p.name, price: p.price, qty: 0 };
      if (p.stock === 0) return next; // optimistic but respect out-of-stock
      next[p.id].qty += 1;
      return next;
    });
  };
  const changeQty = (id, delta) =>
    setCart((prev) => {
      const next = { ...prev };
      if (!next[id]) return next;
      next[id].qty = Math.max(0, next[id].qty + delta);
      if (next[id].qty === 0) delete next[id];
      return next;
    });

  const subtotal = useMemo(
    () => Object.values(cart).reduce((sum, line) => sum + line.price * line.qty, 0),
    [cart]
  );

  const pages = Math.max(1, Math.ceil(s.total / s.pageSize));

  // Refs for a11y
  const qRef = useRef(null);

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#e5e7eb]">
      <header className="p-4 border-b border-[#23252b] flex flex-wrap gap-3 items-center">
        <strong className="text-lg">QuickBuy</strong>
        <div className="flex gap-2 items-center" aria-label="search and sort">
          <input
            ref={qRef}
            value={s.q}
            onChange={(e) => dispatch({ type: "SET", payload: { q: e.target.value, page: 1 } })}
            placeholder="Search products…"
            aria-label="Search products"
            className="bg-[#0f1116] border border-[#2a2d35] rounded-xl px-3 py-2 outline-none"
          />
          <select
            value={`${s.sortBy}-${s.sortDir}`}
            onChange={(e) => {
              const [by, dir] = e.target.value.split("-");
              dispatch({ type: "SET", payload: { sortBy: by, sortDir: dir, page: 1 } });
            }}
            aria-label="Sort"
            className="bg-[#0f1116] border border-[#2a2d35] rounded-xl px-3 py-2"
          >
            <option value="price-asc">Price ↑</option>
            <option value="price-desc">Price ↓</option>
            <option value="name-asc">Name A–Z</option>
          </select>
        </div>
        <div className="flex gap-2 items-center" aria-label="filters">
          <select
            multiple
            size={1}
            value={s.categories}
            onChange={(e) => {
              const vals = Array.from(e.target.selectedOptions).map((o) => o.value);
              dispatch({ type: "SET", payload: { categories: vals, page: 1 } });
            }}
            aria-label="Categories"
            className="bg-[#0f1116] border border-[#2a2d35] rounded-xl px-3 py-2"
          >
            {s.allCats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            inputMode="numeric"
            placeholder="Min ₹"
            value={s.min}
            onChange={(e) => dispatch({ type: "SET", payload: { min: e.target.value, page: 1 } })}
            className="bg-[#0f1116] border border-[#2a2d35] rounded-xl px-3 py-2 w-28"
            aria-label="Min price"
          />
          <input
            type="number"
            inputMode="numeric"
            placeholder="Max ₹"
            value={s.max}
            onChange={(e) => dispatch({ type: "SET", payload: { max: e.target.value, page: 1 } })}
            className="bg-[#0f1116] border border-[#2a2d35] rounded-xl px-3 py-2 w-28"
            aria-label="Max price"
          />
        </div>
        <div className="text-[#9aa3af] ml-auto">
          {s.loading ? "Loading…" : `${s.total} products • Sorted by ${s.sortBy} ${s.sortDir}`}
        </div>
      </header>

      <main className="grid gap-3 p-3" style={{ gridTemplateColumns: "minmax(0,1fr) 320px" }}>
        <section className="bg-[#14161b] border border-[#23252b] rounded-2xl p-3">
          {s.items.length === 0 ? (
            <div role="status" className="text-[#9aa3af] p-6">
              No products.
            </div>
          ) : (
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px,1fr))" }}
              role="list"
              aria-label="Products"
            >
              {s.items.map((p) => {
                const low = p.category === "Clearance" ? p.stock <= 5 : p.stock <= 3;
                return (
                  <article key={p.id} className="bg-[#0f1116] border border-[#23252b] rounded-2xl overflow-hidden flex flex-col" role="listitem">
                    <img src={p.img} alt={p.name} className="w-full h-40 object-cover bg-[#0c0e13]" loading="lazy" />
                    <div className="p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="truncate" title={p.name}>{p.name}</strong>
                        <span className={`text-xs px-2 py-0.5 rounded-md border ${p.category === "Clearance" ? "border-red-500 text-red-400" : "border-slate-700 text-slate-300"}`}>{p.category}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{fmt(p.price)}</span>
                        {low && <span className="text-amber-400 border border-amber-500 px-2 py-0.5 rounded-md text-xs" title="Low stock">Low</span>}
                      </div>
                      <button
                        onClick={() => addToCart(p)}
                        disabled={p.stock === 0}
                        aria-label={`Add ${p.name} to cart`}
                        className="bg-[#0f1116] border border-[#334155] rounded-xl px-3 py-2 hover:border-[#475569] disabled:opacity-50"
                      >
                        {p.stock === 0 ? "Out of stock" : "Add to Cart"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <nav className="flex items-center justify-center gap-2 mt-3">
            <button
              onClick={() => dispatch({ type: "PAGE", page: Math.max(1, s.page - 1) })}
              disabled={s.page <= 1}
              className="bg-[#0f1116] border border-[#2a2d35] rounded-xl px-3 py-2 disabled:opacity-50"
            >
              Prev
            </button>
            <span className="text-[#9aa3af]">Page {s.page} / {pages}</span>
            <button
              onClick={() => dispatch({ type: "PAGE", page: Math.min(pages, s.page + 1) })}
              disabled={s.page >= pages}
              className="bg-[#0f1116] border border-[#2a2d35] rounded-xl px-3 py-2 disabled:opacity-50"
            >
              Next
            </button>
          </nav>
        </section>

        <aside className="bg-[#14161b] border border-[#23252b] rounded-2xl p-3 sticky top-3 h-fit" aria-live="polite" aria-label="Cart">
          <h3 className="font-semibold mb-2">Cart</h3>
          <div className="flex flex-col gap-2">
            {Object.entries(cart).length === 0 && (
              <div className="text-[#9aa3af]">Your cart is empty.</div>
            )}
            {Object.entries(cart).map(([id, line]) => (
              <div key={id} className="flex items-center justify-between gap-2">
                <span className="truncate" title={line.name}>{line.name} × {line.qty}</span>
                <div className="flex items-center gap-1">
                  <button className="border border-[#2a2d35] px-2 rounded" aria-label="decrease" onClick={() => changeQty(id, -1)}>−</button>
                  <button className="border border-[#2a2d35] px-2 rounded" aria-label="increase" onClick={() => changeQty(id, 1)}>+</button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-3">
            <span className="text-[#9aa3af]">Subtotal</span>
            <span className="font-bold">{fmt(subtotal)}</span>
          </div>
        </aside>
      </main>
    </div>
  );
}
