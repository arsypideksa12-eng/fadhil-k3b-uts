import React, { useState } from 'react';
import { X, Minus, Plus, ShoppingBag, Ruler, Layers } from 'lucide-react';
import type { Product } from '../types';
import { formatIDR } from '../types';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  isCatalogSynced: boolean;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAddToCart,
  isCatalogSynced,
}) => {
  const [quantity, setQuantity] = useState(1);

  if (!product) return null;

  const maxQty = Math.max(1, product.stock);
  const outOfStock = product.stock <= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative bg-white border border-[#E4DFD4] rounded-xl max-w-4xl w-full overflow-hidden grid grid-cols-1 md:grid-cols-12 max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail produk"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-lg bg-white/90 border border-[#E4DFD4] flex items-center justify-center text-[#1A1917] hover:bg-[#F6F4EF] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left: Sticky 4:3 Studio Visual */}
        <div className="md:col-span-7 bg-[#EFECE4] aspect-[4/3] md:aspect-auto md:min-h-[440px]">
          <ProductVisual imageUrl={product.imageUrl} alt={product.name} />
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="md:col-span-5 p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-[#6E6A63]">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{product.sku}</span>
              </div>
              <h2
                id="pdp-title"
                className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1917] leading-tight"
              >
                {product.name}
              </h2>
              <p className="font-mono tabular-nums text-xl font-medium text-[#2C3E35] pt-1">
                {formatIDR(product.price)}
              </p>
            </div>

            <p className="text-sm text-[#4A4742] leading-relaxed">
              {product.description}
            </p>

            <div className="border-t border-[#EAE5DC] pt-4 space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Ruler className="w-4 h-4 text-[#6E6A63] mt-0.5 shrink-0" />
                <div>
                  <span className="block text-xs text-[#6E6A63]">Dimensi</span>
                  <span className="font-mono tabular-nums text-[#1A1917]">{product.dimensions}</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Layers className="w-4 h-4 text-[#6E6A63] mt-0.5 shrink-0" />
                <div>
                  <span className="block text-xs text-[#6E6A63]">Material</span>
                  <span className="text-[#1A1917]">{product.material}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#EAE5DC] pt-5 mt-6 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#6E6A63]">Ketersediaan Stok Real-Time</span>
              <span
                className={`font-mono tabular-nums font-medium ${
                  outOfStock ? 'text-[#B91C1C]' : 'text-[#2C3E35]'
                }`}
              >
                {outOfStock ? 'Habis (0 unit)' : `${product.stock} unit tersedia`}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-[#D8D2C6] rounded-lg h-11">
                <button
                  type="button"
                  disabled={outOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Kurangi jumlah"
                  className="w-10 h-full flex items-center justify-center text-[#1A1917] disabled:opacity-40 hover:bg-[#F6F4EF] transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center font-mono tabular-nums text-sm font-medium">
                  {outOfStock ? 0 : quantity}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || quantity >= maxQty}
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                  aria-label="Tambah jumlah"
                  className="w-10 h-full flex items-center justify-center text-[#1A1917] disabled:opacity-40 hover:bg-[#F6F4EF] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock || !isCatalogSynced}
                onClick={() => {
                  onAddToCart(product, quantity);
                  onClose();
                }}
                className="flex-1 h-11 px-5 bg-[#2C3E35] text-white text-sm font-medium rounded-lg hover:bg-[#223029] disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4" />
                {!isCatalogSynced
                  ? 'Menunggu Sinkronisasi DB'
                  : outOfStock
                  ? 'Stok Habis'
                  : 'Tambah ke Keranjang'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
