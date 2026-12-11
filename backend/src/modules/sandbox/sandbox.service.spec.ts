import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { Role } from '../../common/constants/roles.enum';
import { DockerExecutionResult, SandboxService } from './sandbox.service';

class TestableSandboxService extends SandboxService {
  public mockDockerRunner: jest.Mock<
    Promise<DockerExecutionResult>,
    [string, number, number, string | undefined]
  > = jest.fn();

  public mockProcessRunner: jest.Mock<
    Promise<DockerExecutionResult>,
    [string, string[], number, string | undefined]
  > = jest.fn();

  protected override runPythonInContainer(
    scriptContent: string,
    timeoutMs: number,
    memoryMb: number,
    stdin?: string,
  ): Promise<DockerExecutionResult> {
    return this.mockDockerRunner(scriptContent, timeoutMs, memoryMb, stdin);
  }

  protected override executeHostProcess(
    command: string,
    args: string[],
    timeoutMs: number,
    stdin?: string,
  ): Promise<DockerExecutionResult> {
    return this.mockProcessRunner(command, args, timeoutMs, stdin);
  }
}

describe('SandboxService', () => {
  let service: TestableSandboxService;
  let mockDb: {
    query: jest.Mock;
    queryOne: jest.Mock;
  };

  const sampleProblemRow = {
    id: 'd4000001-0000-0000-0000-000000000001',
    slug: 'asg-4',
    number_label: 'Problem 1.3',
    title: 'Balanced Array Partition & Subset Sum',
    subtitle: 'DP verification',
    description: 'Implement can_partition',
    category: 'Algorithms',
    difficulty: 'Easy',
    language: 'python',
    language_label: 'Python 3.11',
    time_limit_ms: 2000,
    memory_limit_mb: 128,
    starter_code: 'def can_partition(nums): return True',
    example_snippet: 'assert can_partition([1,5,11,5]) is True',
    test_cases: [
      {
        id: 1,
        name: 'Case 1: Standard',
        shortName: 'Case 1',
        seqLen: 'n=4',
        inputDescription: '[1,5,11,5]',
        callExpr: 'can_partition([1, 5, 11, 5])',
        expected: true,
      },
    ],
    is_executable_in_sandbox: true,
    course_id: null,
    order_index: 1,
  };

  beforeEach(async () => {
    mockDb = {
      query: jest.fn(),
      queryOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: SandboxService,
          useFactory: () => new TestableSandboxService(mockDb as unknown as DatabaseService),
        },
        {
          provide: DatabaseService,
          useValue: mockDb,
        },
      ],
    }).compile();

    service = module.get<TestableSandboxService>(SandboxService);
  });

  it('should list seeded coding problems ordered cleanly', async () => {
    mockDb.query.mockResolvedValueOnce([sampleProblemRow]);

    const res = await service.listProblems();

    expect(res.success).toBe(true);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].slug).toBe('asg-4');
  });

  it('should throw NotFoundException when problem slug/uuid does not exist', async () => {
    mockDb.queryOne.mockResolvedValueOnce(null);

    await expect(service.getProblem('non-existent')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should reject non-executable GPU/Triton problems cleanly', async () => {
    mockDb.queryOne.mockResolvedValueOnce({
      ...sampleProblemRow,
      id: 'd4000004-0000-0000-0000-000000000004',
      slug: 'asg-1',
      title: 'FlashAttention Tiling Kernel',
      is_executable_in_sandbox: false,
    });

    await expect(
      service.runCode({ problemId: 'asg-1', code: 'import triton' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should parse container test harness results cleanly on runCode', async () => {
    mockDb.queryOne.mockResolvedValueOnce(sampleProblemRow);
    const harnessPayload = JSON.stringify({
      results: [
        {
          id: 1,
          name: 'Case 1: Standard',
          shortName: 'Case 1',
          passed: true,
          seqLen: 'n=4',
          inputDescription: '[1,5,11,5]',
          details: {
            expected: 'true',
            received: 'true',
            delta: 'exact match',
            errorMsg: null,
            timeMs: 1.2,
          },
        },
      ],
    });
    service.mockDockerRunner.mockResolvedValueOnce({
      stdout: `debug trace\n__EDUPULSE_SANDBOX_JSON__:${harnessPayload}\n`,
      stderr: '',
      exitCode: 0,
      timedOut: false,
      executionTimeMs: 42,
    });

    const res = await service.runCode({
      problemId: 'asg-4',
      code: 'def can_partition(nums): print("debug trace"); return True',
    });

    expect(res.success).toBe(true);
    expect(res.data.status).toBe('passed');
    expect(res.data.passedCount).toBe(1);
    expect(res.data.totalCount).toBe(1);
    expect(res.data.stdout).toBe('debug trace');
    expect(service.mockDockerRunner).toHaveBeenCalledWith(
      expect.stringContaining('USER_CODE'),
      2000,
      128,
      undefined,
    );
  });

  it('should report timeout status when container execution times out', async () => {
    mockDb.queryOne.mockResolvedValueOnce(sampleProblemRow);
    service.mockDockerRunner.mockResolvedValueOnce({
      stdout: '',
      stderr: '',
      exitCode: null,
      timedOut: true,
      executionTimeMs: 2001,
    });

    const res = await service.runCode({
      problemId: 'asg-4',
      code: 'while True: pass',
    });

    expect(res.data.status).toBe('timeout');
    expect(res.data.timedOut).toBe(true);
    expect(res.data.testResults[0].passed).toBe(false);
  });

  it('should persist code submission record on submitCode', async () => {
    mockDb.queryOne
      .mockResolvedValueOnce(sampleProblemRow)
      .mockResolvedValueOnce({
        id: 'sub-uuid-1',
        problem_id: sampleProblemRow.id,
        language: 'python',
        source_code: 'def can_partition(nums): return True',
        passed_count: 1,
        total_count: 1,
        status: 'passed',
        execution_time_ms: 35,
        stdout: '',
        stderr: '',
        test_results: [],
        submitted_at: new Date().toISOString(),
      });

    service.mockDockerRunner.mockResolvedValueOnce({
      stdout: `__EDUPULSE_SANDBOX_JSON__:${JSON.stringify({
        results: [
          {
            id: 1,
            name: 'Case 1',
            shortName: 'Case 1',
            passed: true,
            seqLen: 'n=4',
            inputDescription: '',
            details: { expected: 'true', received: 'true', timeMs: 1.0 },
          },
        ],
      })}\n`,
      stderr: '',
      exitCode: 0,
      timedOut: false,
      executionTimeMs: 35,
    });

    const res = await service.submitCode(
      { problemId: 'asg-4', code: 'def can_partition(nums): return True' },
      {
        userId: 'student-1',
        email: 'student@edupulse.hcmut.edu.vn',
        role: Role.STUDENT,
        fullName: 'An Le',
      },
    );

    expect(res.success).toBe(true);
    expect(res.data.submission?.id).toBe('sub-uuid-1');
  });

  it('should invoke docker with mandatory security flags and surface 503 if docker daemon missing', async () => {
    const rawService = new (class extends SandboxService {
      public capturedArgs: string[] = [];
      protected override executeHostProcess(
        command: string,
        args: string[],
      ): Promise<DockerExecutionResult> {
        this.capturedArgs = args;
        return Promise.resolve({
          stdout: '',
          stderr: 'Cannot connect to the Docker daemon at npipe:////./pipe/docker_engine.',
          exitCode: 1,
          timedOut: false,
          executionTimeMs: 10,
        });
      }
    })(mockDb as unknown as DatabaseService);

    await expect(
      rawService.runCode({ code: 'print(123)' }),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(rawService.capturedArgs).toEqual(
      expect.arrayContaining([
        'run',
        '--rm',
        '--network',
        'none',
        '--cpus=0.5',
        '--memory=128m',
        '--memory-swap=128m',
        '--pids-limit=32',
        '--cap-drop=ALL',
        '--security-opt=no-new-privileges:true',
        '--read-only',
      ]),
    );
  });
});
