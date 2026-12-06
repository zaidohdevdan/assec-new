import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('MailService', () => {
  const createTransportMock = nodemailer.createTransport as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const buildService = async (
    env: Record<string, string | undefined>,
  ): Promise<MailService> => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => env[key]),
          },
        },
      ],
    }).compile();

    return module.get<MailService>(MailService);
  };

  it('should remain a no-op when SMTP_PASS is missing', async () => {
    const service = await buildService({
      SMTP_HOST: 'smtp.hostinger.com',
      SMTP_PORT: '465',
      SMTP_USER: 'contato@assecce.com.br',
      SMTP_PASS: '',
    });

    expect(createTransportMock).not.toHaveBeenCalled();

    await expect(
      service.sendContactNotification({
        name: 'João',
        email: 'joao@example.com',
        subject: 'Teste',
        message: 'Olá',
      }),
    ).resolves.toBeUndefined();
  });

  it('should send formatted notification email with sanitized headers and escaped HTML', async () => {
    const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'ok-1' });
    createTransportMock.mockReturnValue({ sendMail: sendMailMock });

    const service = await buildService({
      SMTP_HOST: 'smtp.hostinger.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'contato@assecce.com.br',
      SMTP_PASS: 'super-secret',
      SMTP_FROM: 'Portal ASSEC <contato@assecce.com.br>',
      CONTACT_NOTIFY_EMAIL: 'contato@assecce.com.br',
    });

    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.hostinger.com',
        port: 465,
        secure: true,
        auth: {
          user: 'contato@assecce.com.br',
          pass: 'super-secret',
        },
      }),
    );

    await service.sendContactNotification({
      name: 'João\r\nBcc: evil@attacker.com',
      email: 'joao@example.com\r\n',
      subject: 'Pré-Associação\r\nInjected: header',
      message: '<script>alert("xss")</script>\nLinha 2',
    });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mailOptions = sendMailMock.mock.calls[0][0];

    expect(mailOptions.from).toBe('Portal ASSEC <contato@assecce.com.br>');
    expect(mailOptions.to).toBe('contato@assecce.com.br');
    expect(mailOptions.replyTo).not.toMatch(/[\r\n]/);
    expect(mailOptions.subject).toBe(
      '[Portal ASSEC] Pré-Associação Injected: header',
    );
    expect(mailOptions.subject).not.toMatch(/[\r\n]/);
    expect(mailOptions.html).toContain(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;<br />Linha 2',
    );
    expect(mailOptions.html).not.toContain('<script>');
  });

  it('should swallow sendMail errors without throwing', async () => {
    const sendMailMock = jest
      .fn()
      .mockRejectedValue(new Error('SMTP connection timeout'));
    createTransportMock.mockReturnValue({ sendMail: sendMailMock });

    const service = await buildService({
      SMTP_USER: 'contato@assecce.com.br',
      SMTP_PASS: 'super-secret',
    });

    await expect(
      service.sendContactNotification({
        name: 'Maria',
        email: 'maria@example.com',
        subject: 'Contato',
        message: 'Mensagem',
      }),
    ).resolves.toBeUndefined();
  });

  it('should send password reset email with escaped name and reset URL', async () => {
    const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'ok-reset' });
    createTransportMock.mockReturnValue({ sendMail: sendMailMock });

    const service = await buildService({
      SMTP_USER: 'contato@assecce.com.br',
      SMTP_PASS: 'super-secret',
    });

    await service.sendPasswordResetEmail({
      name: 'Carlos <Silva>',
      email: 'carlos@example.com\r\n',
      resetUrl: 'https://assecce.com.br/redefinir-senha?token=abc123',
      expiresInMinutes: 30,
    });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mailOptions = sendMailMock.mock.calls[0][0];
    expect(mailOptions.to).toBe('carlos@example.com');
    expect(mailOptions.subject).toBe('Redefinição de senha — Portal ASSEC');
    expect(mailOptions.html).toContain('Carlos &lt;Silva&gt;');
    expect(mailOptions.html).toContain(
      'https://assecce.com.br/redefinir-senha?token=abc123',
    );
    expect(mailOptions.text).toContain('30 minutos');
  });
});
