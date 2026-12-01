import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  doc,
  serverTimestamp,
  writeBatch,
  increment,
} from 'firebase/firestore';
import {
  X,
  Minus,
  Plus,
  Trash2,
  ArrowRight,
  Upload,
  CheckCircle2,
  ArrowLeft,
  LogIn,
} from 'lucide-react';
import {
  db,
  signInWithGoogle,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  FIELD_LIMITS,
  formatIDR,
  compressImageFile,
  sanitizeString,
  type CartItem,
  type Customer,
  type PaymentMethod,
  type Product,
} from '../types';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  customerProfile: Customer | null;
  cartItems: CartItem[];
  products: Product[];
  onUpdateQty: (productId: string, nextQty: number) => void;
  onRemoveItem: (productId: string) => void;
  onOrderSuccess: (orderNumber: string) => void;
}

const FREE_SHIPPING_THRESHOLD = 15000000;
const FLAT_SHIPPING_COST = 250000;

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  user,
  customerProfile,
  cartItems,
  products,
  onUpdateQty,
  onRemoveItem,
  onOrderSuccess,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank Transfer BCA');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdOrderNo, setCreatedOrderNo] = useState('');

  useEffect(() => {
    if (customerProfile) {
      setCustomerName((prev) => prev || customerProfile.name);
      setCustomerPhone((prev) => prev || customerProfile.phone);
      setAddress((prev) => prev || customerProfile.address);
      setCity((prev) => prev || customerProfile.city);
      setPostalCode((prev) => prev || customerProfile.postalCode);
    } else if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [customerProfile, user]);

  useEffect(() => {
    if (!isOpen) {
      if (step === 'success') setStep('cart');
      setFormError('');
    }
  }, [isOpen, step]);

  if (!isOpen) return null;

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingCost = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_COST;
  const totalAmount = subtotal + shippingCost;

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setUploadingProof(true);
    try {
      const compressed = await compressImageFile(file, 1100, 260000);
      setPaymentProofUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses bukti pembayaran.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!user || !user.emailVerified) {
      setFormError('Silakan masuk dengan akun Google terverifikasi untuk melanjutkan checkout.');
      return;
    }
    if (cartItems.length === 0) {
      setFormError('Keranjang belanja Anda kosong.');
      return;
    }
    if (cartItems.length > 20) {
      setFormError('Maksimal 20 jenis produk per pesanan.');
      return;
    }

    const cleanName = sanitizeString(customerName, FIELD_LIMITS.NAME_MAX);
    const cleanPhone = sanitizeString(customerPhone, FIELD_LIMITS.PHONE_MAX);
    const cleanAddress = sanitizeString(address, FIELD_LIMITS.ADDRESS_MAX);
    const cleanCity = sanitizeString(city, FIELD_LIMITS.CITY_MAX);
    const cleanPostal = sanitizeString(postalCode, FIELD_LIMITS.POSTAL_MAX);
    const cleanRef = sanitizeString(paymentReference, FIELD_LIMITS.REF_MAX);

    if (cleanName.length < 2 || cleanPhone.length < 5 || cleanAddress.length < 5 || cleanCity.length < 2) {
      setFormError('Lengkapi nama penerima, nomor telepon aktif, alamat lengkap, dan kota tujuan.');
      return;
    }
    if (!paymentProofUrl || cleanRef.length < 2) {
      setFormError('Unggah foto/screenshot bukti transfer dan isi nama pengirim rekening.');
      return;
    }

    // Verify live stock against Firestore catalog
    for (const item of cartItems) {
      const liveProd = products.find((p) => p.id === item.productId);
      if (!liveProd) {
        setFormError(`Produk ${item.name} tidak tersedia di katalog.`);
        return;
      }
      if (liveProd.stock < item.quantity) {
        setFormError(`Stok ${liveProd.name} tersisa ${liveProd.stock} unit. Sesuaikan jumlah di keranjang.`);
        return;
      }
    }

    setSubmitting(true);
    const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const orderNumber = `KRS-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const fullShippingAddr = sanitizeString(
      `${cleanAddress}, ${cleanCity}${cleanPostal ? ` ${cleanPostal}` : ''}`,
      FIELD_LIMITS.SHIPPING_ADDR_MAX
    );

    try {
      const batch = writeBatch(db);

      // 1. Create or update customer profile atomically
      const customerRef = doc(db, 'customers', user.uid);
      if (customerProfile) {
        batch.update(customerRef, {
          name: cleanName,
          email: sanitizeString(user.email || customerProfile.email, 120),
          phone: cleanPhone,
          address: cleanAddress,
          city: cleanCity,
          postalCode: cleanPostal,
          totalOrders: increment(1),
          totalSpent: increment(totalAmount),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(customerRef, {
          uid: user.uid,
          name: cleanName,
          email: sanitizeString(user.email || 'pelanggan@karsaliving.id', 120),
          phone: cleanPhone,
          address: cleanAddress,
          city: cleanCity,
          postalCode: cleanPostal,
          totalOrders: 1,
          totalSpent: totalAmount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // 2. Create order with waiting_verification status
      const orderRef = doc(db, 'orders', orderId);
      batch.set(orderRef, {
        orderNumber,
        customerId: user.uid,
        customerName: cleanName,
        customerEmail: sanitizeString(user.email || '', 120),
        customerPhone: cleanPhone,
        shippingAddress: fullShippingAddr,
        paymentMethod,
        paymentProofUrl,
        paymentReference: cleanRef,
        paymentStatus: 'waiting_verification',
        orderStatus: 'pending_payment',
        adminNote: '',
        items: cartItems.map((c) => ({
          productId: c.productId,
          name: sanitizeString(c.name, FIELD_LIMITS.NAME_MAX),
          category: c.category,
          price: c.price,
          quantity: c.quantity,
        })),
        subtotal,
        shippingCost,
        totalAmount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 3. Decrement real-time stock on each ordered product
      for (const item of cartItems) {
        const liveProd = products.find((p) => p.id === item.productId)!;
        const prodRef = doc(db, 'products', item.productId);
        batch.update(prodRef, {
          stock: Math.max(0, liveProd.stock - item.quantity),
          updatedAt: serverTimestamp(),
        });
        // 4. Clear cart item from Firestore
        const cartDocRef = doc(db, 'carts', user.uid, 'items', item.productId);
        batch.delete(cartDocRef);
      }

      await batch.commit();
      setCreatedOrderNo(orderNumber);
      setPaymentProofUrl('');
      setPaymentReference('');
      setStep('success');
      onOrderSuccess(orderNumber);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Belanja"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white h-full border-l border-[#E4DFD4] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#EAE5DC] flex items-center justify-between">
          <div className="flex items-center gap-3">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="Kembali ke keranjang"
                className="w-9 h-9 rounded-lg border border-[#E4DFD4] flex items-center justify-center hover:bg-[#F6F4EF] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1A1917]">
                {step === 'cart'
                  ? 'Keranjang Belanja'
                  : step === 'checkout'
                  ? 'Pengiriman & Bukti Transfer'
                  : 'Pesanan Diterima'}
              </h2>
              <p className="text-xs text-[#6E6A63]">
                {step === 'cart'
                  ? `${cartItems.reduce((s, i) => s + i.quantity, 0)} unit tersinkronisasi real-time`
                  : step === 'checkout'
                  ? 'Verifikasi bukti transfer oleh admin maksimal 1×24 jam'
                  : 'Menunggu konfirmasi bukti pembayaran'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="w-10 h-10 rounded-lg border border-[#E4DFD4] flex items-center justify-center text-[#1A1917] hover:bg-[#F6F4EF] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'success' ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#ECFDF5] text-[#166534] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-mono tabular-nums text-[#6E6A63]">
                  NOMOR PESANAN: {createdOrderNo}
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#1A1917]">
                  Terima Kasih atas Pesanan Anda
                </h3>
              </div>
              <p className="text-sm text-[#4A4742] max-w-sm mx-auto leading-relaxed">
                Bukti pembayaran telah dikirim ke database cloud dan stok produk otomatis diperbarui di seluruh perangkat. Pantau status persetujuan di menu Pesanan Saya.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 px-5 py-2.5 bg-[#2C3E35] text-white text-sm font-medium rounded-lg hover:bg-[#223029] transition-colors"
              >
                Kembali ke Katalog
              </button>
            </div>
          ) : step === 'cart' ? (
            cartItems.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <p className="font-display text-lg text-[#1A1917]">Keranjang Anda masih kosong</p>
                <p className="text-sm text-[#6E6A63]">
                  Pilih furnitur dari 3 kategori koleksi kami untuk mulai merancang ruang Anda.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EAE5DC]">
                {cartItems.map((item) => {
                  const liveProd = products.find((p) => p.id === item.productId);
                  const maxStock = liveProd ? liveProd.stock : item.quantity;
                  return (
                    <div key={item.productId} className="py-4 flex gap-4">
                      <div className="w-24 h-20 rounded-lg overflow-hidden bg-[#EFECE4] shrink-0">
                        <ProductVisual imageUrl={item.imageUrl} alt={item.name} />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs text-[#6E6A63]">{item.category}</p>
                            <h3 className="text-sm font-semibold text-[#1A1917] truncate">
                              {item.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId)}
                            aria-label={`Hapus ${item.name}`}
                            className="p-1.5 text-[#6E6A63] hover:text-[#B91C1C] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-[#D8D2C6] rounded-md h-8">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.productId, item.quantity - 1)}
                              aria-label="Kurangi"
                              className="w-7 h-full flex items-center justify-center hover:bg-[#F6F4EF]"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center font-mono tabular-nums text-xs">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= maxStock}
                              onClick={() => onUpdateQty(item.productId, item.quantity + 1)}
                              aria-label="Tambah"
                              className="w-7 h-full flex items-center justify-center disabled:opacity-40 hover:bg-[#F6F4EF]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="font-mono tabular-nums text-sm font-medium text-[#1A1917]">
                            {formatIDR(item.price * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-5">
              {!user && (
                <div className="p-4 bg-[#F6F4EF] border border-[#E4DFD4] rounded-lg space-y-3">
                  <p className="text-sm font-medium text-[#1A1917]">
                    Masuk Akun Pelanggan Diperlukan
                  </p>
                  <p className="text-xs text-[#6E6A63]">
                    Masuk dengan Google agar riwayat pesanan dan status verifikasi pembayaran Anda tersinkronisasi di semua perangkat.
                  </p>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg hover:bg-[#223029] transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Masuk dengan Google
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-xs font-semibold tracking-wide text-[#6E6A63]">
                  Data Penerima & Pengiriman
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#4A4742] mb-1">Nama Lengkap *</label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.NAME_MAX}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nama penerima"
                      className="w-full px-3 py-2 text-sm border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#4A4742] mb-1">Nomor WhatsApp / HP *</label>
                    <input
                      type="tel"
                      required
                      maxLength={FIELD_LIMITS.PHONE_MAX}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0812..."
                      className="w-full px-3 py-2 text-sm border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#4A4742] mb-1">Alamat Lengkap *</label>
                  <textarea
                    required
                    rows={2}
                    maxLength={FIELD_LIMITS.ADDRESS_MAX}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Jalan, nomor rumah, RT/RW, kecamatan"
                    className="w-full px-3 py-2 text-sm border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#4A4742] mb-1">Kota / Kabupaten *</label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.CITY_MAX}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Jakarta Selatan"
                      className="w-full px-3 py-2 text-sm border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#4A4742] mb-1">Kode Pos</label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.POSTAL_MAX}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="12190"
                      className="w-full px-3 py-2 text-sm border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35] font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-[#EAE5DC] pt-4 space-y-3">
                <h3 className="text-xs font-semibold tracking-wide text-[#6E6A63]">
                  Metode Transfer & Bukti Pembayaran
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      { id: 'Bank Transfer BCA', detail: 'BCA 882-049-1120 a.n. PT Karsa Living Atelier' },
                      { id: 'Bank Transfer Mandiri', detail: 'Mandiri 124-000-9821-440 a.n. PT Karsa Living Atelier' },
                      { id: 'QRIS Karsa', detail: 'NMID ID1020088492011 — Karsa Living Studio' },
                    ] as const
                  ).map((m) => (
                    <label
                      key={m.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        paymentMethod === m.id
                          ? 'border-[#2C3E35] bg-[#F6F4EF]'
                          : 'border-[#E4DFD4] hover:border-[#C9C1B2]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === m.id}
                        onChange={() => setPaymentMethod(m.id)}
                        className="mt-1 accent-[#2C3E35]"
                      />
                      <div>
                        <span className="block text-sm font-medium text-[#1A1917]">{m.id}</span>
                        <span className="block text-xs font-mono text-[#6E6A63]">{m.detail}</span>
                      </div>
                    </label>
                  ))}
                </div>

                <div>
                  <label className="block text-xs text-[#4A4742] mb-1">
                    Nama Pengirim / Referensi Transfer *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.REF_MAX}
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Contoh: Budi Santoso - BCA Mobile"
                    className="w-full px-3 py-2 text-sm border border-[#D8D2C6] rounded-lg focus:outline-none focus:border-[#2C3E35]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#4A4742] mb-1.5">
                    Unggah Bukti Pembayaran (JPG / PNG) *
                  </label>
                  <label className="flex flex-col items-center justify-center p-4 border border-dashed border-[#C9C1B2] rounded-lg bg-[#FAF9F6] hover:bg-[#F3F0EA] cursor-pointer transition-colors">
                    <Upload className="w-5 h-5 text-[#6E6A63] mb-1.5" />
                    <span className="text-xs font-medium text-[#1A1917]">
                      {uploadingProof
                        ? 'Mengompres gambar...'
                        : paymentProofUrl
                        ? 'Ganti File Bukti Pembayaran'
                        : 'Pilih Foto / Screenshot Struk Transfer'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleProofUpload}
                      className="hidden"
                    />
                  </label>
                  {paymentProofUrl && (
                    <div className="mt-2.5 flex items-center gap-3 p-2 border border-[#E4DFD4] rounded-lg">
                      <img
                        src={paymentProofUrl}
                        alt="Pratinjau bukti transfer"
                        className="w-14 h-14 object-cover rounded"
                      />
                      <div className="text-xs">
                        <p className="font-medium text-[#166534]">Bukti transfer siap dikirim</p>
                        <p className="text-[#6E6A63]">Akan diperiksa oleh admin secara real-time</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {formError && (
                <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Footer Totals & Action */}
        {step !== 'success' && cartItems.length > 0 && (
          <div className="px-6 py-5 border-t border-[#EAE5DC] bg-[#FAF9F6] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6E6A63]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#1A1917]">{formatIDR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#6E6A63]">
                <span>Pengiriman Kurir Furnitur</span>
                <span className="font-mono tabular-nums text-[#1A1917]">
                  {shippingCost === 0 ? 'Gratis' : formatIDR(shippingCost)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-base pt-2 border-t border-[#EAE5DC]">
                <span>Total Pembayaran</span>
                <span className="font-mono tabular-nums text-[#2C3E35]">{formatIDR(totalAmount)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full h-11 bg-[#2C3E35] text-white text-sm font-medium rounded-lg hover:bg-[#223029] transition-colors inline-flex items-center justify-center gap-2"
              >
                Lanjut ke Pembayaran
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={submitting || uploadingProof || !user}
                className="w-full h-11 bg-[#2C3E35] text-white text-sm font-medium rounded-lg hover:bg-[#223029] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {submitting ? 'Menyimpan Pesanan...' : 'Kirim Pesanan & Bukti Pembayaran'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
