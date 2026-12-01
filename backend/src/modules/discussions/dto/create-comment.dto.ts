import { IsNotEmpty, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCommentDto {
  @ApiProperty({
    description: 'Nội dung bình luận hoặc câu trả lời',
    example: 'Bạn có thể xem lại chứng minh Lemma 1 tại Slide 12 nhé.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  content: string;

  @ApiPropertyOptional({
    description: 'ID của bình luận cha nếu là câu trả lời lồng nhau (nested reply)',
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  })
  @IsOptional()
  @IsUUID()
  parentId?: string;
}
