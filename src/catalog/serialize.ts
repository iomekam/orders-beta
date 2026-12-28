import type { ProductRecord } from "../storage/index.js";

export interface ProductView {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  discontinued: boolean;
  createdAt: string;
}

export function serializeProduct(product: ProductRecord): ProductView {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    priceCents: product.priceCents,
    discontinued: product.discontinued,
    createdAt: product.createdAt,
  };
}
