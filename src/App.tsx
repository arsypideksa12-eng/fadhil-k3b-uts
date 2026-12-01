import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowRight,
  Check,
  Search,
  ShoppingBag,
  Plus,
  User as UserIcon,
  LogIn,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  signInWithGoogle,
} from './firebase';
import {
  HERO_ATELIER_IMAGE,
  INITIAL_CATALOG_PRODUCTS,
} from './data/initialCatalog';
import {
  formatIDR,
  PRODUCT_CATEGORIES,
  sanitizeString,
  type CartItem,
  type Customer,
  type Order,
  type Product,
  type ProductCategory,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProductVisual } from './components/ProductVisual';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { MyOrdersView } from './components/MyOrdersView';
import { AdminPanel } from './components/AdminPanel';

type ActiveView = 'storefront' | 'orders' | 'admin';

const GUEST_CART_KEY = 'karsa_living_guest_cart_v1';

function StoreApp() {
  const [activeView, setActiveView] = useState<ActiveView>('storefront');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Real-time Firestore state
  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [customerProfile, setCustomerProfile] = useState<Customer | null>(null);
  const [firestoreCart, setFirestoreCart] = useState<CartItem[]>([]);
  const [guestCart, setGuestCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Storefront UI state
  const [selectedCategory, setSelectedCategory] = useState<'all' | ProductCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const autoSeededRef = useRef(false);

  // 1. Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        if (nextUser.email === PRIMARY_ADMIN_EMAIL) {
          setIsAdmin(true);
        } else {
          try {
            const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
            setIsAdmin(adminDoc.exists());
          } catch {
            setIsAdmin(false);
          }
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // 2. Real-time Products Catalog Listener (Single Source of Truth across all devices)
  useEffect(() => {
    const q = query(collection(db, 'products'), orderBy('sku', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Product[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        setDbProducts(list);
        setProductsLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );
    return () => unsub();
  }, []);

  // Seed helper for 12 initial furniture products
  const seedInitialCatalog = useCallback(async () => {
    const batch = writeBatch(db);
    for (const item of INITIAL_CATALOG_PRODUCTS) {
      batch.set(
        doc(db, 'products', item.id),
        {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  }, []);

  // Auto-seed into Firestore on first admin login if collection is empty
  useEffect(() => {
    if (
      authReady &&
      isAdmin &&
      productsLoaded &&
      dbProducts.length === 0 &&
      !autoSeededRef.current
    ) {
      autoSeededRef.current = true;
      void seedInitialCatalog();
    }
  }, [authReady, isAdmin, productsLoaded, dbProducts.length, seedInitialCatalog]);

  // 3. Authenticated User Listeners: Customer Profile, Real-Time Cart, and Order History
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setCustomerProfile(null);
      setFirestoreCart([]);
      setMyOrders([]);
      return;
    }

    const unsubCustomer = onSnapshot(
      doc(db, 'customers', user.uid),
      (snap) => {
        setCustomerProfile(snap.exists() ? (snap.data() as Customer) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `customers/${user.uid}`)
    );

    const unsubCart = onSnapshot(
      collection(db, 'carts', user.uid, 'items'),
      (snap) => {
        const list: CartItem[] = snap.docs.map((d) => d.data() as CartItem);
        setFirestoreCart(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `carts/${user.uid}/items`)
    );

    setLoadingOrders(true);
    const ordersQ = query(
      collection(db, 'orders'),
      where('customerId', '==', user.uid)
    );
    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        const list: Order[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
            ? (a.createdAt as { toMillis: () => number }).toMillis()
            : 0;
          const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
            ? (b.createdAt as { toMillis: () => number }).toMillis()
            : 0;
          return tb - ta;
        });
        setMyOrders(list);
        setLoadingOrders(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    return () => {
      unsubCustomer();
      unsubCart();
      unsubOrders();
    };
  }, [authReady, user]);

  // Persist guest cart in localStorage & merge into Firestore upon sign-in
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(guestCart));
    } catch {
      // ignore storage errors
    }
  }, [guestCart]);

  const isCatalogSynced = dbProducts.length > 0;

  useEffect(() => {
    if (
      authReady &&
      user &&
      user.emailVerified &&
      isCatalogSynced &&
      guestCart.length > 0
    ) {
      const mergeGuestCart = async () => {
        const batch = writeBatch(db);
        for (const item of guestCart) {
          const liveProd = dbProducts.find((p) => p.id === item.productId);
          if (!liveProd || liveProd.stock <= 0) continue;
          const existing = firestoreCart.find((f) => f.productId === item.productId);
          const nextQty = Math.min(
            liveProd.stock,
            (existing ? existing.quantity : 0) + item.quantity
          );
          batch.set(doc(db, 'carts', user.uid, 'items', item.productId), {
            productId: liveProd.id,
            name: sanitizeString(liveProd.name, 100),
            category: liveProd.category,
            price: liveProd.price,
            quantity: nextQty,
            imageUrl: liveProd.imageUrl,
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
          setGuestCart([]);
          localStorage.removeItem(GUEST_CART_KEY);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `carts/${user.uid}/items`);
        }
      };
      void mergeGuestCart();
    }
  }, [authReady, user, isCatalogSynced, guestCart, dbProducts, firestoreCart]);

  // Unified catalog list (live Firestore once synced; preview fallback only before initial DB seed)
  const catalogProducts: Product[] = useMemo(() => {
    if (dbProducts.length > 0) {
      return dbProducts;
    }
    return INITIAL_CATALOG_PRODUCTS.map((p) => ({
      ...p,
      createdAt: null,
      updatedAt: null,
    }));
  }, [dbProducts]);

  const activeStoreProducts = useMemo(() => {
    return catalogProducts.filter((p) => p.active !== false);
  }, [catalogProducts]);

  const filteredStoreProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStoreProducts.filter((p) => {
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.material.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [activeStoreProducts, selectedCategory, searchQuery]);

  const activeCart = user && user.emailVerified ? firestoreCart : guestCart;
  const cartItemCount = activeCart.reduce((s, item) => s + item.quantity, 0);

  const showToast = (msg: string) => {
    setAddedToast(msg);
    setTimeout(() => {
      setAddedToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  // Cart Actions (Real-time Firestore when signed in)
  const handleAddToCart = async (product: Product, quantity = 1) => {
    if (product.stock <= 0 || !isCatalogSynced) return;

    if (user && user.emailVerified) {
      const existing = firestoreCart.find((i) => i.productId === product.id);
      const nextQty = Math.min(product.stock, (existing?.quantity || 0) + quantity);
      try {
        await setDoc(doc(db, 'carts', user.uid, 'items', product.id), {
          productId: product.id,
          name: sanitizeString(product.name, 100),
          category: product.category,
          price: product.price,
          quantity: nextQty,
          imageUrl: product.imageUrl,
          updatedAt: serverTimestamp(),
        });
        showToast(`${product.name} ditambahkan ke keranjang`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `carts/${user.uid}/items/${product.id}`);
      }
    } else {
      setGuestCart((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        if (existing) {
          return prev.map((i) =>
            i.productId === product.id
              ? { ...i, quantity: Math.min(product.stock, i.quantity + quantity) }
              : i
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            category: product.category,
            price: product.price,
            quantity: Math.min(product.stock, quantity),
            imageUrl: product.imageUrl,
          },
        ];
      });
      showToast(`${product.name} ditambahkan ke keranjang`);
    }
  };

  const handleUpdateCartQty = async (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      await handleRemoveCartItem(productId);
      return;
    }
    const liveProd = catalogProducts.find((p) => p.id === productId);
    const boundedQty = liveProd ? Math.min(liveProd.stock, nextQty) : nextQty;

    if (user && user.emailVerified) {
      const existing = firestoreCart.find((i) => i.productId === productId);
      if (!existing) return;
      try {
        await setDoc(
          doc(db, 'carts', user.uid, 'items', productId),
          {
            ...existing,
            quantity: boundedQty,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `carts/${user.uid}/items/${productId}`);
      }
    } else {
      setGuestCart((prev) =>
        prev.map((i) => (i.productId === productId ? { ...i, quantity: boundedQty } : i))
      );
    }
  };

  const handleRemoveCartItem = async (productId: string) => {
    if (user && user.emailVerified) {
      try {
        await deleteDoc(doc(db, 'carts', user.uid, 'items', productId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `carts/${user.uid}/items/${productId}`);
      }
    } else {
      setGuestCart((prev) => prev.filter((i) => i.productId !== productId));
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF] text-[#1A1917]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#F6F4EF]/95 backdrop-blur-sm border-b border-[#E4DFD4]">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('storefront')}
            className="font-display text-xl font-semibold tracking-tight text-[#1A1917] whitespace-nowrap shrink-0 text-left"
          >
            Karsa Living
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A564F]">
            <button
              type="button"
              onClick={() => {
                setActiveView('storefront');
                setTimeout(() => {
                  document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1A1917] ${
                activeView === 'storefront' ? 'text-[#1A1917] underline underline-offset-8' : ''
              }`}
            >
              Koleksi
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('storefront');
                setTimeout(() => {
                  document.getElementById('tentang')?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#1A1917]"
            >
              Kualitas
            </button>
            <button
              type="button"
              onClick={() => setActiveView('orders')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1A1917] ${
                activeView === 'orders' ? 'text-[#1A1917] underline underline-offset-8' : ''
              }`}
            >
              Pesanan Saya
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1A1917] ${
                activeView === 'admin' ? 'text-[#1A1917] underline underline-offset-8' : ''
              }`}
            >
              Admin Panel
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg hover:bg-[#223029] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Keranjang</span>
              <span className="font-mono tabular-nums">({cartItemCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Secondary Navigation Strip (keeps mobile height <= 15% cap) */}
      <div className="md:hidden border-b border-[#E4DFD4] bg-white px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto text-xs font-medium text-[#5A564F]">
        <button
          type="button"
          onClick={() => setActiveView('storefront')}
          className={`px-2.5 py-1.5 rounded whitespace-nowrap shrink-0 ${
            activeView === 'storefront' ? 'bg-[#F6F4EF] text-[#1A1917]' : ''
          }`}
        >
          Koleksi
        </button>
        <button
          type="button"
          onClick={() => setActiveView('orders')}
          className={`px-2.5 py-1.5 rounded whitespace-nowrap shrink-0 ${
            activeView === 'orders' ? 'bg-[#F6F4EF] text-[#1A1917]' : ''
          }`}
        >
          Pesanan Saya
        </button>
        <button
          type="button"
          onClick={() => setActiveView('admin')}
          className={`px-2.5 py-1.5 rounded whitespace-nowrap shrink-0 ${
            activeView === 'admin' ? 'bg-[#F6F4EF] text-[#1A1917]' : ''
          }`}
        >
          Admin Panel
        </button>
      </div>

      {/* Main Content */}
      <main className="flex-1">
        {activeView === 'admin' ? (
          <AdminPanel
            user={user}
            isAdmin={isAdmin}
            products={catalogProducts}
            isCatalogSynced={isCatalogSynced}
            onSeedCatalog={seedInitialCatalog}
            onBackToStore={() => setActiveView('storefront')}
          />
        ) : activeView === 'orders' ? (
          <MyOrdersView user={user} orders={myOrders} loading={loadingOrders} />
        ) : (
          <>
            {/* Section 1: Editorial Storefront Hero (Balanced 2-Column Split) */}
            <section className="max-w-[1440px] mx-auto px-6 pt-8 pb-12">
              <div className="bg-white border border-[#E4DFD4] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-5 p-8 sm:p-12 flex flex-col justify-between space-y-8">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6A63]">
                      <span>Atelier Furnitur Jepara & Jakarta</span>
                      <span aria-hidden="true">·</span>
                      <span>12 Karya Terkurasi</span>
                      <span aria-hidden="true">·</span>
                      <span>3 Kategori</span>
                    </div>

                    <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-semibold text-[#1A1917] leading-[1.12] tracking-tight text-balance">
                      Furnitur Arsitektural untuk Ruang yang Tenang
                    </h1>

                    <p className="text-sm sm:text-base text-[#5A564F] leading-relaxed max-w-md">
                      Koleksi kayu jati solid, walnut, batu travertine, dan anyaman rotan alami. Terhubung langsung dengan stok gudang dan pelacakan pesanan secara real-time.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href="#katalog"
                        className="inline-flex items-center gap-2 px-5 py-3 bg-[#2C3E35] text-white text-sm font-medium rounded-lg hover:bg-[#223029] transition-colors whitespace-nowrap"
                      >
                        Jelajahi Koleksi
                        <ArrowRight className="w-4 h-4" />
                      </a>
                      {!user ? (
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          className="inline-flex items-center gap-2 px-4 py-3 border border-[#D8D2C6] text-sm font-medium text-[#1A1917] rounded-lg hover:bg-[#F6F4EF] transition-colors whitespace-nowrap"
                        >
                          <LogIn className="w-4 h-4" />
                          Masuk Akun
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveView('orders')}
                          className="inline-flex items-center gap-2 px-4 py-3 border border-[#D8D2C6] text-sm font-medium text-[#1A1917] rounded-lg hover:bg-[#F6F4EF] transition-colors whitespace-nowrap"
                        >
                          <UserIcon className="w-4 h-4" />
                          {user.displayName?.split(' ')[0] || 'Akun Saya'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 min-h-[300px] lg:min-h-[480px] bg-[#EFECE4]">
                  <img
                    src={HERO_ATELIER_IMAGE}
                    alt="Ruang tamu arsitektural Karsa Living dengan sofa bouclé dan kursi rotan jati"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Initial Cloud Sync Banner if DB has not been published yet */}
            {productsLoaded && !isCatalogSynced && (
              <div className="max-w-[1440px] mx-auto px-6 pb-6">
                <div className="bg-white border border-[#D8D2C6] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <p className="text-[#4A4742]">
                    Database cloud aktif. Pemilik toko dapat masuk ke{' '}
                    <button
                      type="button"
                      onClick={() => setActiveView('admin')}
                      className="font-semibold text-[#2C3E35] underline"
                    >
                      Admin Panel
                    </button>{' '}
                    untuk mempublikasikan 12 katalog produk awal ke Firestore agar siap transaksi real-time.
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void seedInitialCatalog()}
                      className="px-3.5 py-1.5 bg-[#2C3E35] text-white font-medium rounded-lg hover:bg-[#223029]"
                    >
                      Publikasikan Sekarang
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Section 2: 12-Product Marketplace Catalog with 3 Categories */}
            <section id="katalog" className="max-w-[1440px] mx-auto px-6 py-8 space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[#E4DFD4] pb-6">
                <div className="space-y-1.5">
                  <p className="text-xs text-[#6E6A63]">Katalog Terkurasi · Stok Real-Time</p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1917]">
                    Koleksi Pilihan ({filteredStoreProducts.length} Produk)
                  </h2>
                </div>

                {/* Category Segmented Filter + Search */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE5DC] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        selectedCategory === 'all'
                          ? 'bg-white text-[#1A1917] shadow-sm'
                          : 'text-[#5A564F] hover:text-[#1A1917]'
                      }`}
                    >
                      Semua ({activeStoreProducts.length})
                    </button>
                    {PRODUCT_CATEGORIES.map((cat) => {
                      const count = activeStoreProducts.filter(
                        (p) => p.category === cat.id
                      ).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategory(cat.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            selectedCategory === cat.id
                              ? 'bg-white text-[#1A1917] shadow-sm'
                              : 'text-[#5A564F] hover:text-[#1A1917]'
                          }`}
                        >
                          {cat.labelId} ({count})
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative sm:w-60">
                    <Search className="w-4 h-4 text-[#6E6A63] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari furnitur..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                    />
                  </div>
                </div>
              </div>

              {/* 3-Column Uniform Product Grid */}
              {!productsLoaded ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                      key={i}
                      className="bg-white border border-[#E4DFD4] rounded-xl overflow-hidden h-[380px] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredStoreProducts.length === 0 ? (
                <div className="bg-white border border-[#E4DFD4] rounded-xl p-12 text-center space-y-2">
                  <p className="font-display text-lg text-[#1A1917]">
                    Produk Tidak Ditemukan
                  </p>
                  <p className="text-sm text-[#6E6A63]">
                    Ubah kata kunci pencarian atau pilih kategori lain untuk melihat seluruh koleksi kami.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                  {filteredStoreProducts.map((product) => {
                    const outOfStock = product.stock <= 0;
                    return (
                      <article
                        key={product.id}
                        className="group bg-white border border-[#E4DFD4] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="aspect-[4/3] w-full bg-[#EFECE4] overflow-hidden text-left focus:outline-none"
                        >
                          <ProductVisual
                            imageUrl={product.imageUrl}
                            alt={product.name}
                            className="transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </button>

                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-[#6E6A63]">
                              <span>{product.category}</span>
                              <span
                                className={`font-mono tabular-nums normal-case tracking-normal ${
                                  outOfStock ? 'text-[#B91C1C]' : 'text-[#5A564F]'
                                }`}
                              >
                                {outOfStock ? 'Stok Habis' : `Stok ${product.stock}`}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedProduct(product)}
                              className="text-left block w-full"
                            >
                              <h3 className="text-base font-semibold text-[#1A1917] group-hover:text-[#2C3E35] transition-colors truncate">
                                {product.name}
                              </h3>
                            </button>

                            <p className="text-xs text-[#6E6A63] truncate">
                              {product.material}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F2EFE8]">
                            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#1A1917]">
                              {formatIDR(product.price)}
                            </span>

                            <button
                              type="button"
                              disabled={outOfStock || !isCatalogSynced}
                              onClick={() => void handleAddToCart(product, 1)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F6F4EF] border border-[#D8D2C6] text-[#1A1917] text-xs font-medium rounded-lg hover:bg-[#2C3E35] hover:text-white hover:border-[#2C3E35] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Keranjang
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Craftsmanship & Store Promises */}
            <section id="tentang" className="max-w-[1440px] mx-auto px-6 py-14">
              <div className="border-t border-[#E4DFD4] pt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#6E6A63]">01. Material Terpilih</p>
                  <h3 className="font-display text-xl font-semibold text-[#1A1917]">
                    Kayu Solid & Batu Alami
                  </h3>
                  <p className="text-sm text-[#5A564F] leading-relaxed">
                    Setiap unit dikerjakan dari jati Perhutani kering oven, walnut Amerika, dan batu travertine pilihan dengan konstruksi sambungan presisi.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#6E6A63]">02. Sinkronisasi Real-Time</p>
                  <h3 className="font-display text-xl font-semibold text-[#1A1917]">
                    Satu Sumber Kebenaran
                  </h3>
                  <p className="text-sm text-[#5A564F] leading-relaxed">
                    Ketersediaan stok, keranjang belanja, dan status pembayaran terhubung langsung ke cloud sehingga selalu konsisten di ponsel maupun desktop.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#6E6A63]">03. Pengiriman & Verifikasi</p>
                  <h3 className="font-display text-xl font-semibold text-[#1A1917]">
                    Approval Bukti Transparan
                  </h3>
                  <p className="text-sm text-[#5A564F] leading-relaxed">
                    Unggah bukti transfer langsung saat checkout. Gratis ongkos kirim kurir furnitur khusus untuk total transaksi di atas Rp 15.000.000.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E4DFD4] bg-white">
        <div className="max-w-[1440px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6E6A63]">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-semibold text-[#1A1917]">Karsa Living</span>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()} Karsa Living Atelier</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveView('storefront')}
              className="hover:text-[#1A1917] transition-colors"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => setActiveView('orders')}
              className="hover:text-[#1A1917] transition-colors"
            >
              Pesanan Saya
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="hover:text-[#1A1917] transition-colors"
            >
              Portal Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        isCatalogSynced={isCatalogSynced}
      />

      {/* Slide-over Shopping Cart & Checkout Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        user={user}
        customerProfile={customerProfile}
        cartItems={activeCart}
        products={catalogProducts}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onOrderSuccess={() => {
          // Order toast handled cleanly in drawer
        }}
      />

      {/* Cart Feedback Toast */}
      {addedToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1A1917] text-white px-4 py-3 rounded-lg shadow-lg text-xs font-medium flex items-center gap-2.5">
          <Check className="w-4 h-4 text-[#A7F3D0]" />
          <span>{addedToast}</span>
          <button
            type="button"
            onClick={() => {
              setAddedToast(null);
              setIsCartOpen(true);
            }}
            className="underline ml-2 text-[#D4C9B3] hover:text-white"
          >
            Buka Keranjang
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreApp />
    </ErrorBoundary>
  );
}
