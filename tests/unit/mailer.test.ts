import { afterEach, describe, expect, it, vi } from "vitest";
import { sendMail, smtpConfig } from "../../lib/mailer";

describe("configuração SMTP", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("usa os padrões da Hostinger quando só usuário e senha estão definidos", () => {
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("SMTP_PORT", "");
    vi.stubEnv("SMTP_FROM", "");
    vi.stubEnv("SMTP_USER", "site@dnovo.com.br");
    vi.stubEnv("SMTP_PASS", "segredo");
    expect(smtpConfig()).toEqual({ host: "smtp.hostinger.com", port: 465, user: "site@dnovo.com.br", pass: "segredo", from: "site@dnovo.com.br" });
  });

  it("não tenta enviar sem credenciais e registra o motivo", async () => {
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASS", "");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendMail({ to: "cliente@exemplo.com.br", subject: "x", text: "y" })).toEqual({ sent: false, reason: "SMTP_NOT_CONFIGURED" });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
