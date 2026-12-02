import { Test, TestingModule } from '@nestjs/testing';
import { ContactService } from './contact.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';

describe('ContactService', () => {
  let service: ContactService;

  const prismaMock = {
    contactMessage: {
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const mailServiceMock = {
    sendContactNotification: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContactService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: MailService,
          useValue: mailServiceMock,
        },
      ],
    }).compile();

    service = module.get<ContactService>(ContactService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should persist message in Prisma and trigger email notification', async () => {
    const payload = {
      name: 'Maria Silva',
      email: 'maria@example.com',
      subject: 'Dúvida sobre filiação',
      message: 'Gostaria de mais informações.',
    };
    const createdRecord = { id: 'msg-1', ...payload, read: false };
    prismaMock.contactMessage.create.mockResolvedValueOnce(createdRecord);

    const result = await service.createMessage(payload);

    expect(result).toEqual(createdRecord);
    expect(prismaMock.contactMessage.create).toHaveBeenCalledWith({
      data: payload,
    });
    expect(mailServiceMock.sendContactNotification).toHaveBeenCalledWith(
      payload,
    );
  });
});
