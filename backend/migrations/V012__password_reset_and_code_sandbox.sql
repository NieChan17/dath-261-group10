-- ==============================================================================
-- V012: Password Reset Tokens & Docker Code Sandbox Problems / Submissions
-- ==============================================================================

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id
    ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at
    ON password_reset_tokens(expires_at);

CREATE TABLE IF NOT EXISTS code_problems (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(100) NOT NULL UNIQUE,
    number_label VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    subtitle TEXT,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    difficulty VARCHAR(20) NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
    language VARCHAR(50) NOT NULL DEFAULT 'python',
    language_label VARCHAR(100) NOT NULL DEFAULT 'Python 3.11',
    time_limit_ms INTEGER NOT NULL DEFAULT 2000 CHECK (time_limit_ms > 0 AND time_limit_ms <= 10000),
    memory_limit_mb INTEGER NOT NULL DEFAULT 128 CHECK (memory_limit_mb > 0 AND memory_limit_mb <= 512),
    starter_code TEXT NOT NULL,
    example_snippet TEXT,
    test_cases JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_executable_in_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
    course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
    order_index INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_code_problems_slug ON code_problems(slug);
CREATE INDEX IF NOT EXISTS idx_code_problems_course_id ON code_problems(course_id);

CREATE TABLE IF NOT EXISTS code_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id UUID NOT NULL REFERENCES code_problems(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    language VARCHAR(50) NOT NULL DEFAULT 'python',
    source_code TEXT NOT NULL,
    passed_count INTEGER NOT NULL DEFAULT 0,
    total_count INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(40) NOT NULL CHECK (status IN ('passed', 'failed', 'runtime_error', 'timeout', 'sandbox_unavailable')),
    execution_time_ms INTEGER NOT NULL DEFAULT 0,
    stdout TEXT,
    stderr TEXT,
    test_results JSONB NOT NULL DEFAULT '[]'::jsonb,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_code_submissions_problem_student
    ON code_submissions(problem_id, student_id, submitted_at DESC);

-- Seed starter coding problems aligned with EduPulse sandbox labs
INSERT INTO code_problems (
    id,
    slug,
    number_label,
    title,
    subtitle,
    description,
    category,
    difficulty,
    language,
    language_label,
    time_limit_ms,
    memory_limit_mb,
    starter_code,
    example_snippet,
    test_cases,
    is_executable_in_sandbox,
    course_id,
    order_index
)
VALUES
(
    'd4000001-0000-0000-0000-000000000001',
    'asg-4',
    'Problem 1.3',
    'Balanced Array Partition & Subset Sum',
    'Dynamic programming subset sum verification in isolated Python 3.11 sandbox',
    'Implement `can_partition(nums: list[int]) -> bool` returning `True` if `nums` can be partitioned into two subsets with equal sum, and `False` otherwise. Runs inside the isolated Docker Python 3.11 sandbox.',
    'Algorithms',
    'Easy',
    'python',
    'Python 3.11',
    2000,
    128,
    E'def can_partition(nums: list[int]) -> bool:\n    total = sum(nums)\n    if total % 2 != 0:\n        return False\n    target = total // 2\n    dp = {0}\n    for num in nums:\n        dp |= {s + num for s in dp if s + num <= target}\n    return target in dp\n',
    E'assert can_partition([1, 5, 11, 5]) is True\nassert can_partition([1, 2, 3, 5]) is False',
    '[
      {"id": 1, "name": "Case 1: Standard Equal Split [1, 5, 11, 5]", "shortName": "Case 1: Standard", "seqLen": "n=4", "inputDescription": "nums = [1, 5, 11, 5] -> [1,5,5] & [11]", "callExpr": "can_partition([1, 5, 11, 5])", "expected": true},
      {"id": 2, "name": "Case 2: Odd Total Rejected [1, 2, 3, 5]", "shortName": "Case 2: Odd Sum", "seqLen": "n=4", "inputDescription": "nums = [1, 2, 3, 5] -> total=11 (odd)", "callExpr": "can_partition([1, 2, 3, 5])", "expected": false},
      {"id": 3, "name": "Case 3: Even Total Unsplittable [2, 2, 3, 5]", "shortName": "Case 3: Edge Trap", "seqLen": "n=4", "inputDescription": "nums = [2, 2, 3, 5] -> total=12, no sum=6 subset", "callExpr": "can_partition([2, 2, 3, 5])", "expected": false},
      {"id": 4, "name": "Case 4: Larger Balanced Vector", "shortName": "Case 4: Scale n=8", "seqLen": "n=8", "inputDescription": "nums = [3, 1, 1, 2, 2, 1, 4, 4] -> sum=18", "callExpr": "can_partition([3, 1, 1, 2, 2, 1, 4, 4])", "expected": true}
    ]'::jsonb,
    TRUE,
    NULL,
    1
),
(
    'd4000002-0000-0000-0000-000000000002',
    'asg-5',
    'Problem 2.4',
    'Sliding Window Rate Limiter Guard',
    'Security throttling window check for microservice API gateway',
    'Implement `count_allowed_requests(timestamps: list[int], window_sec: int, max_requests: int) -> int` that processes sorted UNIX timestamps in seconds and returns how many requests are permitted under a sliding window limit.',
    'Distributed Systems',
    'Medium',
    'python',
    'Python 3.11',
    2000,
    128,
    E'from collections import deque\n\ndef count_allowed_requests(timestamps: list[int], window_sec: int, max_requests: int) -> int:\n    accepted = deque()\n    allowed = 0\n    for ts in timestamps:\n        while accepted and ts - accepted[0] >= window_sec:\n            accepted.popleft()\n        if len(accepted) < max_requests:\n            accepted.append(ts)\n            allowed += 1\n    return allowed\n',
    E'assert count_allowed_requests([1, 2, 3, 4, 11], 10, 3) == 4',
    '[
      {"id": 1, "name": "Case 1: Burst Within Window", "shortName": "Case 1: Burst", "seqLen": "n=5", "inputDescription": "timestamps=[1,2,3,4,11], window=10, limit=3", "callExpr": "count_allowed_requests([1, 2, 3, 4, 11], 10, 3)", "expected": 4},
      {"id": 2, "name": "Case 2: Exact Boundary Eviction", "shortName": "Case 2: Boundary", "seqLen": "n=4", "inputDescription": "timestamps=[0,5,10,15], window=10, limit=2", "callExpr": "count_allowed_requests([0, 5, 10, 15], 10, 2)", "expected": 4},
      {"id": 3, "name": "Case 3: Zero Limit Rejects All", "shortName": "Case 3: Zero Limit", "seqLen": "n=3", "inputDescription": "timestamps=[1,2,3], window=5, limit=0", "callExpr": "count_allowed_requests([1, 2, 3], 5, 0)", "expected": 0},
      {"id": 4, "name": "Case 4: Empty Traffic", "shortName": "Case 4: Empty", "seqLen": "n=0", "inputDescription": "timestamps=[], window=60, limit=10", "callExpr": "count_allowed_requests([], 60, 10)", "expected": 0}
    ]'::jsonb,
    TRUE,
    (SELECT id FROM courses WHERE id = 'c0300100-0000-0000-0000-000000000001'),
    2
),
(
    'd4000003-0000-0000-0000-000000000003',
    'asg-6',
    'Problem 3.1',
    'Cosine Similarity Top-K Vector Ranker',
    'Dense retrieval scoring helper for Applied RAG pipelines',
    'Implement `top_k_indices(query: list[float], docs: list[list[float]], k: int) -> list[int]` returning the indices of the `k` most similar document vectors using cosine similarity (rounded for deterministic tie-breaking by smaller index).',
    'Transformers & RAG',
    'Medium',
    'python',
    'Python 3.11',
    2000,
    128,
    E'import math\n\ndef _cosine(a: list[float], b: list[float]) -> float:\n    dot = sum(x * y for x, y in zip(a, b))\n    na = math.sqrt(sum(x * x for x in a))\n    nb = math.sqrt(sum(y * y for y in b))\n    if na == 0.0 or nb == 0.0:\n        return 0.0\n    return dot / (na * nb)\n\ndef top_k_indices(query: list[float], docs: list[list[float]], k: int) -> list[int]:\n    scored = [(_cosine(query, doc), idx) for idx, doc in enumerate(docs)]\n    scored.sort(key=lambda item: (-round(item[0], 9), item[1]))\n    return [idx for _, idx in scored[:max(0, k)]]\n',
    E'assert top_k_indices([1.0, 0.0], [[0.0, 1.0], [1.0, 0.0]], 1) == [1]',
    '[
      {"id": 1, "name": "Case 1: Orthogonal vs Aligned", "shortName": "Case 1: Aligned", "seqLen": "dim=2", "inputDescription": "query=[1,0], docs=[[0,1],[1,0],[0.8,0.6]], k=2", "callExpr": "top_k_indices([1.0, 0.0], [[0.0, 1.0], [1.0, 0.0], [0.8, 0.6]], 2)", "expected": [1, 2]},
      {"id": 2, "name": "Case 2: Zero Norm Vector Guard", "shortName": "Case 2: Zero Norm", "seqLen": "dim=2", "inputDescription": "query=[1,1], docs=[[0,0],[1,1]], k=2", "callExpr": "top_k_indices([1.0, 1.0], [[0.0, 0.0], [1.0, 1.0]], 2)", "expected": [1, 0]},
      {"id": 3, "name": "Case 3: Negative Correlation Last", "shortName": "Case 3: Negative", "seqLen": "dim=2", "inputDescription": "query=[1,0], docs=[[-1,0],[0.5,0.5]], k=2", "callExpr": "top_k_indices([1.0, 0.0], [[-1.0, 0.0], [0.5, 0.5]], 2)", "expected": [1, 0]},
      {"id": 4, "name": "Case 4: k=0 Returns Empty", "shortName": "Case 4: k=0", "seqLen": "k=0", "inputDescription": "query=[1,0], docs=[[1,0]], k=0", "callExpr": "top_k_indices([1.0, 0.0], [[1.0, 0.0]], 0)", "expected": []}
    ]'::jsonb,
    TRUE,
    (SELECT id FROM courses WHERE id = 'c0401000-0000-0000-0000-000000000001'),
    3
),
(
    'd4000004-0000-0000-0000-000000000004',
    'asg-1',
    'Problem 4.2',
    'FlashAttention Tiling Kernel',
    'Fused GPU forward attention tiling with online softmax scaling (Reference Preview)',
    'Standard multi-head attention materializes a full N x N attention matrix in HBM causing an O(N^2) memory bottleneck. Inspect the Triton SRAM tiling skeleton below (GPU CUDA runtime required for Triton execution; falls back cleanly to demo telemetry in CPU-only containers).',
    'GPU Systems',
    'Hard',
    'python',
    'Python (Triton 2.1)',
    2000,
    128,
    E'import triton\nimport triton.language as tl\nimport torch\n\n# FlashAttention-2 Forward Tiling Kernel\n@triton.jit\ndef _fwd_kernel(\n    Q, K, V, sm_scale,\n    L, Out,\n    stride_qz, stride_qh, stride_qm, stride_qk,\n    stride_kz, stride_kh, stride_kn, stride_kk,\n    stride_vz, stride_vh, stride_vn, stride_vk,\n    Z, H, N_CTX,\n    BLOCK_M: tl.constexpr, BLOCK_DMODEL: tl.constexpr,\n    BLOCK_N: tl.constexpr\n):\n    start_m = tl.program_id(0)\n    offs_m = start_m * BLOCK_M + tl.arange(0, BLOCK_M)\n    offs_n = tl.arange(0, BLOCK_N)\n    offs_d = tl.arange(0, BLOCK_DMODEL)\n    m_i = tl.zeros([BLOCK_M], dtype=tl.float32) - float("inf")\n    l_i = tl.zeros([BLOCK_M], dtype=tl.float32)\n    acc = tl.zeros([BLOCK_M, BLOCK_DMODEL], dtype=tl.float32)\n    q = tl.load(Q + offs_m[:, None] * stride_qm + offs_d[None, :] * stride_qk)\n    for start_n in range(0, (start_m + 1) * BLOCK_M, BLOCK_N):\n        k = tl.load(K + (start_n + offs_n[:, None]) * stride_kn + offs_d[None, :] * stride_kk)\n        qk = tl.zeros([BLOCK_M, BLOCK_N], dtype=tl.float32)\n        qk += tl.dot(q, tl.trans(k)) * sm_scale\n        pass\n',
    E'Q = torch.randn((2, 8, 512, 64), device=''cuda'')\nK = torch.randn((2, 8, 512, 64), device=''cuda'')\nV = torch.randn((2, 8, 512, 64), device=''cuda'')\nassert torch.allclose(out_triton, out_ref, atol=1e-3)',
    '[
      {"id": 1, "name": "Case 1: Standard Tile [B=2, H=4, N=512]", "shortName": "Case 1: Standard", "seqLen": "seq_len=512", "inputDescription": "B=2, H=4, N=512, D=64 on CUDA (FP16 precision)"},
      {"id": 2, "name": "Case 2: 2048 Context Length", "shortName": "Case 2: 2048 Len", "seqLen": "seq_len=2048", "inputDescription": "B=1, H=8, N=2048, D=128 multi-tile pipeline"},
      {"id": 3, "name": "Case 3: Causal Masking (seq_len=768)", "shortName": "Case 3: Causal Mask", "seqLen": "seq_len=768", "inputDescription": "B=2, H=8, N=768, D=64 causal lower-triangular mask"},
      {"id": 4, "name": "Case 4: Stress Memory Alignment", "shortName": "Case 4: Stress Align", "seqLen": "BLOCK_M=128", "inputDescription": "Odd sequence length boundary padding alignment test"}
    ]'::jsonb,
    FALSE,
    NULL,
    4
)
ON CONFLICT (id) DO NOTHING;
