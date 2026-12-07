import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AskDto {
  @ApiProperty({ example: 'c0300100-0000-0000-0000-000000000001' })
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
    message: 'courseId must be a UUID',
  })
  courseId: string;

  @ApiProperty({ example: 'Mô hình thác nước có nhược điểm gì?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  question: string;
}
