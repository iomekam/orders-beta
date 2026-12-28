import { createApp } from "./app.js";

const dataFile = process.env["ORDERS_DATA"] ?? "./data/orders.json";
const port = Number(process.env["PORT"] ?? 3000);

const { server, dispatcher } = createApp({ dataFile });

setInterval(() => {
  dispatcher.runOnce().catch((err: unknown) => {
    console.error("webhook dispatch failed", err);
  });
}, 5000).unref();

server.listen(port, () => {
  console.log(`orders-api listening on :${port} (data: ${dataFile})`);
});
