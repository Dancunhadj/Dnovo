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

export function isSmtpConfigured() {
  return Boolean(smtpConfig());
}

function isDemoRecipient(email: string) {
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith("@demo.dnovo.test") || normalized.endsWith("@example.test");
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
    return { sent: false, reason: "SMTP_NOT_CONFIGURED" as const };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    });

    await transporter.sendMail({
      from: `D Novo <${smtp.from}>`,
      // O provedor só aceita como remetente de envelope a caixa autenticada.
      envelope: { from: smtp.user, to: options.to },
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return { sent: true as const };
  } catch (error) {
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
