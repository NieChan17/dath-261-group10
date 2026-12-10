import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, MaxLength } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({
    example: 'student@edupulse.hcmut.edu.vn',
    description: 'Verified email address to receive single-use reset instructions',
  })
  @IsEmail({}, { message: 'Invalid email address' })
  @MaxLength(255)
  email: string;
}
