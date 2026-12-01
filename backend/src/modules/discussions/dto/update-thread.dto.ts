import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateThreadDto {
  @ApiPropertyOptional({ description: 'Tiêu đề mới của chủ đề thảo luận' })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional({ description: 'Nội dung mới của chủ đề thảo luận' })
  @IsOptional()
  @IsString()
  @MinLength(10)
  content?: string;
}
