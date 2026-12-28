export { InventoryService } from "./service.js";
export type { StockLevel } from "./service.js";
export { registerInventoryRoutes } from "./routes.js";
export { availableOf, consumeStock, releaseStock, reserveStock, restockStock, setOnHand } from "./stock.js";
export type { StockRequest } from "./stock.js";
export { buildStockReport } from "./report.js";
export type { StockReportRow } from "./report.js";
