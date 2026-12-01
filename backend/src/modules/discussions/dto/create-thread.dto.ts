import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateThreadDto {
  @ApiProperty({
    description: 'Tiêu đề chủ đề thảo luận',
    example: 'Làm thế nào để tính ma trận xoay trong RoPE?',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(255)
  title: string;

  @ApiProperty({
    description: 'Nội dung chi tiết câu hỏi hoặc vấn đề cần trao đổi',
    example: 'Em chưa hiểu rõ đoạn nhân ma trận trực giao ở công thức (4.2)...',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  content: string;
}
