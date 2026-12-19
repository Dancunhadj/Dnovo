import nodemailer from "nodemailer";
import { statusNames } from "../domain/rules";

type SmtpConfig = { host: string; port: number; user: string; pass: string; from: string };

/** Lê a configuração na hora do envio, para refletir as variáveis do painel da Hostinger. */
export function smtpConfig(): SmtpConfig | undefined {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return;
  return {
    // A caixa de e-mail do domínio fica na Hostinger (MX mx1/mx2.hostinger.com).
    host: process.env.SMTP_HOST?.trim() || "smtp.hostinger.com",
    port: Number(process.env.SMTP_PORT || 465),
    user,
    pass,
    from: process.env.SMTP_FROM?.trim() || user,
  };
}

function transport(smtp: SmtpConfig) {
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
}

/** Remetente aceito pela Hostinger: a própria caixa autenticada. SMTP_FROM diferente vira resposta-para. */
function sender(smtp: SmtpConfig) {
  const same = smtp.from.toLowerCase() === smtp.user.toLowerCase();
  return { from: `D Novo <${smtp.user}>`, replyTo: same ? undefined : smtp.from };
}

export type MailTest = { ok: boolean; step: string; detail: string };

/** Diagnóstico para o painel: conecta, autentica e envia um e-mail de teste. Nunca devolve a senha. */
export async function testSmtp(to: string): Promise<MailTest> {
  const smtp = smtpConfig();
  if (!smtp) return { ok: false, step: "configuração", detail: "SMTP_USER e/ou SMTP_PASS não estão definidos no servidor." };
  const where = `${smtp.host}:${smtp.port} como ${smtp.user}`;
  const transporter = transport(smtp);
  try {
    await transporter.verify();
  } catch (error) {
    return { ok: false, step: "conexão/login", detail: `${where}: ${describe(error)}` };
  }
  try {
    const info = await transporter.sendMail({
      ...sender(smtp),
      envelope: { from: smtp.user, to },
      to,
      subject: "D Novo — teste de e-mail",
      text: "Se você recebeu esta mensagem, o envio de e-mails do site está funcionando.",
    });
    return { ok: true, step: "envio", detail: `${where}: aceito pelo servidor (${info.response ?? "ok"}). Confira a caixa de entrada e o spam de ${to}.` };
  } catch (error) {
    return { ok: false, step: "envio", detail: `${where}: ${describe(error)}` };
  }
}

function describe(error: unknown) {
  const e = error as { code?: string; responseCode?: number; response?: string; message?: string };
  return [e.code, e.responseCode, e.response ?? e.message].filter(Boolean).join(" · ").slice(0, 400);
}

export function isSmtpConfigured() {
  return Boolean(smtpConfig());
}

function isDemoRecipient(email: string) {
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith("@demo.dnovo.test") || normalized.endsWith("@example.test");
}

type MailStatus = { at: string; result: string };
const mailState = globalThis as typeof globalThis & { dnovoLastMail?: MailStatus };
function record(result: string) {
  mailState.dnovoLastMail = { at: new Date().toISOString(), result };
}
/** Último resultado de envio (sem destinatário nem conteúdo), exibido em /api/health para diagnóstico. */
export function lastMailStatus() {
  return mailState.dnovoLastMail;
}

export async function sendMail(options: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}) {
  if (isDemoRecipient(options.to)) {
    return { sent: false, reason: "DEMO_RECIPIENT" as const };
  }
  const smtp = smtpConfig();
  if (!smtp) {
    console.error("[dnovo:mailer] SMTP não configurado: defina SMTP_USER e SMTP_PASS no servidor. E-mail não enviado.", {
      subject: options.subject,
    });
    record("erro: SMTP não configurado");
    return { sent: false, reason: "SMTP_NOT_CONFIGURED" as const };
  }

  try {
    const transporter = transport(smtp);

    await transporter.sendMail({
      ...sender(smtp),
      envelope: { from: smtp.user, to: options.to },
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    record("enviado");
    return { sent: true as const };
  } catch (error) {
    record("erro: " + describe(error).replace(/[\w.+-]+@[\w.-]+/g, "<email>").slice(0, 200));
    console.error("[dnovo:mailer] Falha ao enviar e-mail.", {
      subject: options.subject,
      code: (error as { code?: string })?.code,
      message: error instanceof Error ? error.message : String(error),
    });
    return { sent: false, reason: "SMTP_ERROR" as const };
  }
}

export async function notifySubmissionStatus(params: {
  to: string;
  ownerName: string;
  pieceId: string;
  pieceName: string;
  action: string;
  nextStatus: string;
}) {
  const siteUrl = (process.env.DNOVO_SITE_URL?.trim() || "https://dnovo.com.br").replace(/\/+$/, "");
  const pieceUrl = `${siteUrl}/pecas/${params.pieceId}`;
  const actionLabel = statusNames[params.action] ?? params.action;
  const statusLabel = statusNames[params.nextStatus] ?? params.nextStatus;

  return sendMail({
    to: params.to,
    subject: `D Novo — Atualização da sua peça: ${params.pieceName}`,
    text: [
      `Olá, ${params.ownerName}!`,
      "",
      `Houve uma atualização na linha do tempo da peça "${params.pieceName}":`,
      `• Etapa registrada: ${actionLabel}`,
      `• Status atual: ${statusLabel}`,
      "",
      `Acompanhe os detalhes e próximas etapas em: ${pieceUrl}`,
      "",
      "Atenciosamente,",
      "Equipe D Novo",
    ].join("\n"),
  });
}
