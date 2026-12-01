import type { Timestamp } from 'firebase/firestore';

export type ProductCategory = 'Living Room' | 'Dining & Studio' | 'Bedroom & Lighting';

export const PRODUCT_CATEGORIES: { id: ProductCategory; labelId: string; labelEn: string }[] = [
  { id: 'Living Room', labelId: 'Ruang Tamu', labelEn: 'Living Room' },
  { id: 'Dining & Studio', labelId: 'Ruang Makan & Kerja', labelEn: 'Dining & Studio' },
  { id: 'Bedroom & Lighting', labelId: 'Kamar Tidur & Cahaya', labelEn: 'Bedroom & Lighting' },
];

export const FIELD_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SKU_MAX: 32,
  NAME_MAX: 100,
  DESC_MAX: 1000,
  DIM_MAX: 100,
  MATERIAL_MAX: 120,
  IMAGE_MAX: 350000,
  PHONE_MAX: 30,
  ADDRESS_MAX: 300,
  SHIPPING_ADDR_MAX: 350,
  CITY_MAX: 80,
  POSTAL_MAX: 20,
  REF_MAX: 100,
  NOTE_MAX: 300,
} as const;

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  price: number;
  stock: number;
  description: string;
  dimensions: string;
  material: string;
  imageUrl: string;
  featured: boolean;
  active: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface Customer {
  uid: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  totalOrders: number;
  totalSpent: number;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface CartItem {
  productId: string;
  name: string;
  category: ProductCategory;
  price: number;
  quantity: number;
  imageUrl: string;
  updatedAt?: Timestamp | Date | null;
}

export interface OrderItem {
  productId: string;
  name: string;
  category: ProductCategory;
  price: number;
  quantity: number;
}

export type PaymentMethod = 'Bank Transfer BCA' | 'Bank Transfer Mandiri' | 'QRIS Karsa';
export type PaymentStatus = 'waiting_verification' | 'approved' | 'rejected';
export type OrderStatus = 'pending_payment' | 'processing' | 'shipped' | 'completed' | 'cancelled';

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  paymentMethod: PaymentMethod;
  paymentProofUrl: string;
  paymentReference: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  adminNote: string;
  items: OrderItem[];
  subtotal: number;
  shippingCost: number;
  totalAmount: number;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role: 'owner' | 'manager';
  createdAt?: Timestamp | Date | null;
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(ts: Timestamp | Date | null | undefined): string {
  if (!ts) return 'Baru saja';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(ts: Timestamp | Date | null | undefined): string {
  if (!ts) return '-';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export async function compressImageFile(file: File, maxDim = 1000, maxLength = 260000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxLength && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > FIELD_LIMITS.IMAGE_MAX) {
          reject(new Error('Ukuran gambar terlalu besar setelah kompresi. Gunakan gambar di bawah 5MB.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function sanitizeString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}
