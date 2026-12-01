import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  Lock,
  LogIn,
  LogOut,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  db,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import { STUDIO_IMAGE_PRESETS } from '../data/initialCatalog';
import {
  compressImageFile,
  FIELD_LIMITS,
  formatDateTime,
  formatIDR,
  formatShortDate,
  PRODUCT_CATEGORIES,
  sanitizeString,
  type AdminUser,
  type Customer,
  type Order,
  type OrderStatus,
  type Product,
  type ProductCategory,
} from '../types';
import { ProductVisual } from './ProductVisual';

type AdminTab = 'sales' | 'approvals' | 'orders' | 'products' | 'customers';

interface AdminPanelProps {
  user: User | null;
  isAdmin: boolean;
  products: Product[];
  isCatalogSynced: boolean;
  onSeedCatalog: () => Promise<void>;
  onBackToStore: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  isAdmin,
  products,
  isCatalogSynced,
  onSeedCatalog,
  onBackToStore,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('approvals');
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Filters & search
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [approvalFilter, setApprovalFilter] = useState<'waiting_verification' | 'all'>('waiting_verification');
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<'all' | ProductCategory>('all');
  const [custSearch, setCustSearch] = useState('');

  // Receipt preview & rejection modal
  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);

  // Product editor modal
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Attach real-time Firestore listeners ONLY when authenticated & verified as admin
  useEffect(() => {
    if (!user || !isAdmin) {
      setLoadingData(false);
      return;
    }
    setLoadingData(true);

    const ordersQ = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        const list: Order[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }));
        setOrders(list);
        setLoadingData(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const customersQ = query(collection(db, 'customers'), orderBy('updatedAt', 'desc'));
    const unsubCustomers = onSnapshot(
      customersQ,
      (snap) => {
        const list: Customer[] = snap.docs.map((d) => d.data() as Customer);
        setCustomers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
    );

    const unsubAdmins = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        const list: AdminUser[] = snap.docs.map((d) => d.data() as AdminUser);
        setAdmins(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );

    return () => {
      unsubOrders();
      unsubCustomers();
      unsubAdmins();
    };
  }, [user, isAdmin]);

  // Derived Sales Analytics
  const salesMetrics = useMemo(() => {
    const approvedOrders = orders.filter(
      (o) => o.paymentStatus === 'approved' && o.orderStatus !== 'cancelled'
    );
    const pendingApprovals = orders.filter(
      (o) => o.paymentStatus === 'waiting_verification'
    );
    const totalRevenue = approvedOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalUnitsSold = approvedOrders.reduce(
      (s, o) => s + o.items.reduce((is, it) => is + it.quantity, 0),
      0
    );
    const avgOrderValue =
      approvedOrders.length > 0 ? totalRevenue / approvedOrders.length : 0;

    const byCategory: Record<ProductCategory, { revenue: number; units: number }> = {
      'Living Room': { revenue: 0, units: 0 },
      'Dining & Studio': { revenue: 0, units: 0 },
      'Bedroom & Lighting': { revenue: 0, units: 0 },
    };

    for (const o of approvedOrders) {
      for (const item of o.items) {
        if (byCategory[item.category]) {
          byCategory[item.category].revenue += item.price * item.quantity;
          byCategory[item.category].units += item.quantity;
        }
      }
    }

    const lowStockProducts = products.filter((p) => p.stock <= 4);

    return {
      approvedOrders,
      pendingCount: pendingApprovals.length,
      totalRevenue,
      totalUnitsSold,
      avgOrderValue,
      byCategory,
      lowStockProducts,
    };
  }, [orders, products]);

  // Admin Login Form Screen (Portal Masuk Admin)
  if (!user || !isAdmin) {
    const handleGoogleLogin = async () => {
      setLoginError('');
      try {
        await signInWithGoogle();
      } catch (err) {
        setLoginError(
          err instanceof Error ? err.message : 'Gagal masuk dengan Google.'
        );
      }
    };

    return (
      <section className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-[#E4DFD4] rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-lg bg-[#F6F4EF] border border-[#E4DFD4] flex items-center justify-center text-[#2C3E35]">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#1A1917]">
              Login Admin Panel
            </h1>
            <p className="text-sm text-[#6E6A63] leading-relaxed">
              Masuk dengan akun administrator terverifikasi untuk mengelola katalog produk, stok, order, pelanggan, verifikasi bukti transfer, dan laporan penjualan.
            </p>
          </div>

          <div className="p-4 bg-[#FAF9F6] border border-[#EAE5DC] rounded-lg space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#6E6A63]">Status Sesi Saat Ini</span>
              <span className="font-medium text-[#1A1917]">
                {user ? 'Masuk (Bukan Admin)' : 'Belum Masuk'}
              </span>
            </div>
            {user && (
              <div className="flex items-center justify-between">
                <span className="text-[#6E6A63]">Email Aktif</span>
                <span className="font-mono text-[#1A1917]">{user.email}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-[#EAE5DC]">
              <span className="text-[#6E6A63]">Admin Utama</span>
              <span className="font-mono text-[#2C3E35]">{PRIMARY_ADMIN_EMAIL}</span>
            </div>
          </div>

          {user && !isAdmin && (
            <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs rounded-lg">
              Akun <strong>{user.email}</strong> tidak memiliki izin admin. Silakan masuk menggunakan akun admin utama ({PRIMARY_ADMIN_EMAIL}) atau minta owner menambahkan akses admin.
            </div>
          )}

          {loginError && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg">
              {loginError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full h-11 bg-[#2C3E35] text-white text-sm font-medium rounded-lg hover:bg-[#223029] transition-colors inline-flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              {user ? 'Ganti Akun Google Admin' : 'Masuk dengan Google Admin'}
            </button>

            {user && (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="w-full h-10 border border-[#D8D2C6] text-[#4A4742] text-sm font-medium rounded-lg hover:bg-[#F6F4EF] transition-colors"
              >
                Keluar Sesi
              </button>
            )}

            <button
              type="button"
              onClick={onBackToStore}
              className="w-full py-2 text-xs text-[#6E6A63] hover:text-[#1A1917] transition-colors"
            >
              Kembali ke Etalase Toko
            </button>
          </div>
        </div>
      </section>
    );
  }

  // --- Admin Mutations ---

  const handleApprovePayment = async (order: Order) => {
    setProcessingOrderId(order.id);
    setActionMsg('');
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: 'approved',
        orderStatus: order.orderStatus === 'pending_payment' ? 'processing' : order.orderStatus,
        adminNote: sanitizeString(rejectReason || 'Pembayaran terverifikasi oleh admin.', FIELD_LIMITS.NOTE_MAX),
        updatedAt: serverTimestamp(),
      });
      setPreviewOrder(null);
      setRejectReason('');
      setActionMsg(`Pembayaran ${order.orderNumber} disetujui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleRejectPayment = async (order: Order, restoreStock: boolean) => {
    setProcessingOrderId(order.id);
    setActionMsg('');
    try {
      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', order.id);
      batch.update(orderRef, {
        paymentStatus: 'rejected',
        orderStatus: restoreStock ? 'cancelled' : 'pending_payment',
        adminNote: sanitizeString(
          rejectReason || 'Bukti transfer tidak terbaca atau nominal tidak sesuai. Mohon unggah ulang.',
          FIELD_LIMITS.NOTE_MAX
        ),
        updatedAt: serverTimestamp(),
      });

      if (restoreStock) {
        for (const item of order.items) {
          const liveProd = products.find((p) => p.id === item.productId);
          if (liveProd) {
            batch.update(doc(db, 'products', liveProd.id), {
              stock: liveProd.stock + item.quantity,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      await batch.commit();
      setPreviewOrder(null);
      setRejectReason('');
      setActionMsg(`Bukti pembayaran ${order.orderNumber} ditolak.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleUpdateOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        orderStatus: nextStatus,
        adminNote: order.adminNote || `Status diperbarui ke ${nextStatus}`,
        updatedAt: serverTimestamp(),
      });
      setActionMsg(`Status pesanan ${order.orderNumber} diperbarui ke ${nextStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleAdjustStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    try {
      await updateDoc(doc(db, 'products', product.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingProduct(true);

    const id = isNewProduct
      ? sanitizeString(editingProduct.id || `krs-${Date.now().toString(36)}`, 64).replace(/[^a-zA-Z0-9_-]/g, '-')
      : editingProduct.id!;

    const payload = {
      id,
      sku: sanitizeString(editingProduct.sku || `KRS-${Date.now().toString().slice(-4)}`, FIELD_LIMITS.SKU_MAX),
      name: sanitizeString(editingProduct.name || '', FIELD_LIMITS.NAME_MAX),
      category: (editingProduct.category || 'Living Room') as ProductCategory,
      price: Math.max(0, Math.round(Number(editingProduct.price) || 0)),
      stock: Math.max(0, Math.round(Number(editingProduct.stock) || 0)),
      description: sanitizeString(editingProduct.description || '', FIELD_LIMITS.DESC_MAX),
      dimensions: sanitizeString(editingProduct.dimensions || '100 × 60 × 75 cm', FIELD_LIMITS.DIM_MAX),
      material: sanitizeString(editingProduct.material || 'Solid Teak', FIELD_LIMITS.MATERIAL_MAX),
      imageUrl: editingProduct.imageUrl || STUDIO_IMAGE_PRESETS[0].value,
      featured: Boolean(editingProduct.featured),
      active: editingProduct.active !== false,
    };

    try {
      if (isNewProduct) {
        await setDoc(doc(db, 'products', id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setActionMsg(`Produk baru "${payload.name}" ditambahkan ke database.`);
      } else {
        await updateDoc(doc(db, 'products', id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setActionMsg(`Data produk "${payload.name}" diperbarui secara real-time.`);
      }
      setEditingProduct(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await deleteDoc(doc(db, 'products', product.id));
      setActionMsg(`Produk "${product.name}" dihapus dari katalog.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${product.id}`);
    }
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingProduct) return;
    try {
      const compressed = await compressImageFile(file, 900, 240000);
      setEditingProduct({ ...editingProduct, imageUrl: compressed });
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    }
  };

  const handleToggleAdminRole = async (customer: Customer) => {
    const existingAdmin = admins.find((a) => a.uid === customer.uid);
    try {
      if (existingAdmin) {
        await deleteDoc(doc(db, 'admins', customer.uid));
        setActionMsg(`Akses admin dicabut dari ${customer.email}.`);
      } else {
        await setDoc(doc(db, 'admins', customer.uid), {
          uid: customer.uid,
          email: customer.email,
          name: customer.name,
          role: 'manager',
          createdAt: serverTimestamp(),
        });
        setActionMsg(`${customer.name} ditambahkan sebagai Admin Manager.`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${customer.uid}`);
    }
  };

  const handleExportSalesCSV = () => {
    const headers = [
      'No Pesanan',
      'Tanggal',
      'Pelanggan',
      'Email',
      'Metode Pembayaran',
      'Status Pembayaran',
      'Status Order',
      'Subtotal',
      'Ongkir',
      'Total',
    ];
    const rows = orders.map((o) => [
      o.orderNumber,
      formatShortDate(o.createdAt),
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.customerEmail,
      o.paymentMethod,
      o.paymentStatus,
      o.orderStatus,
      o.subtotal,
      o.shippingCost,
      o.totalAmount,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `karsa-living-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Filtered views
  const filteredApprovals = orders.filter((o) =>
    approvalFilter === 'all' ? true : o.paymentStatus === 'waiting_verification'
  );

  const filteredOrders = orders.filter((o) => {
    const matchesStatus = orderFilter === 'all' || o.orderStatus === orderFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerEmail.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const filteredProducts = products.filter((p) => {
    const matchesCat = prodCatFilter === 'all' || p.category === prodCatFilter;
    const q = prodSearch.trim().toLowerCase();
    const matchesQuery =
      !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const filteredCustomers = customers.filter((c) => {
    const q = custSearch.trim().toLowerCase();
    return (
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q)
    );
  });

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    {
      id: 'approvals',
      label: 'Approval Pembayaran',
      icon: <FileCheck2 className="w-4 h-4" />,
      badge: salesMetrics.pendingCount,
    },
    { id: 'orders', label: 'Data Order & Riwayat', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'products', label: 'Data Produk & Stok', icon: <Package className="w-4 h-4" /> },
    { id: 'customers', label: 'Data Pelanggan', icon: <Users className="w-4 h-4" /> },
    { id: 'sales', label: 'Laporan Sales', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar Navigation (SaaS Dashboard Spec: 240px width) */}
        <aside className="w-full lg:w-60 shrink-0 bg-white border border-[#E4DFD4] rounded-xl p-4 space-y-6">
          <div className="pb-4 border-b border-[#EAE5DC]">
            <p className="text-xs text-[#6E6A63]">Workspace Admin</p>
            <p className="text-sm font-semibold text-[#1A1917] truncate mt-0.5">
              {user.displayName || 'Store Owner'}
            </p>
            <p className="text-xs font-mono text-[#6E6A63] truncate">{user.email}</p>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === item.id
                    ? 'bg-[#2C3E35] text-white'
                    : 'text-[#4A4742] hover:bg-[#F6F4EF] hover:text-[#1A1917]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`font-mono tabular-nums px-1.5 py-0.5 rounded text-[11px] ${
                      activeTab === item.id
                        ? 'bg-white/20 text-white'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="pt-4 border-t border-[#EAE5DC] space-y-2">
            {!isCatalogSynced && (
              <button
                type="button"
                disabled={seeding}
                onClick={async () => {
                  setSeeding(true);
                  await onSeedCatalog();
                  setSeeding(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-[#9A7B4F] text-white text-xs font-medium rounded-lg hover:bg-[#846841] transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
                Publikasikan 12 Produk
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-[#E4DFD4] text-xs font-medium text-[#4A4742] rounded-lg hover:bg-[#F6F4EF] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Admin
            </button>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Breadcrumb & Top Bar */}
          <div className="bg-white border border-[#E4DFD4] rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#6E6A63]">
                Karsa Living / Admin Console / {navItems.find((n) => n.id === activeTab)?.label}
              </p>
              <h1 className="font-display text-2xl font-semibold text-[#1A1917] mt-0.5">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              {activeTab === 'products' && (
                <>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={async () => {
                      setSeeding(true);
                      await onSeedCatalog();
                      setActionMsg('12 produk katalog standar berhasil disinkronkan ke Firestore.');
                      setSeeding(false);
                    }}
                    className="px-3.5 py-2 border border-[#D8D2C6] text-xs font-medium rounded-lg hover:bg-[#F6F4EF] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
                    Sinkronkan 12 Produk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewProduct(true);
                      setEditingProduct({
                        id: `krs-${Date.now().toString(36)}`,
                        sku: `KRS-${String(products.length + 1).padStart(3, '0')}`,
                        name: '',
                        category: 'Living Room',
                        price: 5000000,
                        stock: 10,
                        description: '',
                        dimensions: '100 × 60 × 75 cm',
                        material: 'Solid Javanese Teak',
                        imageUrl: STUDIO_IMAGE_PRESETS[0].value,
                        featured: false,
                        active: true,
                      });
                    }}
                    className="px-4 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg hover:bg-[#223029] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Produk
                  </button>
                </>
              )}

              {activeTab === 'sales' && (
                <button
                  type="button"
                  onClick={handleExportSalesCSV}
                  className="px-4 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg hover:bg-[#223029] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Laporan CSV
                </button>
              )}
            </div>
          </div>

          {actionMsg && (
            <div className="px-4 py-3 bg-[#ECFDF5] border border-[#A7F3D0] text-[#166534] text-xs rounded-lg flex items-center justify-between">
              <span>{actionMsg}</span>
              <button type="button" onClick={() => setActionMsg('')} className="p-1">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: APPROVAL BUKTI PEMBAYARAN */}
          {activeTab === 'approvals' && (
            <div className="bg-white border border-[#E4DFD4] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#F6F4EF] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setApprovalFilter('waiting_verification')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      approvalFilter === 'waiting_verification'
                        ? 'bg-white text-[#1A1917] shadow-sm'
                        : 'text-[#6E6A63] hover:text-[#1A1917]'
                    }`}
                  >
                    Menunggu Verifikasi ({salesMetrics.pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalFilter('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      approvalFilter === 'all'
                        ? 'bg-white text-[#1A1917] shadow-sm'
                        : 'text-[#6E6A63] hover:text-[#1A1917]'
                    }`}
                  >
                    Semua Bukti ({orders.length})
                  </button>
                </div>
              </div>

              {loadingData ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-14 bg-[#F6F4EF] rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : filteredApprovals.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-[#2C3E35] mx-auto" />
                  <p className="font-display text-lg text-[#1A1917]">
                    Semua Bukti Pembayaran Sudah Diverifikasi
                  </p>
                  <p className="text-xs text-[#6E6A63]">
                    Pesanan baru dengan bukti transfer dari pelanggan akan muncul otomatis di sini.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#EAE5DC]">
                  {filteredApprovals.map((order) => (
                    <div
                      key={order.id}
                      className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FAF9F6] transition-colors"
                    >
                      <div className="flex items-start gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewOrder(order);
                            setRejectReason(order.adminNote || '');
                          }}
                          className="w-20 h-20 rounded-lg overflow-hidden border border-[#E4DFD4] shrink-0 relative group"
                        >
                          <img
                            src={order.paymentProofUrl}
                            alt={`Bukti ${order.orderNumber}`}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Eye className="w-4 h-4" />
                          </span>
                        </button>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono tabular-nums font-semibold text-[#1A1917]">
                              {order.orderNumber}
                            </span>
                            <span className="text-[#6E6A63]">·</span>
                            <span className="text-[#6E6A63]">{formatDateTime(order.createdAt)}</span>
                            <span className="text-[#6E6A63]">·</span>
                            <span className="font-medium text-[#1A1917]">{order.paymentMethod}</span>
                          </div>
                          <p className="text-sm font-medium text-[#1A1917]">
                            {order.customerName}{' '}
                            <span className="text-xs font-normal text-[#6E6A63]">
                              (Ref: {order.paymentReference})
                            </span>
                          </p>
                          <p className="text-xs text-[#6E6A63]">
                            {order.items.map((it) => `${it.name} ×${it.quantity}`).join(', ')}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 md:justify-end">
                        <div className="text-left md:text-right mr-2">
                          <span className="block text-xs text-[#6E6A63]">Total Transfer</span>
                          <span className="font-mono tabular-nums text-base font-semibold text-[#2C3E35]">
                            {formatIDR(order.totalAmount)}
                          </span>
                        </div>

                        {order.paymentStatus === 'waiting_verification' ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewOrder(order);
                                setRejectReason('');
                              }}
                              className="px-3 py-2 border border-[#D8D2C6] text-xs font-medium rounded-lg hover:bg-[#F6F4EF] transition-colors whitespace-nowrap"
                            >
                              Periksa Bukti
                            </button>
                            <button
                              type="button"
                              disabled={processingOrderId === order.id}
                              onClick={() => void handleApprovePayment(order)}
                              className="px-3.5 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg hover:bg-[#223029] disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                              Approve
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
                              order.paymentStatus === 'approved'
                                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#166534]'
                                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                            }`}
                          >
                            {order.paymentStatus === 'approved' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {order.paymentStatus === 'approved' ? 'Disetujui' : 'Ditolak'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DATA ORDER & RIWAYAT */}
          {activeTab === 'orders' && (
            <div className="bg-white border border-[#E4DFD4] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#6E6A63] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari nomor order / nama..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F6F4EF] rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'pending_payment', label: 'Pending' },
                      { id: 'processing', label: 'Diproses' },
                      { id: 'shipped', label: 'Dikirim' },
                      { id: 'completed', label: 'Selesai' },
                      { id: 'cancelled', label: 'Batal' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOrderFilter(f.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        orderFilter === f.id
                          ? 'bg-white text-[#1A1917] shadow-sm'
                          : 'text-[#6E6A63] hover:text-[#1A1917]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EAE5DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6E6A63]">
                      <th className="py-3 px-4 font-semibold">Order</th>
                      <th className="py-3 px-4 font-semibold">Pelanggan</th>
                      <th className="py-3 px-4 font-semibold">Item</th>
                      <th className="py-3 px-4 font-semibold text-right">Total</th>
                      <th className="py-3 px-4 font-semibold">Pembayaran</th>
                      <th className="py-3 px-4 font-semibold">Status Pengiriman</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE5DC] text-xs">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#6E6A63]">
                          Tidak ada data order yang cocok.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-4 align-top">
                            <span className="font-mono tabular-nums font-semibold text-[#1A1917] block">
                              {order.orderNumber}
                            </span>
                            <span className="text-[#6E6A63]">{formatShortDate(order.createdAt)}</span>
                          </td>
                          <td className="py-3 px-4 align-top">
                            <span className="font-medium text-[#1A1917] block">{order.customerName}</span>
                            <span className="text-[#6E6A63] block">{order.customerPhone}</span>
                            <span className="text-[#6E6A63] line-clamp-1 max-w-[200px]">
                              {order.shippingAddress}
                            </span>
                          </td>
                          <td className="py-3 px-4 align-top">
                            {order.items.map((it, idx) => (
                              <div key={idx} className="text-[#1A1917]">
                                {it.name}{' '}
                                <span className="font-mono tabular-nums text-[#6E6A63]">×{it.quantity}</span>
                              </div>
                            ))}
                          </td>
                          <td className="py-3 px-4 align-top text-right font-mono tabular-nums font-medium text-[#1A1917]">
                            {formatIDR(order.totalAmount)}
                          </td>
                          <td className="py-3 px-4 align-top">
                            <span
                              className={`inline-block font-medium ${
                                order.paymentStatus === 'approved'
                                  ? 'text-[#166534]'
                                  : order.paymentStatus === 'rejected'
                                  ? 'text-[#991B1B]'
                                  : 'text-[#92400E]'
                              }`}
                            >
                              {order.paymentStatus === 'approved'
                                ? 'Disetujui'
                                : order.paymentStatus === 'rejected'
                                ? 'Ditolak'
                                : 'Menunggu'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewOrder(order);
                                setRejectReason(order.adminNote || '');
                              }}
                              className="block text-[11px] text-[#2C3E35] underline mt-0.5"
                            >
                              Lihat Bukti
                            </button>
                          </td>
                          <td className="py-3 px-4 align-top">
                            <select
                              value={order.orderStatus}
                              onChange={(e) =>
                                void handleUpdateOrderStatus(order, e.target.value as OrderStatus)
                              }
                              className="px-2.5 py-1.5 border border-[#D8D2C6] rounded-md bg-white text-xs text-[#1A1917] focus:outline-none focus:border-[#2C3E35]"
                            >
                              <option value="pending_payment">Menunggu Pembayaran</option>
                              <option value="processing">Diproses Workshop</option>
                              <option value="shipped">Dalam Pengiriman</option>
                              <option value="completed">Selesai</option>
                              <option value="cancelled">Dibatalkan</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: DATA PRODUK & STOK */}
          {activeTab === 'products' && (
            <div className="bg-white border border-[#E4DFD4] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#6E6A63] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="Cari nama produk atau SKU..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F6F4EF] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setProdCatFilter('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      prodCatFilter === 'all'
                        ? 'bg-white text-[#1A1917] shadow-sm'
                        : 'text-[#6E6A63] hover:text-[#1A1917]'
                    }`}
                  >
                    Semua ({products.length})
                  </button>
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setProdCatFilter(cat.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        prodCatFilter === cat.id
                          ? 'bg-white text-[#1A1917] shadow-sm'
                          : 'text-[#6E6A63] hover:text-[#1A1917]'
                      }`}
                    >
                      {cat.labelId}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EAE5DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6E6A63]">
                      <th className="py-3 px-4 font-semibold">Produk</th>
                      <th className="py-3 px-4 font-semibold">SKU & Kategori</th>
                      <th className="py-3 px-4 font-semibold text-right">Harga</th>
                      <th className="py-3 px-4 font-semibold text-center">Stok Real-Time</th>
                      <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE5DC] text-xs">
                    {filteredProducts.map((product) => (
                      <tr key={product.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-9 rounded overflow-hidden bg-[#EFECE4] shrink-0">
                              <ProductVisual imageUrl={product.imageUrl} alt={product.name} />
                            </div>
                            <div>
                              <span className="font-semibold text-[#1A1917] block">
                                {product.name}
                              </span>
                              <span className="text-[#6E6A63] text-[11px]">
                                {product.dimensions}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono text-[#1A1917] block">{product.sku}</span>
                          <span className="text-[#6E6A63]">{product.category}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#1A1917]">
                          {formatIDR(product.price)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              disabled={!isCatalogSynced || product.stock <= 0}
                              onClick={() => void handleAdjustStock(product, -1)}
                              className="w-7 h-7 rounded border border-[#D8D2C6] flex items-center justify-center hover:bg-[#F6F4EF] disabled:opacity-40"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span
                              className={`w-10 text-center font-mono tabular-nums font-semibold ${
                                product.stock <= 3 ? 'text-[#B91C1C]' : 'text-[#1A1917]'
                              }`}
                            >
                              {product.stock}
                            </span>
                            <button
                              type="button"
                              disabled={!isCatalogSynced}
                              onClick={() => void handleAdjustStock(product, 1)}
                              className="w-7 h-7 rounded border border-[#D8D2C6] flex items-center justify-center hover:bg-[#F6F4EF] disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setIsNewProduct(false);
                                setEditingProduct(product);
                              }}
                              className="p-2 rounded-lg border border-[#E4DFD4] hover:bg-[#F6F4EF] text-[#1A1917]"
                              title="Edit Produk"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!isCatalogSynced}
                              onClick={() => void handleDeleteProduct(product)}
                              className="p-2 rounded-lg border border-[#E4DFD4] hover:bg-[#FEF2F2] text-[#991B1B] disabled:opacity-40"
                              title="Hapus Produk"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: DATA PELANGGAN & AKSES ADMIN */}
          {activeTab === 'customers' && (
            <div className="bg-white border border-[#E4DFD4] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#6E6A63] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    placeholder="Cari nama, email, kota..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                  />
                </div>
                <p className="text-xs text-[#6E6A63] tabular-nums">
                  {customers.length} pelanggan terdaftar
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EAE5DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6E6A63]">
                      <th className="py-3 px-4 font-semibold">Pelanggan</th>
                      <th className="py-3 px-4 font-semibold">Kontak & Alamat</th>
                      <th className="py-3 px-4 font-semibold text-right">Order</th>
                      <th className="py-3 px-4 font-semibold text-right">Total Belanja</th>
                      <th className="py-3 px-4 font-semibold text-right">Akses Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE5DC] text-xs">
                    {filteredCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-[#6E6A63]">
                          Belum ada data pelanggan tersimpan. Data pelanggan otomatis tercatat saat checkout.
                        </td>
                      </tr>
                    ) : (
                      filteredCustomers.map((c) => {
                        const isStaffAdmin =
                          c.email === PRIMARY_ADMIN_EMAIL ||
                          admins.some((a) => a.uid === c.uid);
                        return (
                          <tr key={c.uid} className="hover:bg-[#FAF9F6]">
                            <td className="py-3 px-4">
                              <span className="font-semibold text-[#1A1917] block">{c.name}</span>
                              <span className="font-mono text-[#6E6A63]">{c.email}</span>
                            </td>
                            <td className="py-3 px-4">
                              <span className="text-[#1A1917] block">{c.phone || '-'}</span>
                              <span className="text-[#6E6A63] block">
                                {c.address ? `${c.address}, ${c.city} ${c.postalCode}` : '-'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                              {c.totalOrders}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#2C3E35]">
                              {formatIDR(c.totalSpent)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              {c.email === PRIMARY_ADMIN_EMAIL ? (
                                <span className="inline-flex items-center gap-1 text-[#2C3E35] font-medium">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Owner
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleAdminRole(c)}
                                  className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                                    isStaffAdmin
                                      ? 'border-[#FECACA] text-[#991B1B] hover:bg-[#FEF2F2]'
                                      : 'border-[#D8D2C6] text-[#1A1917] hover:bg-[#F6F4EF]'
                                  }`}
                                >
                                  {isStaffAdmin ? 'Cabut Admin' : 'Jadikan Admin'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: LAPORAN SALES */}
          {activeTab === 'sales' && (
            <div className="space-y-6">
              {/* KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E4DFD4] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6E6A63]">Pendapatan Terverifikasi</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#2C3E35]">
                    {formatIDR(salesMetrics.totalRevenue)}
                  </p>
                  <p className="text-xs text-[#6E6A63] tabular-nums">
                    Dari {salesMetrics.approvedOrders.length} pesanan disetujui
                  </p>
                </div>

                <div className="bg-white border border-[#E4DFD4] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6E6A63]">Rata-Rata Nilai Pesanan</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#1A1917]">
                    {formatIDR(salesMetrics.avgOrderValue)}
                  </p>
                  <p className="text-xs text-[#6E6A63] tabular-nums">
                    {salesMetrics.totalUnitsSold} unit furnitur terjual
                  </p>
                </div>

                <div className="bg-white border border-[#E4DFD4] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6E6A63]">Antrean Verifikasi</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#92400E]">
                    {salesMetrics.pendingCount}
                  </p>
                  <p className="text-xs text-[#6E6A63]">Bukti transfer menunggu approval</p>
                </div>

                <div className="bg-white border border-[#E4DFD4] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#6E6A63]">Stok Menipis (≤ 4 unit)</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#1A1917]">
                    {salesMetrics.lowStockProducts.length}
                  </p>
                  <p className="text-xs text-[#6E6A63]">Dari {products.length} total SKU aktif</p>
                </div>
              </div>

              {/* Revenue by Category Breakdown */}
              <div className="bg-white border border-[#E4DFD4] rounded-xl p-6 space-y-5">
                <h2 className="font-display text-lg font-semibold text-[#1A1917]">
                  Performa Penjualan per Kategori
                </h2>
                <div className="space-y-4">
                  {PRODUCT_CATEGORIES.map((cat) => {
                    const stats = salesMetrics.byCategory[cat.id];
                    const share =
                      salesMetrics.totalRevenue > 0
                        ? Math.round((stats.revenue / salesMetrics.totalRevenue) * 100)
                        : 0;
                    return (
                      <div key={cat.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#1A1917]">
                            {cat.labelId} ({cat.labelEn})
                          </span>
                          <span className="font-mono tabular-nums text-[#4A4742]">
                            {stats.units} unit · {formatIDR(stats.revenue)} ({share}%)
                          </span>
                        </div>
                        <div className="h-2.5 bg-[#F2EFE8] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#2C3E35] rounded-full transition-all duration-300"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sales Ledger */}
              <div className="bg-white border border-[#E4DFD4] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#EAE5DC] flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-[#1A1917]">
                    Buku Besar Penjualan (Transaksi Disetujui)
                  </h2>
                  <span className="text-xs text-[#6E6A63] tabular-nums">
                    {salesMetrics.approvedOrders.length} transaksi
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EAE5DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6E6A63]">
                        <th className="py-3 px-4 font-semibold">No. Invoice</th>
                        <th className="py-3 px-4 font-semibold">Tanggal</th>
                        <th className="py-3 px-4 font-semibold">Pelanggan</th>
                        <th className="py-3 px-4 font-semibold">Metode</th>
                        <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE5DC] text-xs">
                      {salesMetrics.approvedOrders.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-[#6E6A63]">
                            Belum ada transaksi yang disetujui. Setujui bukti pembayaran pada tab Approval untuk mencatat penjualan.
                          </td>
                        </tr>
                      ) : (
                        salesMetrics.approvedOrders.map((o) => (
                          <tr key={o.id} className="hover:bg-[#FAF9F6]">
                            <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#1A1917]">
                              {o.orderNumber}
                            </td>
                            <td className="py-3 px-4 text-[#6E6A63]">
                              {formatDateTime(o.createdAt)}
                            </td>
                            <td className="py-3 px-4 text-[#1A1917]">{o.customerName}</td>
                            <td className="py-3 px-4 text-[#6E6A63]">{o.paymentMethod}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#2C3E35]">
                              {formatIDR(o.totalAmount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Payment Proof Inspection & Approval */}
      {previewOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setPreviewOrder(null)}
        >
          <div
            className="bg-white border border-[#E4DFD4] rounded-xl max-w-2xl w-full overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#EAE5DC] flex items-center justify-between">
              <div>
                <p className="font-mono tabular-nums text-xs text-[#6E6A63]">
                  {previewOrder.orderNumber} · {previewOrder.paymentMethod}
                </p>
                <h3 className="font-display text-lg font-semibold text-[#1A1917]">
                  Verifikasi Bukti Pembayaran
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOrder(null)}
                className="w-9 h-9 rounded-lg border border-[#E4DFD4] flex items-center justify-center hover:bg-[#F6F4EF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="bg-[#FAF9F6] border border-[#E4DFD4] rounded-lg p-3 flex justify-center">
                <img
                  src={previewOrder.paymentProofUrl}
                  alt={`Bukti ${previewOrder.orderNumber}`}
                  className="max-h-80 object-contain rounded"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-[#F6F4EF] p-4 rounded-lg">
                <div>
                  <span className="text-[#6E6A63] block">Pelanggan</span>
                  <span className="font-medium text-[#1A1917]">{previewOrder.customerName}</span>
                </div>
                <div>
                  <span className="text-[#6E6A63] block">Referensi Pengirim</span>
                  <span className="font-medium text-[#1A1917]">{previewOrder.paymentReference}</span>
                </div>
                <div>
                  <span className="text-[#6E6A63] block">Total Tagihan</span>
                  <span className="font-mono tabular-nums font-semibold text-[#2C3E35]">
                    {formatIDR(previewOrder.totalAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-[#6E6A63] block">Status Saat Ini</span>
                  <span className="font-medium text-[#1A1917]">{previewOrder.paymentStatus}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4742] mb-1">
                  Catatan Verifikasi / Alasan Penolakan
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.NOTE_MAX}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Contoh: Dana masuk sesuai tagihan BCA"
                  className="w-full px-3 py-2 text-xs border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#EAE5DC] bg-[#FAF9F6] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={processingOrderId === previewOrder.id}
                onClick={() => void handleRejectPayment(previewOrder, false)}
                className="px-3.5 py-2 border border-[#FECACA] text-[#991B1B] bg-white text-xs font-medium rounded-lg hover:bg-[#FEF2F2] transition-colors"
              >
                Tolak (Minta Unggah Ulang)
              </button>
              <button
                type="button"
                disabled={processingOrderId === previewOrder.id}
                onClick={() => void handleRejectPayment(previewOrder, true)}
                className="px-3.5 py-2 bg-[#991B1B] text-white text-xs font-medium rounded-lg hover:bg-[#7F1D1D] transition-colors"
              >
                Tolak & Batalkan Order
              </button>
              <button
                type="button"
                disabled={processingOrderId === previewOrder.id}
                onClick={() => void handleApprovePayment(previewOrder)}
                className="px-4 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg hover:bg-[#223029] transition-colors"
              >
                Setujui Pembayaran
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Product */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setEditingProduct(null)}
        >
          <div
            className="bg-white border border-[#E4DFD4] rounded-xl max-w-xl w-full overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#EAE5DC] flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#1A1917]">
                {isNewProduct ? 'Tambah Produk Baru' : `Edit Produk: ${editingProduct.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="w-9 h-9 rounded-lg border border-[#E4DFD4] flex items-center justify-center hover:bg-[#F6F4EF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form id="product-editor-form" onSubmit={handleSaveProduct} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#4A4742] mb-1">SKU *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.SKU_MAX}
                    value={editingProduct.sku || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#4A4742] mb-1">Kategori *</label>
                  <select
                    value={editingProduct.category || 'Living Room'}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        category: e.target.value as ProductCategory,
                      })
                    }
                    className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg bg-white"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.labelId} ({c.labelEn})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[#4A4742] mb-1">Nama Produk *</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.NAME_MAX}
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#4A4742] mb-1">Harga (IDR) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingProduct.price ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[#4A4742] mb-1">Stok Tersedia *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingProduct.stock ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#4A4742] mb-1">Dimensi *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.DIM_MAX}
                    value={editingProduct.dimensions || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, dimensions: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#4A4742] mb-1">Material *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.MATERIAL_MAX}
                    value={editingProduct.material || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, material: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#4A4742] mb-1">Deskripsi Produk *</label>
                <textarea
                  rows={3}
                  required
                  maxLength={FIELD_LIMITS.DESC_MAX}
                  value={editingProduct.description || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#D8D2C6] rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-[#4A4742]">Visual Produk (Preset Studio atau Unggah Foto)</label>
                <div className="flex items-center gap-3">
                  <select
                    value={
                      STUDIO_IMAGE_PRESETS.some((p) => p.value === editingProduct.imageUrl)
                        ? editingProduct.imageUrl
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) {
                        setEditingProduct({ ...editingProduct, imageUrl: e.target.value });
                      }
                    }}
                    className="flex-1 px-3 py-2 border border-[#D8D2C6] rounded-lg bg-white"
                  >
                    <option value="">Pilih Preset Studio / Custom Upload</option>
                    {STUDIO_IMAGE_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <label className="px-3 py-2 border border-[#D8D2C6] rounded-lg cursor-pointer hover:bg-[#F6F4EF] inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    Unggah Foto
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleProductImageUpload}
                    />
                  </label>
                </div>
                <div className="h-32 w-44 rounded-lg overflow-hidden border border-[#E4DFD4] bg-[#EFECE4]">
                  <ProductVisual
                    imageUrl={editingProduct.imageUrl || ''}
                    alt={editingProduct.name || 'Preview'}
                  />
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.featured)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, featured: e.target.checked })
                    }
                    className="accent-[#2C3E35]"
                  />
                  <span>Produk Unggulan</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.active !== false}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, active: e.target.checked })
                    }
                    className="accent-[#2C3E35]"
                  />
                  <span>Tampilkan di Toko</span>
                </label>
              </div>
            </form>

            <div className="px-6 py-4 border-t border-[#EAE5DC] bg-[#FAF9F6] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 border border-[#D8D2C6] text-xs font-medium rounded-lg hover:bg-[#F6F4EF]"
              >
                Batal
              </button>
              <button
                type="submit"
                form="product-editor-form"
                disabled={savingProduct}
                className="px-4 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg hover:bg-[#223029] disabled:opacity-50"
              >
                {savingProduct ? 'Menyimpan...' : 'Simpan Produk'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
