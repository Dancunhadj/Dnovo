/** Ao iniciar o servidor de produção: emite sozinho, a cada 5 minutos, as etiquetas pagas que esperavam saldo no SuperFrete. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const remoteDatabase = process.env.DATABASE_URL || process.env.MYSQL_HOST || process.env.MYSQL_URL;
    if (process.env.NODE_ENV !== "production" || !remoteDatabase) return;
    const { issueWaitingLabels } = await import("./lib/inbound-labels");
    const run = () => issueWaitingLabels().catch((error) => console.error("[dnovo:etiqueta] Falha na fila de etiquetas.", error instanceof Error ? error.message : error));
    setInterval(run, 5 * 60_000).unref();
  }
}
