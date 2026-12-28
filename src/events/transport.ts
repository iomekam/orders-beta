export type WebhookTransport = (url: string, body: string) => Promise<{ status: number }>;

export const fetchTransport: WebhookTransport = async (url, body) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status };
};
