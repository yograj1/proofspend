import React from 'react';
import { FieldConfidence, ReceiptFlag, ReceiptStatus } from '../types.ts';

interface StatusBadgeProps {
  status: ReceiptStatus;
  flags?: ReceiptFlag[];
}

export const ReceiptStatusBadge: React.FC<StatusBadgeProps> = ({ status, flags = [] }) => {
  const hasDuplicate = flags.some(
    (f) => f.code === 'EXACT_DUPLICATE' || f.code === 'LIKELY_DUPLICATE' || f.code === 'SIMILAR_RECEIPT'
  );
  const hasBlocking = flags.some((f) => f.severity === 'blocking');

  if (status === 'auto_accepted' && !hasBlocking) {
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap bg-verified-container text-on-verified-container font-label text-label-md">
        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
          check_circle
        </span>
        <span>Auto-accepted</span>
      </span>
    );
  }

  if (status === 'corrected' && !hasBlocking) {
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap bg-info-container text-on-info-container font-label text-label-md">
        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
          verified
        </span>
        <span>Corrected</span>
      </span>
    );
  }

  if (status === 'excluded') {
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap bg-light-surface-container text-light-on-surface-variant font-label text-label-md">
        <span>Excluded</span>
      </span>
    );
  }

  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap bg-light-error-container text-light-on-error-container font-label text-label-md">
        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
          error
        </span>
        <span>Failed</span>
      </span>
    );
  }

  if (status === 'queued' || status === 'reading' || status === 'checking' || status === 'converting') {
    const labelMap: Record<string, string> = {
      queued: 'Queued',
      reading: 'Reading (AI)',
      checking: 'Checking',
      converting: 'Converting FX',
    };
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap bg-info-container text-on-info-container font-label text-label-md">
        <span className="material-symbols-outlined text-body-sm animate-spin" aria-hidden="true">
          progress_activity
        </span>
        <span>{labelMap[status]}</span>
      </span>
    );
  }

  // needs_review or blocking flag
  if (hasBlocking) {
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap bg-light-error-container text-light-on-error-container font-label text-label-md">
        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
          report
        </span>
        <span>Needs review</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap bg-warning-container text-on-warning-container font-label text-label-md">
      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
        {hasDuplicate ? 'content_copy' : 'warning'}
      </span>
      <span>Needs review</span>
    </span>
  );
};

interface ConfidenceBadgeProps {
  confidence: FieldConfidence;
  score?: number;
}

export const ConfidenceBadge: React.FC<ConfidenceBadgeProps> = ({ confidence, score }) => {
  const scorePct =
    typeof score === 'number' && score > 0 && confidence !== 'user_confirmed' && confidence !== 'missing'
      ? ` · ${Math.round(score * 100)}%`
      : '';

  switch (confidence) {
    case 'high':
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-verified-container text-on-verified-container font-label text-label-sm">
          <span>High{scorePct}</span>
        </span>
      );
    case 'medium':
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
          <span>Medium{scorePct}</span>
        </span>
      );
    case 'low':
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
          <span>Low{scorePct}</span>
        </span>
      );
    case 'user_confirmed':
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
          <span>User confirmed</span>
        </span>
      );
    case 'missing':
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
          <span>Missing</span>
        </span>
      );
    case 'ai_suggested':
    default:
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
          <span>AI-suggested</span>
        </span>
      );
  }
};
