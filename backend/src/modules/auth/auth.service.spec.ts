import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { DatabaseService } from '../../database/database.service';
import { PasswordService } from './security/password.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Response } from 'express';
import { Role } from '../../common/constants/roles.enum';

describe('AuthService', () => {
  let service: AuthService;
  let mockDb: {
    query: jest.Mock;
    queryOne: jest.Mock;
    transaction: jest.Mock;
  };
  let mockClient: {
    query: jest.Mock;
  };
  let mockPasswordService: {
    hashPassword: jest.Mock;
    verifyPassword: jest.Mock;
  };
  let mockJwtService: {
    sign: jest.Mock;
    verify: jest.Mock;
  };
  let mockConfigService: {
    get: jest.Mock;
  };
  let mockResponse: Partial<Response>;

  beforeEach(async () => {
    mockClient = {
      query: jest.fn(),
    };
    mockDb = {
      query: jest.fn(),
      queryOne: jest.fn(),
      transaction: jest.fn(async (cb) => cb(mockClient)),
    };
    mockPasswordService = {
      hashPassword: jest.fn().mockResolvedValue('hashed_pw'),
      verifyPassword: jest.fn(),
    };
    mockJwtService = {
      sign: jest.fn().mockReturnValue('mock.jwt.token'),
      verify: jest.fn(),
    };
    mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'NODE_ENV') return 'development';
        if (key === 'JWT_SECRET') return 'test_secret';
        if (key === 'JWT_EXPIRES_IN') return '1h';
        return null;
      }),
    };
    mockResponse = {
      cookie: jest.fn(),
      clearCookie: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: mockDb },
        { provide: PasswordService, useValue: mockPasswordService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('should throw ConflictException if email exists', async () => {
      mockDb.queryOne.mockResolvedValueOnce({ id: 'existing-id' });

      await expect(
        service.register(
          { email: 'test@example.com', password: 'password', fullName: 'Test' },
          mockResponse as Response,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should register successfully and set HttpOnly cookies', async () => {
      mockDb.queryOne
        .mockResolvedValueOnce(null) // no existing email
        .mockResolvedValueOnce({ id: 'role-student-id', name: 'student' }) // role found
        .mockResolvedValueOnce({
          id: 'new-user-id',
          email: 'test@example.com',
          full_name: 'Test Student',
          avatar_url: null,
          created_at: new Date(),
        }); // user inserted

      const result = await service.register(
        { email: 'test@example.com', password: 'password', fullName: 'Test Student' },
        mockResponse as Response,
      );

      expect(result.success).toBe(true);
      expect(result.user.email).toBe('test@example.com');
      expect(result.accessToken).toBe('mock.jwt.token');
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'access_token',
        'mock.jwt.token',
        expect.objectContaining({ httpOnly: true }),
      );
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'mock.jwt.token',
        expect.objectContaining({ httpOnly: true }),
      );
    });

    it('should reject public admin role registration (privilege escalation guard)', async () => {
      mockDb.queryOne.mockResolvedValueOnce(null); // no existing email

      await expect(
        service.register(
          {
            email: 'attacker@example.com',
            password: 'Password@123',
            fullName: 'Attacker',
            role: Role.ADMIN,
          },
          mockResponse as Response,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('login', () => {
    it('should throw UnauthorizedException if user not found', async () => {
      mockDb.queryOne.mockResolvedValueOnce(null);

      await expect(
        service.login(
          { email: 'notfound@example.com', password: 'password' },
          mockResponse as Response,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if password incorrect', async () => {
      mockDb.queryOne.mockResolvedValueOnce({
        id: 'user-id',
        email: 'test@example.com',
        password_hash: 'hashed_pw',
      });
      mockPasswordService.verifyPassword.mockResolvedValueOnce(false);

      await expect(
        service.login(
          { email: 'test@example.com', password: 'wrong' },
          mockResponse as Response,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should login successfully and set HttpOnly cookies', async () => {
      mockDb.queryOne.mockResolvedValueOnce({
        id: 'user-id',
        email: 'test@example.com',
        password_hash: 'hashed_pw',
        full_name: 'Test Student',
        role: 'student',
        avatar_url: null,
        created_at: new Date(),
      });
      mockPasswordService.verifyPassword.mockResolvedValueOnce(true);

      const result = await service.login(
        { email: 'test@example.com', password: 'correct' },
        mockResponse as Response,
      );

      expect(result.success).toBe(true);
      expect(result.user.id).toBe('user-id');
      expect(mockResponse.cookie).toHaveBeenCalledTimes(2);
    });
  });

  describe('logout', () => {
    it('should clear cookies on logout', () => {
      const result = service.logout(mockResponse as Response);
      expect(result.success).toBe(true);
      expect(mockResponse.clearCookie).toHaveBeenCalledWith(
        'access_token',
        expect.anything(),
      );
      expect(mockResponse.clearCookie).toHaveBeenCalledWith(
        'refresh_token',
        expect.anything(),
      );
    });
  });

  describe('forgotPassword', () => {
    it('should return generic success without DB insert when email is unknown', async () => {
      mockDb.queryOne.mockResolvedValueOnce(null);

      const result = await service.forgotPassword({ email: 'unknown@example.com' });

      expect(result.success).toBe(true);
      expect(result.expiresInMinutes).toBe(15);
      expect((result as any).devResetToken).toBeUndefined();
      expect(mockDb.transaction).not.toHaveBeenCalled();
    });

    it('should store SHA-256 hashed token in transaction and expose devResetToken only outside production', async () => {
      mockDb.queryOne.mockResolvedValueOnce({
        id: 'student-1',
        email: 'student@edupulse.hcmut.edu.vn',
      });
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await service.forgotPassword({
        email: 'Student@edupulse.hcmut.edu.vn ',
      });

      expect(result.success).toBe(true);
      expect(typeof result.devResetToken).toBe('string');
      expect(mockClient.query).toHaveBeenCalledTimes(2);
      const insertedHash = mockClient.query.mock.calls[1][1][1];
      const expectedHash = crypto
        .createHash('sha256')
        .update(result.devResetToken as string)
        .digest('hex');
      expect(insertedHash).toBe(expectedHash);
    });
  });

  describe('resetPassword', () => {
    it('should update password hash and mark token used when valid', async () => {
      mockClient.query
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'token-row-1',
              user_id: 'student-1',
              expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
              used_at: null,
            },
          ],
        })
        .mockResolvedValue({ rows: [] });

      const result = await service.resetPassword({
        token: 'raw-valid-token',
        newPassword: 'NewStrong@123',
      });

      expect(result.success).toBe(true);
      expect(mockPasswordService.hashPassword).toHaveBeenCalledWith('NewStrong@123');
      expect(mockClient.query).toHaveBeenCalledWith(
        'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
        ['hashed_pw', 'student-1'],
      );
    });

    it('should reject expired or already used reset tokens', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'token-row-2',
            user_id: 'student-1',
            expires_at: new Date(Date.now() - 1000).toISOString(),
            used_at: null,
          },
        ],
      });

      await expect(
        service.resetPassword({
          token: 'expired-token',
          newPassword: 'NewStrong@123',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
