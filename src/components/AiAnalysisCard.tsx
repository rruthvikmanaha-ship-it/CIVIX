import { AlertTriangle, CheckCircle2, Info, ScanEye } from 'lucide-react';
import {
  AI_CIVIC_CATEGORIES,
  AiImageAnalysis,
  CivicAiCategory,
} from '../types/civix';

interface AiAnalysisCardProps {
  analysis: AiImageAnalysis;
  onCorrectCategory?: (next: CivicAiCategory) => void;
  compact?: boolean;
}

export function AiAnalysisCard({
  analysis,
  onCorrectCategory,
  compact = false,
}: AiAnalysisCardProps) {
  const effectiveCategory = analysis.correctedCategory || analysis.category;
  const formattedTime = (() => {
    try {
      return new Date(analysis.analyzedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return analysis.analyzedAt;
    }
  })();

  return (
    <div
      className={`rounded-lg border ${
        analysis.isUnclear
          ? 'bg-[#fffbeb] dark:bg-amber-950/40 border-[#f3dfb1] dark:border-amber-800/60'
          : 'bg-[#f8f5fc] dark:bg-[#221e38] border-[#e2d8f2] dark:border-[#342e52]'
      } ${compact ? 'p-3' : 'p-3.5'} space-y-3`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#e8e0f3] dark:border-[#342e52]">
        <p className="text-[12px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1.5">
          {analysis.isUnclear ? (
            <AlertTriangle className="w-3.5 h-3.5 text-[#b45309] dark:text-amber-400" strokeWidth={1.75} />
          ) : (
            <ScanEye className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
          )}
          <span>Image Analysis Result</span>
        </p>
        <span className="text-[11px] font-medium text-[#645d7d] dark:text-[#a8a0c2]">
          Cloudflare Workers AI · {analysis.model}
          {analysis.fallbackUsed ? ' (fallback)' : ''}
        </span>
      </div>

      {/* Unclear Photo Warning */}
      {analysis.isUnclear && (
        <div className="rounded-md bg-white/80 dark:bg-[#1a162b]/80 border border-[#f0d394] dark:border-amber-800/60 px-3 py-2 text-[12px] text-[#92400e] dark:text-amber-200 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
          <span>
            {analysis.imageQualityNote ||
              'The photograph appears unclear or does not show a distinct civic issue. You can retake the photo or select a category manually.'}
          </span>
        </div>
      )}

      {/* Structured Key-Value Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-[12.5px]">
        <div>
          <p className="text-[10.5px] font-semibold tracking-wide text-[#6d6687] dark:text-[#a8a0c2] uppercase">
            Issue Identified
          </p>
          <p className="font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">{analysis.issueIdentified}</p>
        </div>

        <div>
          <p className="text-[10.5px] font-semibold tracking-wide text-[#6d6687] dark:text-[#a8a0c2] uppercase">
            Severity
          </p>
          <p className="font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
            {analysis.severity ? analysis.severity : 'Not assessed by model'}
          </p>
        </div>

        <div className="sm:col-span-2">
          <p className="text-[10.5px] font-semibold tracking-wide text-[#6d6687] dark:text-[#a8a0c2] uppercase">
            Category
          </p>
          {onCorrectCategory ? (
            <div className="mt-1 flex flex-col sm:flex-row sm:items-center gap-2">
              <select
                value={effectiveCategory}
                onChange={(e) => onCorrectCategory(e.target.value as CivicAiCategory)}
                aria-label="Correct AI detected category"
                className="h-[34px] px-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#d6cde8] dark:border-[#39335c] text-[12.5px] font-medium text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4] flex-1"
              >
                {AI_CIVIC_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {analysis.correctedCategory &&
                analysis.correctedCategory !== analysis.category && (
                  <span className="text-[11px] text-[#5b32b8] dark:text-[#c4b5fd] font-medium shrink-0">
                    Corrected from {analysis.category}
                  </span>
                )}
            </div>
          ) : (
            <p className="font-medium text-[#1b1734] dark:text-[#f2effa] mt-0.5">
              {effectiveCategory}
              {analysis.correctedCategory &&
                analysis.correctedCategory !== analysis.category && (
                  <span className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2] font-normal ml-1.5">
                    (corrected from {analysis.category})
                  </span>
                )}
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <p className="text-[10.5px] font-semibold tracking-wide text-[#6d6687] dark:text-[#a8a0c2] uppercase">
            Description
          </p>
          <p className="text-[#342e4d] dark:text-[#d0c8e4] mt-0.5 leading-relaxed">{analysis.description}</p>
        </div>

        <div className="sm:col-span-2">
          <p className="text-[10.5px] font-semibold tracking-wide text-[#6d6687] dark:text-[#a8a0c2] uppercase">
            Recommended Action
          </p>
          <p className="text-[#342e4d] dark:text-[#d0c8e4] mt-0.5">{analysis.recommendedAction}</p>
        </div>

        <div className="sm:col-span-2">
          <p className="text-[10.5px] font-semibold tracking-wide text-[#6d6687] dark:text-[#a8a0c2] uppercase">
            AI Confidence
          </p>
          <p className="font-medium text-[#1b1734] dark:text-[#f2effa] mt-0.5 tabular-nums">
            {typeof analysis.confidence === 'number'
              ? `${analysis.confidence}%`
              : 'Not provided by model'}
          </p>
        </div>
      </div>

      {/* Confirmed Observations vs Possible Interpretations */}
      {(analysis.confirmedObservations.length > 0 ||
        analysis.possibleInterpretations.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#e8e0f3] dark:border-[#342e52] text-[11.5px]">
          {analysis.confirmedObservations.length > 0 && (
            <div>
              <p className="font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1 mb-1">
                <CheckCircle2 className="w-3 h-3 text-[#1a7a42] dark:text-emerald-400" strokeWidth={2} />
                Confirmed Observations
              </p>
              <ul className="space-y-0.5 text-[#4e4668] dark:text-[#c2b9da] list-disc list-inside">
                {analysis.confirmedObservations.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {analysis.possibleInterpretations.length > 0 && (
            <div>
              <p className="font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1 mb-1">
                <Info className="w-3 h-3 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={2} />
                Possible Interpretations
              </p>
              <ul className="space-y-0.5 text-[#4e4668] dark:text-[#c2b9da] list-disc list-inside">
                {analysis.possibleInterpretations.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <p className="text-[10.5px] text-[#736c8c] dark:text-[#9c94b8] pt-1.5 border-t border-[#ebe4f5] dark:border-[#342e52] tabular-nums">
        Status: {analysis.status} · Analysed {formattedTime} · Automated visual screening does not replace field inspection.
      </p>
    </div>
  );
}
