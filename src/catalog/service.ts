import {
  conflict,
  decodeCursor,
  encodeCursor,
  notFound,
  parseLimit,
  type Obj,
  optBool,
  optInt,
  optQueryInt,
  optString,
  reqInt,
  reqString,
  unprocessable,
} from "../http/index.js";
import { idNumber, nextId, type ProductRecord, type State, type Store } from "../storage/index.js";
import { serializeProduct, type ProductView } from "./serialize.js";

export interface ProductPage {
  items: ProductView[];
  nextCursor: string | null;
}

/** Looks a product up inside an open state, including discontinued ones. */
export function findProduct(state: State, id: string): ProductRecord | undefined {
  return state.products.find((p) => p.id === id);
}

/** Every product in the state, in creation order. */
export function allProducts(state: State): ProductRecord[] {
  return [...state.products].sort((a, b) => idNumber(a.id) - idNumber(b.id));
}

export class CatalogService {
  constructor(
    private readonly store: Store,
    private readonly clock: () => Date,
  ) {}

  list(query: URLSearchParams): ProductPage {
    const limit = parseLimit(query);
    const after = decodeCursor(query.get("cursor"));
    const search = query.get("q")?.trim().toLowerCase() ?? "";
    const minPrice = optQueryInt(query, "minPrice");
    const maxPrice = optQueryInt(query, "maxPrice");
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw unprocessable("validation_failed", "minPrice must not be greater than maxPrice");
    }
    const visible = allProducts(this.store.read()).filter(
      (p) =>
        !p.discontinued &&
        (minPrice === undefined || p.priceCents >= minPrice) &&
        (maxPrice === undefined || p.priceCents <= maxPrice) &&
        idNumber(p.id) > after &&
        (search === "" || p.name.toLowerCase().includes(search) || p.sku.toLowerCase() === search),
    );
    const page = visible.slice(0, limit);
    const last = page[page.length - 1];
    const hasMore = visible.length > page.length;
    return {
      items: page.map(serializeProduct),
      nextCursor: hasMore && last ? encodeCursor(idNumber(last.id)) : null,
    };
  }

  get(id: string): ProductView {
    const product = findProduct(this.store.read(), id);
    if (!product) throw notFound("product not found");
    return serializeProduct(product);
  }

  create(input: Obj): ProductView {
    const sku = reqString(input, "sku", 64);
    const name = reqString(input, "name");
    const priceCents = reqInt(input, "priceCents", 0, 100_000_000);
    return this.store.transaction((state) => {
      if (state.products.some((p) => p.sku === sku)) {
        throw conflict("duplicate_sku", `a product with sku ${sku} already exists`);
      }
      const product: ProductRecord = {
        id: nextId(state, "product", "prod"),
        sku,
        name,
        priceCents,
        discontinued: false,
        createdAt: this.clock().toISOString(),
      };
      state.products.push(product);
      state.stock[product.id] = { productId: product.id, onHand: 0, reserved: 0 };
      return serializeProduct(product);
    });
  }

  update(id: string, input: Obj): ProductView {
    const name = optString(input, "name");
    const priceCents = optInt(input, "priceCents", 0, 100_000_000);
    const discontinued = optBool(input, "discontinued");
    return this.store.transaction((state) => {
      const product = findProduct(state, id);
      if (!product) throw notFound("product not found");
      if (name !== undefined) product.name = name;
      if (priceCents !== undefined) product.priceCents = priceCents;
      if (discontinued !== undefined) product.discontinued = discontinued;
      return serializeProduct(product);
    });
  }
}
