import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  XCircle,
  Truck,
  Package,
  Upload,
  LogIn,
} from 'lucide-react';
import {
  db,
  signInWithGoogle,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  compressImageFile,
  FIELD_LIMITS,
  formatDateTime,
  formatIDR,
  sanitizeString,
  type Order,
} from '../types';

interface MyOrdersViewProps {
  user: User | null;
  orders: Order[];
  loading: boolean;
}

const PAYMENT_STATUS_META: Record<
  Order['paymentStatus'],
  { label: string; color: string; icon: React.ReactNode }
> = {
  waiting_verification: {
    label: 'Menunggu Verifikasi Admin',
    color: 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]',
    icon: <Clock className="w-3.5 h-3.5" />,
  },
  approved: {
    label: 'Pembayaran Disetujui',
    color: 'text-[#166534] bg-[#ECFDF5] border-[#A7F3D0]',
    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
  },
  rejected: {
    label: 'Bukti Pembayaran Ditolak',
    color: 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]',
    icon: <XCircle className="w-3.5 h-3.5" />,
  },
};

const ORDER_STATUS_META: Record<Order['orderStatus'], { label: string; icon: React.ReactNode }> = {
  pending_payment: { label: 'Menunggu Verifikasi', icon: <Clock className="w-3.5 h-3.5" /> },
  processing: { label: 'Diproses Workshop', icon: <Package className="w-3.5 h-3.5" /> },
  shipped: { label: 'Dalam Pengiriman', icon: <Truck className="w-3.5 h-3.5" /> },
  completed: { label: 'Selesai Diterima', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  cancelled: { label: 'Dibatalkan', icon: <XCircle className="w-3.5 h-3.5" /> },
};

export const MyOrdersView: React.FC<MyOrdersViewProps> = ({ user, orders, loading }) => {
  const [reuploadingId, setReuploadingId] = useState<string | null>(null);
  const [newRef, setNewRef] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="bg-white border border-[#E4DFD4] rounded-xl p-10 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#1A1917]">
            Riwayat & Status Pesanan Anda
          </h2>
          <p className="text-sm text-[#6E6A63] max-w-md mx-auto">
            Masuk dengan akun Google untuk melihat pesanan yang telah Anda buat, status persetujuan bukti transfer, dan pelacakan pengiriman secara real-time.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2C3E35] text-white text-sm font-medium rounded-lg hover:bg-[#223029] transition-colors"
          >
            <LogIn className="w-4 h-4" />
            Masuk dengan Google
          </button>
        </div>
      </div>
    );
  }

  const handleReupload = async (order: Order, file: File) => {
    setErrorMsg('');
    setReuploadingId(order.id);
    try {
      const compressed = await compressImageFile(file, 1100, 260000);
      const refText = sanitizeString(newRef || order.paymentReference, FIELD_LIMITS.REF_MAX);
      await updateDoc(doc(db, 'orders', order.id), {
        paymentProofUrl: compressed,
        paymentReference: refText,
        paymentStatus: 'waiting_verification',
        updatedAt: serverTimestamp(),
      });
      setNewRef('');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Ukuran gambar')) {
        setErrorMsg(err.message);
      } else {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
    } finally {
      setReuploadingId(null);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4DFD4] pb-6">
        <div>
          <p className="text-xs text-[#6E6A63]">Akun Pelanggan · {user.email}</p>
          <h1 className="font-display text-3xl font-semibold text-[#1A1917] mt-1">
            Pesanan & Riwayat Saya
          </h1>
        </div>
        <p className="text-sm text-[#6E6A63] tabular-nums">
          Total {orders.length} pesanan tersimpan
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-40 bg-white border border-[#E4DFD4] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E4DFD4] rounded-xl p-12 text-center space-y-2">
          <h3 className="font-display text-xl text-[#1A1917]">Belum Ada Pesanan</h3>
          <p className="text-sm text-[#6E6A63]">
            Pesanan yang Anda kirim melalui keranjang belanja akan muncul langsung di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const pMeta = PAYMENT_STATUS_META[order.paymentStatus];
            const oMeta = ORDER_STATUS_META[order.orderStatus];
            return (
              <div
                key={order.id}
                className="bg-white border border-[#E4DFD4] rounded-xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAE5DC] pb-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs text-[#6E6A63]">
                      <span className="font-mono tabular-nums font-medium text-[#1A1917]">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{order.paymentMethod}</span>
                    </div>
                    <p className="text-xs text-[#6E6A63]">
                      Kirim ke: {order.shippingAddress}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium ${pMeta.color}`}
                    >
                      {pMeta.icon}
                      {pMeta.label}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E4DFD4] bg-[#FAF9F6] text-xs font-medium text-[#1A1917]">
                      {oMeta.icon}
                      {oMeta.label}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  <div className="md:col-span-8 space-y-2">
                    {order.items.map((item, idx) => (
                      <div
                        key={`${order.id}-${idx}`}
                        className="flex items-center justify-between text-sm py-1.5 border-b border-[#F2EFE8] last:border-0"
                      >
                        <div>
                          <span className="font-medium text-[#1A1917]">{item.name}</span>
                          <span className="text-xs text-[#6E6A63] ml-2 font-mono tabular-nums">
                            ×{item.quantity}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-[#1A1917]">
                          {formatIDR(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-2 text-sm font-semibold">
                      <span>Total Pembayaran (termasuk ongkir)</span>
                      <span className="font-mono tabular-nums text-[#2C3E35]">
                        {formatIDR(order.totalAmount)}
                      </span>
                    </div>
                    {order.adminNote && (
                      <p className="text-xs text-[#4A4742] bg-[#FAF9F6] border border-[#EAE5DC] rounded-lg px-3 py-2 mt-2">
                        Catatan Admin: {order.adminNote}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-4 space-y-2.5">
                    <p className="text-xs font-medium text-[#6E6A63]">Bukti Transfer Terunggah</p>
                    <img
                      src={order.paymentProofUrl}
                      alt={`Bukti pembayaran ${order.orderNumber}`}
                      className="w-full h-32 object-cover rounded-lg border border-[#E4DFD4]"
                    />
                    <p className="text-xs text-[#6E6A63]">Ref: {order.paymentReference}</p>

                    {order.paymentStatus === 'rejected' &&
                      order.orderStatus !== 'cancelled' &&
                      order.orderStatus !== 'completed' && (
                        <div className="pt-2 space-y-2">
                          <input
                            type="text"
                            placeholder="Referensi transfer baru"
                            value={newRef}
                            onChange={(e) => setNewRef(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-[#D8D2C6] rounded-md"
                          />
                          <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#2C3E35] text-white text-xs font-medium rounded-lg cursor-pointer hover:bg-[#223029]">
                            <Upload className="w-3.5 h-3.5" />
                            {reuploadingId === order.id ? 'Mengunggah...' : 'Unggah Ulang Bukti'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleReupload(order, f);
                              }}
                            />
                          </label>
                        </div>
                      )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
