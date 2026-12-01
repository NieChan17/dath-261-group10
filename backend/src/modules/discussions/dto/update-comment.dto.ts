import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateCommentDto {
  @ApiProperty({ description: 'Nội dung cập nhật của bình luận' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  content: string;
}
