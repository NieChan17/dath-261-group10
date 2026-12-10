import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class RunCodeDto {
  @ApiPropertyOptional({
    example: 'asg-4',
    description: 'Optional coding problem UUID or slug to run automated test cases against',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  problemId?: string;

  @ApiPropertyOptional({
    example: 'python',
    enum: ['python'],
    default: 'python',
    description: 'Sandbox execution runtime language',
  })
  @IsOptional()
  @IsIn(['python'], { message: 'Only isolated Python runtime is supported' })
  language?: string = 'python';

  @ApiProperty({
    example: 'def can_partition(nums):\n    return False',
    description: 'Source code to execute inside the hardened Docker sandbox',
  })
  @IsString()
  @IsNotEmpty({ message: 'Code cannot be empty' })
  @MaxLength(50000, { message: 'Code must not exceed 50,000 characters' })
  code: string;

  @ApiPropertyOptional({
    example: '1 5 11 5',
    description: 'Optional stdin for freeform execution when problemId is omitted',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  stdin?: string;
}
