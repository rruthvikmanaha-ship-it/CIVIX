import { auth } from './firebase';

export type AiAssistTask =
  | 'write_assist'
  | 'summarize'
  | 'translate'
  | 'recommend_department'
  | 'resolution_suggestions'
  | 'helpdesk';

export type AiProviderChoice = 'auto' | 'gemini' | 'cloudflare-workers-ai';

export interface AiAssistSuccess {
  ok: true;
  provider: 'gemini' | 'cloudflare-workers-ai';
  modelUsed: string;
  output: string;
  generatedAt: string;
}

export interface AiAssistFailure {
  ok: false;
  status: 'not_configured' | 'unauthorized' | 'rate_limited' | 'invalid_request' | 'failed';
  error: string;
  missingVars?: string[];
}

export type AiAssistResponse = AiAssistSuccess | AiAssistFailure;

export interface MultiProviderStatus {
  cloudflareWorkersAi: {
    configured: boolean;
    visionModel: string;
    fallbackVisionModel: string;
    textModel: string;
  };
  gemini: {
    configured: boolean;
    textModel: string;
  };
}

export async function runAiAssist(opts: {
  task: AiAssistTask;
  input: string;
  targetLanguage?: 'en' | 'kn';
  preferredProvider?: AiProviderChoice;
}): Promise<AiAssistResponse> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      status: 'unauthorized',
      error: 'Please sign in to use AI assistance.',
    };
  }

  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/ai/assist', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(opts),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      status?: AiAssistFailure['status'];
      provider?: 'gemini' | 'cloudflare-workers-ai';
      modelUsed?: string;
      output?: string;
      generatedAt?: string;
      error?: string;
      missingVars?: string[];
    };

    if (!res.ok || !data.ok || !data.output) {
      return {
        ok: false,
        status: data.status || (res.status === 503 ? 'not_configured' : 'failed'),
        error: data.error || 'AI service is currently unavailable. Manual entry remains open.',
        missingVars: data.missingVars,
      };
    }

    return {
      ok: true,
      provider: data.provider || 'gemini',
      modelUsed: data.modelUsed || 'unknown',
      output: data.output,
      generatedAt: data.generatedAt || new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      status: 'failed',
      error: 'Could not reach the AI server. You can continue manually.',
    };
  }
}

export async function fetchMultiProviderAiStatus(): Promise<MultiProviderStatus | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/ai/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { providers?: MultiProviderStatus };
    return data.providers || null;
  } catch {
    return null;
  }
}
