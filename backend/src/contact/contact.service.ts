import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class ContactService {
  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
  ) {}

  async createMessage(data: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) {
    const saved = await this.prisma.contactMessage.create({
      data,
    });

    void this.mailService.sendContactNotification(data);

    return saved;
  }

  async getMessages() {
    return this.prisma.contactMessage.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateReadStatus(id: string, read: boolean) {
    return this.prisma.contactMessage.update({
      where: { id },
      data: { read },
    });
  }

  async deleteMessage(id: string) {
    return this.prisma.contactMessage.delete({
      where: { id },
    });
  }
}
