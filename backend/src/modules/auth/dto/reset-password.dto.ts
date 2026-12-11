import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({
    example: 'a1b2c3d4e5f6...',
    description: 'Single-use recovery token dispatched for password reset',
  })
  @IsString()
  @IsNotEmpty({ message: 'Reset token is required' })
  @MaxLength(255)
  token: string;

  @ApiProperty({
    example: 'NewStudent@123456',
    description: 'Strong new password (minimum 8 chars, including uppercase, lowercase, and digit)',
    minLength: 8,
  })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @MaxLength(128, { message: 'Password must not exceed 128 characters' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'Password must include at least one uppercase letter, one lowercase letter, and one digit',
  })
  newPassword: string;
}
