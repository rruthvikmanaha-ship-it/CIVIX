import { auth } from './firebase';
import type { AiImageAnalysis, CivicAiCategory } from '../types/civix';

export interface AiServiceStatus {
  provider: 'cloudflare-workers-ai';
  providerLabel: string;
  configured: boolean;
  primaryModel: string;
  fallbackModel: string;
  missingVars: string[];
}

export interface AnalyzeImageSuccess {
  ok: true;
  analysis: AiImageAnalysis;
}

export interface AnalyzeImageError {
  ok: false;
  status: 'not_configured' | 'unauthorized' | 'rate_limited' | 'invalid_image' | 'failed';
  error: string;
  missingVars?: string[];
}

export type AnalyzeImageResponse = AnalyzeImageSuccess | AnalyzeImageError;

const MAX_DIMENSION = 1280;

export async function fileToAnalysisDataUrl(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Only JPG, PNG, and WebP images can be analysed.');
  }
  if (file.size <= 0 || file.size > 12 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 12 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  // Downscale large camera photos cleanly to keep payload fast and within the 8 MB limit
  if (file.size <= 1.5 * 1024 * 1024 && file.type !== 'image/webp') {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

async function getBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to use image analysis.');
  }
  return user.getIdToken();
}

export async function fetchAiServiceStatus(): Promise<AiServiceStatus | null> {
  try {
    const token = await getBearerToken();
    const res = await fetch('/api/ai/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as AiServiceStatus;
  } catch {
    return null;
  }
}

export async function analyzeCivicImage(
  file: File,
  optionalNote?: string
): Promise<AnalyzeImageResponse> {
  let token: string;
  try {
    token = await getBearerToken();
  } catch (err) {
    return {
      ok: false,
      status: 'unauthorized',
      error: err instanceof Error ? err.message : 'Sign-in required.',
    };
  }

  let imageDataUrl: string;
  try {
    imageDataUrl = await fileToAnalysisDataUrl(file);
  } catch (err) {
    return {
      ok: false,
      status: 'invalid_image',
      error: err instanceof Error ? err.message : 'Could not read image.',
    };
  }

  try {
    const res = await fetch('/api/ai/analyze-image', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        imageDataUrl,
        note: optionalNote?.trim().slice(0, 200) || '',
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      status?: string;
      error?: string;
      missingVars?: string[];
      provider?: 'cloudflare-workers-ai';
      modelUsed?: string;
      fallbackUsed?: boolean;
      analyzedAt?: string;
      result?: {
        issueIdentified: string;
        category: CivicAiCategory;
        severity: 'Low' | 'Medium' | 'High' | 'Unclear' | null;
        description: string;
        recommendedAction: string;
        confirmedObservations: string[];
        possibleInterpretations: string[];
        isUnclear: boolean;
        imageQualityNote: string;
        confidence: number | null;
      };
    };

    if (!res.ok || !data.ok || !data.result) {
      return {
        ok: false,
        status:
          (data.status as AnalyzeImageError['status']) ||
          (res.status === 503
            ? 'not_configured'
            : res.status === 429
              ? 'rate_limited'
              : res.status === 401
                ? 'unauthorized'
                : 'failed'),
        error: data.error || 'Image analysis failed. You can continue submitting manually.',
        missingVars: data.missingVars,
      };
    }

    return {
      ok: true,
      analysis: {
        provider: 'cloudflare-workers-ai',
        model: data.modelUsed || '@cf/qwen/qwen3.8-27b',
        fallbackUsed: Boolean(data.fallbackUsed),
        status: 'completed',
        analyzedAt: data.analyzedAt || new Date().toISOString(),
        issueIdentified: data.result.issueIdentified,
        category: data.result.category,
        severity: data.result.severity,
        description: data.result.description,
        recommendedAction: data.result.recommendedAction,
        confirmedObservations: data.result.confirmedObservations,
        possibleInterpretations: data.result.possibleInterpretations,
        isUnclear: data.result.isUnclear,
        imageQualityNote: data.result.imageQualityNote,
        confidence:
          typeof data.result.confidence === 'number' ? data.result.confidence : null,
      },
    };
  } catch {
    return {
      ok: false,
      status: 'failed',
      error: 'Could not reach the image analysis server. You can continue submitting manually.',
    };
  }
}
