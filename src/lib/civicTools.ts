import QRCode from 'qrcode';
import {
  Complaint,
  ComplaintCategory,
  DEPARTMENT_BY_CATEGORY,
} from '../types/civix';

// ---------------------------------------------------------------------------
// 1. Real Client-Side Image Quality Checker (pixel luminance + blur variance)
// ---------------------------------------------------------------------------

export interface ImageQualityReport {
  width: number;
  height: number;
  brightness: number; // 0-255
  sharpnessVariance: number;
  rating: 'Good' | 'Fair' | 'Needs Retake';
  issues: string[];
}

export async function checkImageQuality(file: File): Promise<ImageQualityReport | null> {
  if (!file.type.startsWith('image/')) return null;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('load failed'));
      el.src = url;
    });

    const width = img.naturalWidth;
    const height = img.naturalHeight;

    // Sample down to max 220px wide for fast Laplacian variance computation
    const sampleW = Math.min(220, Math.max(32, width));
    const sampleH = Math.max(32, Math.round((height / Math.max(1, width)) * sampleW));
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

    const gray = new Float32Array(sampleW * sampleH);
    let sumLum = 0;
    for (let i = 0; i < sampleW * sampleH; i++) {
      const lum = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      gray[i] = lum;
      sumLum += lum;
    }
    const brightness = Math.round(sumLum / (sampleW * sampleH));

    // Discrete 4-neighbor Laplacian variance for sharpness
    let sumLap = 0;
    let sumLapSq = 0;
    let count = 0;
    for (let y = 1; y < sampleH - 1; y++) {
      for (let x = 1; x < sampleW - 1; x++) {
        const idx = y * sampleW + x;
        const lap =
          gray[idx - 1] + gray[idx + 1] + gray[idx - sampleW] + gray[idx + sampleW] - 4 * gray[idx];
        sumLap += lap;
        sumLapSq += lap * lap;
        count++;
      }
    }
    const meanLap = sumLap / Math.max(1, count);
    const sharpnessVariance = Math.round(sumLapSq / Math.max(1, count) - meanLap * meanLap);

    const issues: string[] = [];
    if (width < 480 || height < 360) issues.push('Low resolution (may miss civic damage details).');
    if (brightness < 48) issues.push('Photo appears very dark; try brighter lighting or flash.');
    if (brightness > 225) issues.push('Photo appears overexposed / washed out.');
    if (sharpnessVariance < 45) issues.push('Image looks blurry; hold steady and retake if possible.');

    const rating: ImageQualityReport['rating'] =
      issues.length >= 2 || sharpnessVariance < 22 || brightness < 32
        ? 'Needs Retake'
        : issues.length === 1
          ? 'Fair'
          : 'Good';

    return { width, height, brightness, sharpnessVariance, rating, issues };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------
// 2. Duplicate Complaint Detection (keyword overlap + category + proximity)
// ---------------------------------------------------------------------------

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function tokenize(text: string): Set<string> {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'have', 'has', 'are', 'was',
    'been', 'very', 'there', 'here', 'road', 'street', 'area', 'issue', 'problem', 'please',
  ]);
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
  return new Set(words);
}

export interface DuplicateMatch {
  complaint: Complaint;
  scorePct: number;
  reasons: string[];
}

export function findDuplicateComplaints(
  draft: {
    title: string;
    description: string;
    location: string;
    category: ComplaintCategory;
    latitude?: number | null;
    longitude?: number | null;
  },
  existing: Complaint[]
): DuplicateMatch[] {
  const draftTokens = tokenize(`${draft.title} ${draft.description} ${draft.location}`);
  if (draftTokens.size === 0 && !draft.latitude) return [];

  const matches: DuplicateMatch[] = [];

  for (const c of existing) {
    if (c.status === 'Rejected') continue;
    const reasons: string[] = [];
    let score = 0;

    if (c.category === draft.category) {
      score += 0.25;
      reasons.push('Same category');
    }

    const otherTokens = tokenize(`${c.title} ${c.description} ${c.location}`);
    if (draftTokens.size > 0 && otherTokens.size > 0) {
      let overlap = 0;
      for (const tok of draftTokens) {
        if (otherTokens.has(tok)) overlap++;
      }
      const jaccard = overlap / Math.max(1, draftTokens.size + otherTokens.size - overlap);
      if (jaccard >= 0.16) {
        score += Math.min(0.55, jaccard * 1.15);
        reasons.push(`${overlap} matching keywords`);
      }
    }

    if (
      typeof draft.latitude === 'number' &&
      typeof draft.longitude === 'number' &&
      typeof c.latitude === 'number' &&
      typeof c.longitude === 'number'
    ) {
      const dist = haversineMeters(draft.latitude, draft.longitude, c.latitude, c.longitude);
      if (dist <= 350) {
        score += 0.35;
        reasons.push(`${Math.round(dist)}m away`);
      }
    }

    if (score >= 0.45 && reasons.length >= 2) {
      matches.push({
        complaint: c,
        scorePct: Math.min(99, Math.round(score * 100)),
        reasons,
      });
    }
  }

  return matches.sort((a, b) => b.scorePct - a.scorePct).slice(0, 3);
}

// ---------------------------------------------------------------------------
// 3. Deterministic Department Recommendation Fallback (clearly rule-based)
// ---------------------------------------------------------------------------

export function recommendDepartmentRuleBased(text: string): {
  category: ComplaintCategory;
  department: string;
  matchedKeyword: string;
} | null {
  const lower = text.toLowerCase();
  const rules: Array<{ category: ComplaintCategory; keywords: string[] }> = [
    { category: 'Street Lighting', keywords: ['streetlight', 'street light', 'lamp', 'pole', 'dark', 'bulb', 'power'] },
    { category: 'Water & Drainage', keywords: ['water', 'leak', 'pipe', 'sewage', 'drain', 'overflow', 'gutter', 'manhole'] },
    { category: 'Sanitation & Waste', keywords: ['garbage', 'trash', 'waste', 'bin', 'dump', 'litter', 'cleaning', 'sweep'] },
    { category: 'Roads & Infrastructure', keywords: ['pothole', 'road', 'asphalt', 'footpath', 'sidewalk', 'pavement', 'bridge', 'crack'] },
    { category: 'Public Safety', keywords: ['hazard', 'unsafe', 'fire', 'accident', 'wire', 'electric shock', 'danger', 'stray'] },
    { category: 'Parks & Trees', keywords: ['tree', 'branch', 'park', 'garden', 'fallen', 'grass'] },
    { category: 'Revenue & Land', keywords: ['tax', 'property', 'khata', 'encroach', 'land', 'license'] },
  ];

  for (const rule of rules) {
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) {
        return {
          category: rule.category,
          department: DEPARTMENT_BY_CATEGORY[rule.category],
          matchedKeyword: kw,
        };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 4. Complaint Trend Prediction (real timestamps only — no fake forecasts)
// ---------------------------------------------------------------------------

export interface TrendBucket {
  label: string;
  count: number;
}

export interface ComplaintTrendSummary {
  sufficient: boolean;
  buckets: TrendBucket[];
  direction: 'Rising' | 'Steady' | 'Declining';
  projectedNextWeek: number;
  topCategory: string;
}

export function computeComplaintTrends(complaints: Complaint[]): ComplaintTrendSummary {
  if (complaints.length < 3) {
    return {
      sufficient: false,
      buckets: [],
      direction: 'Steady',
      projectedNextWeek: 0,
      topCategory: '—',
    };
  }

  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const buckets: TrendBucket[] = [];

  for (let i = 3; i >= 0; i--) {
    const start = now - (i + 1) * weekMs;
    const end = now - i * weekMs;
    const count = complaints.filter((c) => c.registeredAtMs >= start && c.registeredAtMs < end).length;
    buckets.push({
      label: i === 0 ? 'This week' : i === 1 ? 'Last week' : `${i}w ago`,
      count,
    });
  }

  const prevAvg = (buckets[0].count + buckets[1].count) / 2;
  const recentAvg = (buckets[2].count + buckets[3].count) / 2;
  const delta = recentAvg - prevAvg;
  const direction: ComplaintTrendSummary['direction'] =
    delta >= 0.75 ? 'Rising' : delta <= -0.75 ? 'Declining' : 'Steady';

  const projectedNextWeek = Math.max(0, Math.round(recentAvg + delta * 0.5));

  const catCounts = new Map<string, number>();
  for (const c of complaints) {
    catCounts.set(c.category, (catCounts.get(c.category) ?? 0) + 1);
  }
  const topCategory =
    Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  return { sufficient: true, buckets, direction, projectedNextWeek, topCategory };
}

// ---------------------------------------------------------------------------
// 5. Real QR Code Generation (SVG / DataURL)
// ---------------------------------------------------------------------------

export async function generateQrDataUrl(content: string, width = 220): Promise<string> {
  return QRCode.toDataURL(content, {
    width,
    margin: 2,
    color: { dark: '#1b1734', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
}

export async function generateQrSvgString(content: string, width = 128): Promise<string> {
  return QRCode.toString(content, {
    type: 'svg',
    width,
    margin: 1,
    color: { dark: '#1b1734', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
}
