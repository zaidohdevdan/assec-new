import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface ContactNotificationPayload {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export interface PasswordResetMailPayload {
  name: string;
  email: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly fromAddress: string;
  private readonly notifyEmail: string;

  constructor(private readonly configService: ConfigService) {
    const host =
      this.configService.get<string>('SMTP_HOST')?.trim() ||
      'smtp.hostinger.com';
    const rawPort = this.configService.get<string | number>('SMTP_PORT');
    const parsedPort = Number(rawPort);
    const port =
      Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 465;

    const rawSecure = this.configService.get<string | boolean>('SMTP_SECURE');
    const secure =
      rawSecure === undefined || rawSecure === ''
        ? port === 465
        : String(rawSecure).trim().toLowerCase() === 'true';

    const user = this.configService.get<string>('SMTP_USER')?.trim() || '';
    const pass = this.configService.get<string>('SMTP_PASS') || '';

    this.fromAddress =
      this.configService.get<string>('SMTP_FROM')?.trim() ||
      (user ? `Portal ASSEC <${user}>` : '');
    this.notifyEmail =
      this.configService.get<string>('CONTACT_NOTIFY_EMAIL')?.trim() ||
      'contato@assecce.com.br';

    if (!user || !pass) {
      this.transporter = null;
      this.logger.warn(
        'SMTP_USER or SMTP_PASS is not configured; contact email notifications are disabled.',
      );
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }

  async sendContactNotification(
    data: ContactNotificationPayload,
  ): Promise<void> {
    if (!this.transporter) {
      return;
    }

    const safeNameHeader = sanitizeHeaderValue(data.name).replace(/"/g, "'");
    const safeEmailHeader = sanitizeHeaderValue(data.email);
    const safeSubjectHeader = sanitizeHeaderValue(data.subject);

    const escapedName = escapeHtml(data.name.trim());
    const escapedEmail = escapeHtml(data.email.trim());
    const escapedSubject = escapeHtml(data.subject.trim());
    const escapedMessageHtml = escapeHtml(data.message.trim()).replace(
      /\r?\n/g,
      '<br />',
    );

    const textBody = [
      'Nova mensagem recebida pelo Portal ASSEC',
      '========================================',
      `Nome: ${safeNameHeader}`,
      `E-mail: ${safeEmailHeader}`,
      `Assunto: ${safeSubjectHeader}`,
      '',
      'Mensagem:',
      data.message,
    ].join('\n');

    const htmlBody = `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background-color:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="background-color:#0F264A;padding:20px 24px;border-bottom:4px solid #D4AF37;">
                <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#D4AF37;font-weight:bold;">
                  ASSEC &bull; Portal Institucional
                </p>
                <h1 style="margin:6px 0 0 0;font-size:18px;line-height:1.3;color:#ffffff;">
                  Nova Solicitação de Contato
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;border-collapse:collapse;">
                  <tr>
                    <td style="padding:6px 0;font-size:13px;color:#64748b;width:90px;vertical-align:top;"><strong>Nome:</strong></td>
                    <td style="padding:6px 0;font-size:14px;color:#0f172a;">${escapedName}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;font-size:13px;color:#64748b;vertical-align:top;"><strong>E-mail:</strong></td>
                    <td style="padding:6px 0;font-size:14px;color:#0f172a;">
                      <a href="mailto:${escapedEmail}" style="color:#0F264A;text-decoration:underline;">${escapedEmail}</a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;font-size:13px;color:#64748b;vertical-align:top;"><strong>Assunto:</strong></td>
                    <td style="padding:6px 0;font-size:14px;color:#0f172a;">${escapedSubject}</td>
                  </tr>
                </table>
                <div style="background-color:#f8fafc;border-left:3px solid #D4AF37;padding:14px 16px;border-radius:4px;font-size:14px;line-height:1.6;color:#1e293b;">
                  ${escapedMessageHtml}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:14px 24px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
                Use &ldquo;Responder&rdquo; no seu cliente de e-mail para responder diretamente a ${escapedName} (${escapedEmail}).
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: this.notifyEmail,
        replyTo: `"${safeNameHeader}" <${safeEmailHeader}>`,
        subject: `[Portal ASSEC] ${safeSubjectHeader}`,
        text: textBody,
        html: htmlBody,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown mail error';
      this.logger.error(
        `Failed to send contact notification email to ${this.notifyEmail}: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async sendPasswordResetEmail(data: PasswordResetMailPayload): Promise<void> {
    if (!this.transporter) {
      this.logger.warn(
        'SMTP transporter not configured; skipping password reset email.',
      );
      return;
    }

    const expiresInMinutes = data.expiresInMinutes ?? 30;
    const safeEmail = sanitizeHeaderValue(data.email);
    const escapedName = escapeHtml(data.name.trim() || 'Associado(a)');
    const escapedResetUrl = escapeHtml(data.resetUrl.trim());

    const textBody = [
      'ASSEC Ceará — Redefinição de Senha',
      '===================================',
      `Olá, ${sanitizeHeaderValue(data.name || 'Associado(a)')}.`,
      '',
      'Recebemos uma solicitação para redefinir a senha de acesso ao Portal ASSEC.',
      'Acesse o link abaixo para cadastrar uma nova senha:',
      data.resetUrl,
      '',
      `Este link é pessoal, de uso único e expira em ${expiresInMinutes} minutos.`,
      'Se você não solicitou esta alteração, ignore este e-mail com segurança.',
    ].join('\n');

    const htmlBody = `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background-color:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="background-color:#071A2D;padding:22px 24px;border-bottom:4px solid #D4AF37;">
                <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#D4AF37;font-weight:bold;">
                  ASSEC Ceará &bull; Segurança da Conta
                </p>
                <h1 style="margin:6px 0 0 0;font-size:19px;line-height:1.3;color:#ffffff;">
                  Redefinição de Senha
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 24px;font-size:14px;line-height:1.65;color:#1e293b;">
                <p style="margin:0 0 14px 0;">Olá, <strong>${escapedName}</strong>,</p>
                <p style="margin:0 0 18px 0;">
                  Recebemos uma solicitação para redefinir a senha da sua conta no <strong>Portal ASSEC</strong>. Clique no botão abaixo para criar uma nova senha:
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0;">
                  <tr>
                    <td align="center" style="border-radius:6px;background-color:#D4AF37;">
                      <a href="${escapedResetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:bold;color:#071A2D;text-decoration:none;border-radius:6px;">
                        Redefinir Minha Senha
                      </a>
                    </td>
                  </tr>
                </table>
                <div style="background-color:#f8fafc;border-left:3px solid #D4AF37;padding:12px 14px;border-radius:4px;font-size:12px;color:#475569;margin-bottom:16px;">
                  Este link é de <strong>uso único</strong> e expira em <strong>${expiresInMinutes} minutos</strong>.
                </div>
                <p style="margin:0 0 8px 0;font-size:12px;color:#64748b;">
                  Caso o botão não funcione, copie e cole este endereço no navegador:
                </p>
                <p style="margin:0;font-size:12px;word-break:break-all;">
                  <a href="${escapedResetUrl}" style="color:#0F264A;text-decoration:underline;">${escapedResetUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:14px 24px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
                Se você não solicitou a alteração da sua senha, desconsidere esta mensagem — sua senha atual permanecerá inalterada.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: safeEmail,
        subject: 'Redefinição de senha — Portal ASSEC',
        text: textBody,
        html: htmlBody,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown mail error';
      this.logger.error(
        `Failed to send password reset email: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
