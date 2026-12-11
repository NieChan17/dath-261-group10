import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AskDto } from './ask.dto';

describe('AskDto', () => {
  const check = (body: object) => validate(plainToInstance(AskDto, body));

  it('accepts the seeded course ids', async () => {
    const errors = await check({ courseId: 'c0300100-0000-0000-0000-000000000001', question: 'What is UML?' });
    expect(errors).toHaveLength(0);
  });

  it('rejects a course id that is not a UUID and an empty question', async () => {
    const errors = await check({ courseId: 'CO3001', question: '' });
    expect(errors.map((e) => e.property).sort()).toEqual(['courseId', 'question']);
  });
});
