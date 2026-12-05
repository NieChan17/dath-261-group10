import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { DatabaseService } from '../../database/database.service';
import { PasswordService } from './security/password.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Role } from '../../common/constants/roles.enum';
import {
  getJwtSecrets,
  isCookieSecure,
  isStrictEnvironment,
} from '../../common/config/security.config';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private db: DatabaseService,
    private passwordService: PasswordService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  async register(dto: RegisterDto, res: Response) {
    // 1. Check if email already exists
    const existing = await this.db.queryOne(
      'SELECT id FROM users WHERE email = $1',
      [dto.email.toLowerCase().trim()],
    );
    if (existing) {
      throw new ConflictException('Email này đã được đăng ký trong hệ thống');
    }

    // 2. Enforce public registration role allowlist (defense-in-depth against privilege escalation)
    const requestedRole = dto.role || Role.STUDENT;
    if (requestedRole !== Role.STUDENT && requestedRole !== Role.INSTRUCTOR) {
      throw new ForbiddenException(
        'Public registration is restricted to student or instructor roles',
      );
    }
    const roleRecord = await this.db.queryOne(
      'SELECT id, name FROM roles WHERE name = $1',
      [requestedRole],
    );
    if (!roleRecord) {
      throw new BadRequestException(`Vai trò '${requestedRole}' không tồn tại trong hệ thống`);
    }

    // 3. Hash password using Argon2/bcrypt
    const passwordHash = await this.passwordService.hashPassword(dto.password);

    // 4. Insert user
    const newUser = await this.db.queryOne(
      `INSERT INTO users (role_id, email, password_hash, full_name, avatar_url)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, full_name, avatar_url, created_at`,
      [
        roleRecord.id,
        dto.email.toLowerCase().trim(),
        passwordHash,
        dto.fullName.trim(),
        dto.avatarUrl || null,
      ],
    );

    if (!newUser) {
      throw new InternalServerErrorException('Không thể tạo tài khoản');
    }

    const userData = {
      id: newUser.id,
      email: newUser.email,
      fullName: newUser.full_name,
      role: roleRecord.name,
      avatarUrl: newUser.avatar_url,
      createdAt: newUser.created_at,
    };

    // 5. Generate tokens and set cookies
    const tokens = this.generateTokens(userData);
    this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return {
      success: true,
      message: 'Đăng ký tài khoản thành công',
      user: userData,
      accessToken: tokens.accessToken,
    };
  }

  async login(dto: LoginDto, res: Response) {
    // 1. Query user with role
    const user = await this.db.queryOne(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.avatar_url, u.created_at, r.name as role
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.email = $1`,
      [dto.email.toLowerCase().trim()],
    );

    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    // 2. Verify password with Argon2/bcrypt
    const isPasswordValid = await this.passwordService.verifyPassword(
      dto.password,
      user.password_hash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    const userData = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      avatarUrl: user.avatar_url,
      createdAt: user.created_at,
    };

    // 3. Generate tokens & set HttpOnly cookies
    const tokens = this.generateTokens(userData);
    this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return {
      success: true,
      message: 'Đăng nhập thành công',
      user: userData,
      accessToken: tokens.accessToken,
    };
  }

  async refreshToken(refreshToken: string | undefined, res: Response) {
    if (!refreshToken) {
      throw new UnauthorizedException('Không tìm thấy refresh token trong cookie');
    }

    try {
      const { refreshSecret } = getJwtSecrets(this.configService);

      const payload = this.jwtService.verify(refreshToken, {
        secret: refreshSecret,
      });

      const user = await this.db.queryOne(
        `SELECT u.id, u.email, u.full_name, u.avatar_url, u.created_at, r.name as role
         FROM users u
         JOIN roles r ON u.role_id = r.id
         WHERE u.id = $1`,
        [payload.sub],
      );

      if (!user) {
        throw new UnauthorizedException('Tài khoản không tồn tại');
      }

      const userData = {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        avatarUrl: user.avatar_url,
        createdAt: user.created_at,
      };

      const tokens = this.generateTokens(userData);
      this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

      return {
        success: true,
        message: 'Làm mới token thành công',
        accessToken: tokens.accessToken,
        user: userData,
      };
    } catch (err) {
      this.clearAuthCookies(res);
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }
  }

  logout(res: Response) {
    this.clearAuthCookies(res);
    return {
      success: true,
      message: 'Đăng xuất thành công, cookie đã được xóa an toàn',
    };
  }

  async getMe(userId: string) {
    const user = await this.db.queryOne(
      `SELECT u.id, u.email, u.full_name, u.avatar_url, u.created_at, r.name as role, r.permissions
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.id = $1`,
      [userId],
    );

    if (!user) {
      throw new UnauthorizedException('Không tìm thấy thông tin tài khoản');
    }

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        avatarUrl: user.avatar_url,
        createdAt: user.created_at,
        permissions: user.permissions,
      },
    };
  }

  /**
   * Generate a single-use SHA-256 hashed password reset token (15-minute TTL).
   * Always responds identically whether or not the email exists to prevent enumeration.
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const user = await this.db.queryOne<{ id: string; email: string }>(
      'SELECT id, email FROM users WHERE email = $1',
      [normalizedEmail],
    );

    const genericMessage =
      'If an account with that email exists, recovery instructions have been dispatched (expires in 15 minutes).';

    if (!user) {
      return {
        success: true,
        message: genericMessage,
        expiresInMinutes: 15,
      };
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = this.hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await this.db.transaction(async (client) => {
      await client.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
        [user.id],
      );
      await client.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [user.id, tokenHash, expiresAt],
      );
    });

    this.logger.log(`Password reset token issued for user ${user.id}`);

    const nodeEnv =
      this.configService.get<string>('NODE_ENV') ?? process.env.NODE_ENV;
    const isStrict = isStrictEnvironment(nodeEnv);

    return {
      success: true,
      message: genericMessage,
      expiresInMinutes: 15,
      ...(isStrict ? {} : { devResetToken: rawToken }),
    };
  }

  /**
   * Verify single-use recovery token and atomically update the user's password hash.
   */
  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashResetToken(dto.token.trim());
    const newPasswordHash = await this.passwordService.hashPassword(
      dto.newPassword,
    );

    await this.db.transaction(async (client) => {
      const tokenRes = await client.query<{
        id: string;
        user_id: string;
        expires_at: Date | string;
        used_at: Date | string | null;
      }>(
        `SELECT id, user_id, expires_at, used_at
         FROM password_reset_tokens
         WHERE token_hash = $1
         FOR UPDATE`,
        [tokenHash],
      );

      const tokenRow = tokenRes.rows[0];
      if (!tokenRow) {
        throw new BadRequestException('Invalid or expired password reset token');
      }
      if (tokenRow.used_at) {
        throw new BadRequestException('Password reset token has already been used');
      }
      if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
        throw new BadRequestException('Password reset token has expired');
      }

      await client.query(
        'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
        [newPasswordHash, tokenRow.user_id],
      );
      await client.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1',
        [tokenRow.id],
      );
    });

    return {
      success: true,
      message: 'Password has been reset successfully. You can now log in.',
    };
  }

  private hashResetToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  private generateTokens(user: { id: string; email: string; role: string; fullName: string }) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    };

    const { accessSecret, refreshSecret } = getJwtSecrets(this.configService);

    const accessToken = this.jwtService.sign(payload, {
      secret: accessSecret,
      expiresIn: this.configService.get<string>('JWT_EXPIRES_IN') || '1h',
    });

    const refreshToken = this.jwtService.sign(payload, {
      secret: refreshSecret,
      expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') || '7d',
    });

    return { accessToken, refreshToken };
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
    const secureCookie = isCookieSecure(this.configService);

    // Access Token Cookie (1 hour)
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 1000, // 1 hour
    });

    // Refresh Token Cookie (7 days)
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
  }

  private clearAuthCookies(res: Response) {
    const secureCookie = isCookieSecure(this.configService);
    res.clearCookie('access_token', {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      path: '/',
    });
    res.clearCookie('refresh_token', {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      path: '/',
    });
  }
}
