import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const DEFAULT_PRIMARY_MODEL = '@cf/qwen/qwen3.8-27b';
const DEFAULT_FALLBACK_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded
const REQUEST_TIMEOUT_MS = 25_000;
const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const ALLOWED_CIVIC_CATEGORIES = [
  'Road damage and potholes',
  'Broken streetlights',
  'Garbage accumulation',
  'Drainage and sewage problems',
  'Water leakage',
  'Damaged footpaths',
  'Public infrastructure damage',
  'Public safety concerns',
  'Other issues',
] as const;

type CivicAiCategory = (typeof ALLOWED_CIVIC_CATEGORIES)[number];
type AiSeverity = 'Low' | 'Medium' | 'High' | 'Unclear' | null;

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  verifiedUser?: VerifiedUser;
}

interface ParsedAiResult {
  issueIdentified: string;
  category: CivicAiCategory;
  severity: AiSeverity;
  description: string;
  recommendedAction: string;
  confirmedObservations: string[];
  possibleInterpretations: string[];
  isUnclear: boolean;
  imageQualityNote: string;
  confidence: number | null;
}

function loadFirebaseProjectId(): string {
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return (parsed.projectId || '').trim();
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

// ---------------------------------------------------------------------------
// Firebase ID Token Verification (RS256 via Google public JWKS — no IAM needed)
// ---------------------------------------------------------------------------

interface JwkKey {
  kid?: string;
  kty?: string;
  n?: string;
  e?: string;
  [key: string]: unknown;
}

let cachedJwks: { keys: Map<string, crypto.KeyObject>; expiresAt: number } = {
  keys: new Map(),
  expiresAt: 0,
};

async function getGooglePublicKey(kid: string): Promise<crypto.KeyObject | null> {
  const now = Date.now();
  if (cachedJwks.expiresAt > now && cachedJwks.keys.has(kid)) {
    return cachedJwks.keys.get(kid) || null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(GOOGLE_JWKS_URL, { signal: controller.signal });
    if (!res.ok) return null;
    const cacheHeader = res.headers.get('cache-control') || '';
    const maxAgeMatch = cacheHeader.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.min(3600, Math.max(60, Number(maxAgeMatch[1]))) : 300;
    const body = (await res.json()) as { keys?: JwkKey[] };
    const map = new Map<string, crypto.KeyObject>();
    for (const jwk of body.keys || []) {
      if (jwk.kid && jwk.kty === 'RSA' && jwk.n && jwk.e) {
        const keyObj = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
        map.set(jwk.kid, keyObj);
      }
    }
    cachedJwks = { keys: map, expiresAt: now + maxAgeSec * 1000 };
    return map.get(kid) || null;
  } finally {
    clearTimeout(timer);
  }
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  return Buffer.from(pad ? normalized + '='.repeat(4 - pad) : normalized, 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (
    payload.iss !== expectedIssuer ||
    payload.aud !== FIREBASE_PROJECT_ID ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    return null;
  }

  const publicKey = await getGooglePublicKey(header.kid);
  if (!publicKey) return null;

  const signedContent = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = base64UrlDecode(sigB64);
  const ok = crypto.verify('RSA-SHA256', signedContent, publicKey, signature);
  if (!ok) return null;

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: Boolean(payload.email_verified),
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      status: 'unauthorized',
      error: 'Authentication required. Please sign in to analyse images.',
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({
      ok: false,
      status: 'unauthorized',
      error: 'Invalid authentication token.',
    });
    return;
  }

  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      res.status(401).json({
        ok: false,
        status: 'unauthorized',
        error: 'Session token expired or invalid. Please sign in again.',
      });
      return;
    }
    req.verifiedUser = user;
    next();
  } catch {
    res.status(401).json({
      ok: false,
      status: 'unauthorized',
      error: 'Could not verify user authentication.',
    });
  }
}

// ---------------------------------------------------------------------------
// Per-User Rate Limiting
// ---------------------------------------------------------------------------

const rateBucket = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBucket.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

// ---------------------------------------------------------------------------
// Image Validation (MIME type + decoded size + magic bytes)
// ---------------------------------------------------------------------------

function validateImageDataUrl(
  rawUrl: unknown
): { ok: true; mimeType: string; dataUrl: string; byteLength: number } | { ok: false; error: string } {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('data:image/')) {
    return { ok: false, error: 'Please provide a valid JPG, PNG, or WebP image file.' };
  }

  const match = rawUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    return { ok: false, error: 'Unsupported image format. Only JPG, PNG, and WebP are accepted.' };
  }

  const mimeType = match[1];
  const base64Clean = match[2].replace(/\s+/g, '');
  let decoded: Buffer;
  try {
    decoded = Buffer.from(base64Clean, 'base64');
  } catch {
    return { ok: false, error: 'Image data could not be decoded.' };
  }

  if (decoded.length < 16) {
    return { ok: false, error: 'The uploaded image file appears empty or corrupted.' };
  }
  if (decoded.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'Image exceeds the 8 MB maximum size for analysis.' };
  }

  // Verify magic bytes match claimed MIME type
  const isJpeg = decoded[0] === 0xff && decoded[1] === 0xd8 && decoded[2] === 0xff;
  const isPng =
    decoded[0] === 0x89 &&
    decoded[1] === 0x50 &&
    decoded[2] === 0x4e &&
    decoded[3] === 0x47;
  const isWebp =
    decoded[0] === 0x52 &&
    decoded[1] === 0x49 &&
    decoded[2] === 0x46 &&
    decoded[3] === 0x46 &&
    decoded[8] === 0x57 &&
    decoded[9] === 0x45 &&
    decoded[10] === 0x42 &&
    decoded[11] === 0x50;

  if (
    (mimeType === 'image/jpeg' && !isJpeg) ||
    (mimeType === 'image/png' && !isPng) ||
    (mimeType === 'image/webp' && !isWebp)
  ) {
    return { ok: false, error: 'File contents do not match the declared image format.' };
  }

  return {
    ok: true,
    mimeType,
    dataUrl: `data:${mimeType};base64,${base64Clean}`,
    byteLength: decoded.length,
  };
}

// ---------------------------------------------------------------------------
// Cloudflare Workers AI Invocation & Strict Grounded Parsing
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = [
  'You are an objective civic image inspection assistant for CIVIX, a municipal complaint platform.',
  'Analyse ONLY what is clearly visible inside the uploaded photograph.',
  'Strict rules:',
  '1. Describe only visible evidence; do not assume hidden causes or off-camera context.',
  '2. Never invent exact numeric measurements (width, depth, liters, distance) from ordinary photos.',
  '3. Never make definitive engineering or safety certifications; use cautious wording like "may require inspection".',
  '4. Distinguish confirmed visual observations from possible interpretations.',
  '5. If the image is blurry, too dark, obstructed, or unrelated to civic infrastructure, set isUnclear=true and category="Other issues", severity="Unclear".',
  '6. Do NOT invent confidence percentages or fake numeric scores.',
  '7. Return ONLY valid JSON (no markdown fences, no commentary outside JSON) with these exact keys:',
  '{',
  '  "issueIdentified": "short 2-5 word label",',
  '  "category": one of ["Road damage and potholes", "Broken streetlights", "Garbage accumulation", "Drainage and sewage problems", "Water leakage", "Damaged footpaths", "Public infrastructure damage", "Public safety concerns", "Other issues"],',
  '  "severity": one of ["Low", "Medium", "High", "Unclear", null],',
  '  "description": "1-2 objective sentences describing visible evidence only",',
  '  "recommendedAction": "1 concise next-step recommendation (e.g., Inspection required by Public Works.)",',
  '  "confirmedObservations": ["bullet 1", "bullet 2"],',
  '  "possibleInterpretations": ["possible interpretation 1"],',
  '  "isUnclear": boolean,',
  '  "imageQualityNote": "short note on photo clarity or empty string if clear"',
  '}',
].join('\n');

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const direct = JSON.parse(cleaned);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Attempt extracting outermost JSON object
  }

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const sliced = JSON.parse(cleaned.slice(start, end + 1));
    if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
      return sliced as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeStringArray(val: unknown, maxItems = 4, maxLen = 180): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, maxLen))
    .slice(0, maxItems);
}

function normalizeCategory(val: unknown): CivicAiCategory {
  if (typeof val !== 'string') return 'Other issues';
  const trimmed = val.trim();
  const exact = ALLOWED_CIVIC_CATEGORIES.find(
    (c) => c.toLowerCase() === trimmed.toLowerCase()
  );
  if (exact) return exact;

  const lower = trimmed.toLowerCase();
  if (lower.includes('pothole') || lower.includes('road')) return 'Road damage and potholes';
  if (lower.includes('streetlight') || lower.includes('light') || lower.includes('lamp')) {
    return 'Broken streetlights';
  }
  if (lower.includes('garbage') || lower.includes('trash') || lower.includes('waste') || lower.includes('litter')) {
    return 'Garbage accumulation';
  }
  if (lower.includes('drain') || lower.includes('sew')) return 'Drainage and sewage problems';
  if (lower.includes('leak') || lower.includes('water') || lower.includes('pipe')) return 'Water leakage';
  if (lower.includes('footpath') || lower.includes('sidewalk') || lower.includes('pavement')) {
    return 'Damaged footpaths';
  }
  if (lower.includes('safety') || lower.includes('hazard')) return 'Public safety concerns';
  if (lower.includes('infrastructure') || lower.includes('bench') || lower.includes('sign') || lower.includes('bridge')) {
    return 'Public infrastructure damage';
  }
  return 'Other issues';
}

function normalizeSeverity(val: unknown): AiSeverity {
  if (typeof val !== 'string') return null;
  const lower = val.trim().toLowerCase();
  if (lower === 'low') return 'Low';
  if (lower === 'medium' || lower === 'moderate') return 'Medium';
  if (lower === 'high' || lower === 'severe' || lower === 'critical') return 'High';
  if (lower === 'unclear') return 'Unclear';
  return null;
}

function extractConfidenceFromLogprobs(choice: unknown): number | null {
  if (!choice || typeof choice !== 'object') return null;
  const logprobs = (choice as { logprobs?: { content?: Array<{ logprob?: number }> } }).logprobs;
  if (!logprobs || !Array.isArray(logprobs.content) || logprobs.content.length === 0) {
    return null;
  }
  const vals = logprobs.content
    .map((t) => t?.logprob)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v <= 0);
  if (vals.length === 0) return null;
  const avgLogProb = vals.reduce((a, b) => a + b, 0) / vals.length;
  const prob = Math.exp(avgLogProb);
  if (!Number.isFinite(prob)) return null;
  return Math.max(0, Math.min(100, Math.round(prob * 100)));
}

interface CloudflareCallOutcome {
  ok: true;
  parsed: ParsedAiResult;
  model: string;
}

interface CloudflareCallError {
  ok: false;
  httpStatus: number;
  error: string;
  retryableWithFallback: boolean;
}

async function callCloudflareVisionModel(opts: {
  accountId: string;
  apiToken: string;
  model: string;
  imageDataUrl: string;
  userHint: string;
}): Promise<CloudflareCallOutcome | CloudflareCallError> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    opts.accountId
  )}/ai/v1/chat/completions`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const promptText = opts.userHint
    ? `Inspect this civic photograph objectively and return the requested JSON. Optional citizen note (verify strictly against the image): ${opts.userHint.slice(0, 200)}`
    : 'Inspect this civic photograph objectively and return the requested JSON.';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: opts.model,
        temperature: 0.1,
        max_tokens: 700,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: promptText },
              {
                type: 'image_url',
                image_url: { url: opts.imageDataUrl },
              },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        httpStatus: 502,
        error:
          'Cloudflare Workers AI rejected the API token. Verify CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN permissions.',
        retryableWithFallback: false,
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        httpStatus: 429,
        error: 'Cloudflare Workers AI rate limit reached. Please wait briefly and try again.',
        retryableWithFallback: true,
      };
    }

    const bodyText = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status >= 500 ? 502 : 400,
        error: `Cloudflare Workers AI (${opts.model}) returned HTTP ${response.status}.`,
        retryableWithFallback: true,
      };
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(bodyText) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        httpStatus: 502,
        error: 'Cloudflare Workers AI returned an unreadable response.',
        retryableWithFallback: true,
      };
    }

    // Extract text content from OpenAI-compatible choices or native Cloudflare result.response
    let rawContent = '';
    let confidence: number | null = null;
    if (Array.isArray(payload.choices) && payload.choices.length > 0) {
      const choice = payload.choices[0] as {
        message?: { content?: string | Array<{ type?: string; text?: string }> };
      };
      confidence = extractConfidenceFromLogprobs(choice);
      const msgContent = choice?.message?.content;
      if (typeof msgContent === 'string') {
        rawContent = msgContent;
      } else if (Array.isArray(msgContent)) {
        rawContent = msgContent
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('\n');
      }
    } else if (
      payload.result &&
      typeof payload.result === 'object' &&
      typeof (payload.result as { response?: unknown }).response === 'string'
    ) {
      rawContent = (payload.result as { response: string }).response;
    }

    if (!rawContent.trim()) {
      return {
        ok: false,
        httpStatus: 502,
        error: `Model ${opts.model} returned an empty analysis response.`,
        retryableWithFallback: true,
      };
    }

    const obj = extractJsonObject(rawContent);
    if (!obj) {
      return {
        ok: false,
        httpStatus: 502,
        error: `Model ${opts.model} did not return structured JSON.`,
        retryableWithFallback: true,
      };
    }

    const isUnclear = Boolean(obj.isUnclear);
    const parsed: ParsedAiResult = {
      issueIdentified: clampString(obj.issueIdentified, 80) || (isUnclear ? 'Unclear Image' : 'Visual Inspection Needed'),
      category: normalizeCategory(obj.category),
      severity: isUnclear ? 'Unclear' : normalizeSeverity(obj.severity),
      description: clampString(obj.description, 450) || 'Unable to confirm specific civic damage from the visible content.',
      recommendedAction:
        clampString(obj.recommendedAction, 220) || 'Manual review and field inspection required.',
      confirmedObservations: sanitizeStringArray(obj.confirmedObservations),
      possibleInterpretations: sanitizeStringArray(obj.possibleInterpretations),
      isUnclear,
      imageQualityNote: clampString(obj.imageQualityNote, 220),
      confidence,
    };

    return { ok: true, parsed, model: opts.model };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        httpStatus: 504,
        error: `Cloudflare Workers AI (${opts.model}) timed out after ${REQUEST_TIMEOUT_MS / 1000}s.`,
        retryableWithFallback: true,
      };
    }
    return {
      ok: false,
      httpStatus: 502,
      error: `Failed to reach Cloudflare Workers AI (${opts.model}).`,
      retryableWithFallback: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------

function getAiConfig() {
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const primaryModel = (process.env.CLOUDFLARE_VISION_MODEL || DEFAULT_PRIMARY_MODEL).trim();
  const fallbackModel = (
    process.env.CLOUDFLARE_FALLBACK_VISION_MODEL || DEFAULT_FALLBACK_MODEL
  ).trim();
  const cfTextModel = (process.env.CLOUDFLARE_TEXT_MODEL || '@cf/meta/llama-3.1-8b-instruct').trim();
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiTextModel = (process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen').trim();

  const missingVars: string[] = [];
  if (!accountId) missingVars.push('CLOUDFLARE_ACCOUNT_ID');
  if (!apiToken) missingVars.push('CLOUDFLARE_API_TOKEN');

  const cfConfigured = Boolean(accountId && apiToken);
  const geminiConfigured = Boolean(geminiApiKey);

  return {
    accountId,
    apiToken,
    primaryModel,
    fallbackModel,
    cfTextModel,
    geminiApiKey,
    geminiTextModel,
    missingVars,
    configured: cfConfigured,
    cfConfigured,
    geminiConfigured,
    anyTextProviderConfigured: cfConfigured || geminiConfigured,
  };
}

type AssistTask =
  | 'write_assist'
  | 'summarize'
  | 'translate'
  | 'recommend_department'
  | 'resolution_suggestions'
  | 'helpdesk';

const ASSIST_PROMPTS: Record<AssistTask, string> = {
  write_assist:
    'You are a civic writing assistant for CIVIX. Rewrite the citizen complaint draft into a clear, factual, polite municipal complaint suitable for department review. Keep ONLY facts the citizen provided. Do not invent measurements, dates, names, or locations. Return plain text only (2-4 concise sentences).',
  summarize:
    'You are a municipal triage assistant for CIVIX. Summarize the complaint details below in 2 concise bullet-free sentences highlighting the reported issue, location, urgency, and current status. Stick strictly to provided facts.',
  translate:
    'You are an accurate English-Kannada municipal translator for CIVIX. Translate the text strictly into the requested target language while keeping reference codes, numbers, and proper street names intact. Return only the translation.',
  recommend_department:
    'You are a municipal routing assistant for CIVIX. Recommend the single best department from: Public Works Department, Electrical & Lighting Wing, Water Supply & Sewerage, Municipal Sanitation Dept., Civic Safety Division, Revenue Department, Horticulture Department, General Civic Desk. Provide the exact department name on the first line followed by one short sentence explaining why based solely on the complaint text.',
  resolution_suggestions:
    'You are a municipal operations advisor for CIVIX. Provide 3 concise, practical field inspection and resolution steps for officers based strictly on the complaint details. Do not invent legal citations or guaranteed timelines.',
  helpdesk:
    'You are the CIVIX Citizen Helpdesk assistant. Answer concisely and politely about filing complaints, tracking status, SLA escalation, photo verification, work orders, wards, and civic procedures. Do not invent real-time personal complaint data or ticket IDs.',
};

async function callGeminiText(opts: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  input: string;
}): Promise<{ ok: true; text: string; model: string } | { ok: false; error: string }> {
  try {
    const ai = new GoogleGenAI({ apiKey: opts.apiKey });
    const interaction = await ai.interactions.create({
      model: opts.model,
      system_instruction: opts.systemInstruction,
      input: opts.input,
      store: false,
    });
    const outputs = interaction.outputs ?? [];
    const textParts: string[] = [];
    for (const part of outputs) {
      if (part && part.type === 'text' && typeof part.text === 'string') {
        textParts.push(part.text);
      }
    }
    const text = textParts.join('\n').trim();
    if (!text) {
      return { ok: false, error: `Gemini (${opts.model}) returned an empty response.` };
    }
    return { ok: true, text, model: opts.model };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gemini request failed.',
    };
  }
}

async function callCloudflareText(opts: {
  accountId: string;
  apiToken: string;
  model: string;
  systemInstruction: string;
  input: string;
}): Promise<{ ok: true; text: string; model: string } | { ok: false; error: string }> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    opts.accountId
  )}/ai/v1/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: opts.model,
        temperature: 0.2,
        max_tokens: 550,
        messages: [
          { role: 'system', content: opts.systemInstruction },
          { role: 'user', content: opts.input },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Cloudflare Workers AI (${opts.model}) returned HTTP ${res.status}.` };
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      result?: { response?: string };
    };
    const text = (
      data.choices?.[0]?.message?.content ||
      data.result?.response ||
      ''
    ).trim();
    if (!text) {
      return { ok: false, error: `Cloudflare Workers AI (${opts.model}) returned an empty response.` };
    }
    return { ok: true, text, model: opts.model };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Cloudflare text request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  // Authenticated status check (returns zero secrets)
  app.get('/api/ai/status', requireAuth, (_req: AuthedRequest, res: Response) => {
    const cfg = getAiConfig();
    res.json({
      provider: 'cloudflare-workers-ai',
      providerLabel: 'Cloudflare Workers AI',
      configured: cfg.configured,
      primaryModel: cfg.primaryModel,
      fallbackModel: cfg.fallbackModel,
      missingVars: cfg.missingVars,
      providers: {
        cloudflareWorkersAi: {
          configured: cfg.cfConfigured,
          visionModel: cfg.primaryModel,
          fallbackVisionModel: cfg.fallbackModel,
          textModel: cfg.cfTextModel,
        },
        gemini: {
          configured: cfg.geminiConfigured,
          textModel: cfg.geminiTextModel,
        },
      },
    });
  });

  // Modular multi-provider AI text assistant endpoint
  app.post('/api/ai/assist', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.verifiedUser;
    if (!user) {
      res.status(401).json({ ok: false, status: 'unauthorized', error: 'Sign-in required.' });
      return;
    }

    if (!checkRateLimit(`assist:${user.uid}`, 30, 60_000)) {
      res.status(429).json({
        ok: false,
        status: 'rate_limited',
        error: 'Too many AI requests. Please wait briefly and try again.',
      });
      return;
    }

    const body = (req.body || {}) as {
      task?: unknown;
      input?: unknown;
      targetLanguage?: unknown;
      preferredProvider?: unknown;
    };

    const task = typeof body.task === 'string' ? body.task : '';
    if (!(task in ASSIST_PROMPTS)) {
      res.status(400).json({ ok: false, status: 'invalid_request', error: 'Unsupported AI task.' });
      return;
    }

    const rawInput = typeof body.input === 'string' ? body.input.trim().slice(0, 3000) : '';
    if (!rawInput) {
      res.status(400).json({
        ok: false,
        status: 'invalid_request',
        error: 'Please enter text for the assistant to process.',
      });
      return;
    }

    const cfg = getAiConfig();
    if (!cfg.anyTextProviderConfigured) {
      res.status(503).json({
        ok: false,
        status: 'not_configured',
        missingVars: ['GEMINI_API_KEY', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'],
        error:
          'No AI text provider is currently configured on the server. Add GEMINI_API_KEY or Cloudflare Workers AI credentials in Settings > Secrets. Manual complaint workflows remain fully available.',
      });
      return;
    }

    const targetLang =
      body.targetLanguage === 'kn' ? 'Kannada (ಕನ್ನಡ)' : 'English';
    const userPrompt =
      task === 'translate'
        ? `Target language: ${targetLang}\n\nText to translate:\n${rawInput}`
        : rawInput;

    const preferred =
      body.preferredProvider === 'cloudflare-workers-ai' || body.preferredProvider === 'gemini'
        ? body.preferredProvider
        : 'auto';

    const order: Array<'gemini' | 'cloudflare-workers-ai'> =
      preferred === 'cloudflare-workers-ai'
        ? ['cloudflare-workers-ai', 'gemini']
        : ['gemini', 'cloudflare-workers-ai'];

    const errors: string[] = [];
    for (const provider of order) {
      if (provider === 'gemini' && cfg.geminiConfigured) {
        const out = await callGeminiText({
          apiKey: cfg.geminiApiKey,
          model: cfg.geminiTextModel,
          systemInstruction: ASSIST_PROMPTS[task as AssistTask],
          input: userPrompt,
        });
        if (out.ok) {
          res.json({
            ok: true,
            status: 'completed',
            task,
            provider: 'gemini',
            modelUsed: out.model,
            output: out.text,
            generatedAt: new Date().toISOString(),
          });
          return;
        }
        errors.push(out.error);
      }
      if (provider === 'cloudflare-workers-ai' && cfg.cfConfigured) {
        const out = await callCloudflareText({
          accountId: cfg.accountId,
          apiToken: cfg.apiToken,
          model: cfg.cfTextModel,
          systemInstruction: ASSIST_PROMPTS[task as AssistTask],
          input: userPrompt,
        });
        if (out.ok) {
          res.json({
            ok: true,
            status: 'completed',
            task,
            provider: 'cloudflare-workers-ai',
            modelUsed: out.model,
            output: out.text,
            generatedAt: new Date().toISOString(),
          });
          return;
        }
        errors.push(out.error);
      }
    }

    res.status(502).json({
      ok: false,
      status: 'failed',
      error: `All configured AI providers failed (${errors.join(' | ')}). You can continue manually.`,
    });
  });

  // Real Cloudflare Workers AI image analysis endpoint
  app.post('/api/ai/analyze-image', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.verifiedUser;
    if (!user) {
      res.status(401).json({ ok: false, status: 'unauthorized', error: 'Sign-in required.' });
      return;
    }

    // Rate limit per authenticated user
    if (!checkRateLimit(`uid:${user.uid}`, 15, 60_000)) {
      res.status(429).json({
        ok: false,
        status: 'rate_limited',
        error: 'Too many image analysis requests. Please wait a minute and try again.',
      });
      return;
    }

    const cfg = getAiConfig();
    if (!cfg.configured) {
      res.status(503).json({
        ok: false,
        status: 'not_configured',
        provider: 'cloudflare-workers-ai',
        model: cfg.primaryModel,
        missingVars: cfg.missingVars,
        error: `Cloudflare Workers AI is not configured. Missing server environment variable(s): ${cfg.missingVars.join(
          ', '
        )}. Add them in Settings > Secrets (or .env) to enable live image analysis.`,
      });
      return;
    }

    const body = (req.body || {}) as { imageDataUrl?: unknown; note?: unknown };
    const validated = validateImageDataUrl(body.imageDataUrl);
    if (!validated.ok) {
      res.status(400).json({
        ok: false,
        status: 'invalid_image',
        error: validated.error,
      });
      return;
    }

    const userHint = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

    // 1. Try primary vision model (@cf/qwen/qwen3.8-27b)
    const primaryAttempt = await callCloudflareVisionModel({
      accountId: cfg.accountId,
      apiToken: cfg.apiToken,
      model: cfg.primaryModel,
      imageDataUrl: validated.dataUrl,
      userHint,
    });

    if (primaryAttempt.ok) {
      res.json({
        ok: true,
        status: 'completed',
        provider: 'cloudflare-workers-ai',
        modelUsed: primaryAttempt.model,
        fallbackUsed: false,
        analyzedAt: new Date().toISOString(),
        result: primaryAttempt.parsed,
      });
      return;
    }

    // 2. Fallback to alternative vision model (@cf/meta/llama-3.2-11b-vision-instruct) when appropriate
    if (
      primaryAttempt.retryableWithFallback &&
      cfg.fallbackModel &&
      cfg.fallbackModel !== cfg.primaryModel
    ) {
      const fallbackAttempt = await callCloudflareVisionModel({
        accountId: cfg.accountId,
        apiToken: cfg.apiToken,
        model: cfg.fallbackModel,
        imageDataUrl: validated.dataUrl,
        userHint,
      });

      if (fallbackAttempt.ok) {
        res.json({
          ok: true,
          status: 'completed',
          provider: 'cloudflare-workers-ai',
          modelUsed: fallbackAttempt.model,
          fallbackUsed: true,
          analyzedAt: new Date().toISOString(),
          result: fallbackAttempt.parsed,
        });
        return;
      }

      res.status(fallbackAttempt.httpStatus).json({
        ok: false,
        status: 'failed',
        provider: 'cloudflare-workers-ai',
        model: cfg.fallbackModel,
        error: `${fallbackAttempt.error} (Primary model ${cfg.primaryModel} also failed: ${primaryAttempt.error}) You can continue submitting the complaint manually.`,
      });
      return;
    }

    res.status(primaryAttempt.httpStatus).json({
      ok: false,
      status: 'failed',
      provider: 'cloudflare-workers-ai',
      model: cfg.primaryModel,
      error: `${primaryAttempt.error} You can continue submitting the complaint manually.`,
    });
  });

  // Unknown API routes return structured 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (indexFile.startsWith(distDir + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    const cfg = getAiConfig();
    console.log(
      `[CIVIX] Server listening on http://localhost:${PORT} (Cloudflare Workers AI configured: ${cfg.configured})`
    );
  });
}

startServer().catch((err) => {
  console.error('[CIVIX] Fatal server startup error:', err);
  process.exit(1);
});
