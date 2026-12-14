import nodemailer from "nodemailer";
import { statusNames } from "../domain/rules";

const smtpHost = process.env.SMTP_HOST;
const smtpPort = Number(process.env.SMTP_PORT || 465);
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;
const smtpFrom = process.env.SMTP_FROM || smtpUser || "site@dnovo.com.br";

function isSmtpConfigured() {
  return Boolean(smtpHost && smtpUser && smtpPass);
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
  if (!isSmtpConfigured()) {
    return { sent: false, reason: "SMTP_NOT_CONFIGURED" as const };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: `D Novo <${smtpFrom}>`,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return { sent: true as const };
  } catch (error) {
    console.error("[dnovo:mailer] Falha ao enviar e-mail.", {
      to: options.to,
      subject: options.subject,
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
