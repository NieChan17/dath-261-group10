import { APP_CONFIG } from '../constants';
import { ApiError } from '../api';

export interface AskCitationEvent {
  index: number;
  chunk_id: number;
  material_id: string;
  lesson_id: string | null;
  source_type: string;
  label: string;
  slide_no: number | null;
  page_no: number | null;
  ts_start: number | null;
  ts_end: number | null;
}

export interface AskDoneEvent {
  answer_id: string;
  in_scope: boolean;
  suggest_forum: boolean;
  mode: string;
}

export interface AskHandlers {
  onToken: (text: string) => void;
  onCitation: (citation: AskCitationEvent) => void;
  onDone: (done: AskDoneEvent) => void;
}

export async function askAi(courseId: string, question: string, handlers: AskHandlers): Promise<void> {
  const response = await fetch(`${APP_CONFIG.apiUrl}/v1/ai/ask`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ courseId, question }),
  });
  if (!response.ok || !response.body) {
    const errorBody = await response.json().catch(() => ({}));
    throw new ApiError(errorBody.message || `API error: ${response.statusText}`, response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let end = buffer.indexOf('\n\n');
    while (end !== -1) {
      dispatch(buffer.slice(0, end), handlers);
      buffer = buffer.slice(end + 2);
      end = buffer.indexOf('\n\n');
    }
  }
}

function dispatch(block: string, handlers: AskHandlers) {
  let event = 'message';
  const data: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
  }
  if (!data.length) return;
  const payload = JSON.parse(data.join('\n'));
  if (event === 'token') handlers.onToken(payload.text);
  else if (event === 'citation') handlers.onCitation(payload);
  else if (event === 'done') handlers.onDone(payload);
}
