import {
  AlertCircle,
  CheckCircle2,
  Download,
  Globe,
  Moon,
  ScanEye,
  Sun,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import { AiServiceStatus, fetchAiServiceStatus } from '../lib/aiAnalysis';
import { AppLanguage, LANGUAGE_OPTIONS } from '../lib/i18n';

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ title, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-[#1b1734] dark:text-[#f2effa]">{title}</p>
        <p className="text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-10 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
          checked ? 'bg-[#5b32b8]' : 'bg-[#d8d2e7] dark:bg-[#3d3661]'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsView() {
  const { user, profile, complaints, updateSettings, showToast } = useCivix();
  const { theme, setTheme } = useTheme();
  const { lang, setLang, t } = useI18n();
  const [aiStatus, setAiStatus] = useState<AiServiceStatus | null>(null);
  const [loadingAi, setLoadingAi] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoadingAi(true);
    fetchAiServiceStatus()
      .then((res) => {
        if (active) setAiStatus(res);
      })
      .finally(() => {
        if (active) setLoadingAi(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!profile) return null;

  const toggleKey = (
    key:
      | 'emailAlerts'
      | 'smsAlerts'
      | 'officerMessages'
      | 'resolutionUploads'
      | 'compactDensity',
    val: boolean
  ) => {
    void updateSettings({
      emailAlerts: profile.emailAlerts,
      smsAlerts: profile.smsAlerts,
      officerMessages: profile.officerMessages,
      resolutionUploads: profile.resolutionUploads,
      compactDensity: profile.compactDensity,
      [key]: val,
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(complaints, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'civix-complaints-export.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported complaints as JSON.');
  };

  const handleExportCsv = () => {
    const headers = [
      'Reference',
      'Title',
      'Category',
      'Department',
      'Location',
      'Latitude',
      'Longitude',
      'Priority',
      'Status',
      'Officer',
      'Field Worker',
      'Evidence Files',
      'Registered',
    ];
    const rows = complaints.map((c) => [
      c.referenceCode,
      `"${c.title.replace(/"/g, '""')}"`,
      `"${c.category}"`,
      `"${c.department}"`,
      `"${c.location.replace(/"/g, '""')}"`,
      c.latitude ?? '',
      c.longitude ?? '',
      c.priority,
      c.status,
      `"${c.assignedOfficerName}"`,
      `"${c.assignedFieldWorkerName}"`,
      c.evidenceCount,
      `"${c.createdLabel}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'civix-complaints-export.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported complaints as CSV.');
  };

  return (
    <div className="space-y-3.5">
      {/* Appearance & Language */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="civix-card rounded-xl p-5">
          <h2 className="font-display text-[16px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-[#c4b5fd]" strokeWidth={1.75} />
            ) : (
              <Sun className="w-4 h-4 text-[#5b32b8]" strokeWidth={1.75} />
            )}
            <span>{t('settings.appearance')}</span>
          </h2>
          <p className="text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] mt-1 mb-4">
            {t('settings.appearanceDesc')}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`h-[44px] rounded-lg border text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                theme === 'light'
                  ? 'bg-[#5b32b8] text-white border-[#5b32b8]'
                  : 'bg-[#faf9fd] dark:bg-[#231f3b] text-[#3c3657] dark:text-[#d6cfe9] border-[#ded8eb] dark:border-[#39335c]'
              }`}
            >
              <Sun className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('topbar.lightMode')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`h-[44px] rounded-lg border text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                theme === 'dark'
                  ? 'bg-[#5b32b8] text-white border-[#5b32b8]'
                  : 'bg-[#faf9fd] dark:bg-[#231f3b] text-[#3c3657] dark:text-[#d6cfe9] border-[#ded8eb] dark:border-[#39335c]'
              }`}
            >
              <Moon className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('topbar.darkMode')}</span>
            </button>
          </div>
        </div>

        <div className="civix-card rounded-xl p-5">
          <h2 className="font-display text-[16px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
            <span>{t('settings.language')}</span>
          </h2>
          <p className="text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] mt-1 mb-4">
            {t('settings.languageDesc')}
          </p>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as AppLanguage)}
            aria-label={t('settings.language')}
            className="w-full h-[44px] px-3.5 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] font-medium text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4] cursor-pointer"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.nativeLabel} ({opt.label})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Cloudflare Workers AI Configuration Status */}
      <div className="civix-card rounded-xl p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h1 className="font-display text-[17px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-2">
              <ScanEye className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <span>AI Image Analysis Configuration</span>
            </h1>
            <p className="text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">
              Powered by Cloudflare Workers AI using server-side credentials only.
            </p>
          </div>
          {!loadingAi && aiStatus && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium border shrink-0 ${
                aiStatus.configured
                  ? 'bg-[#eef8f1] dark:bg-emerald-950/60 text-[#166534] dark:text-emerald-300 border-[#ccebd6] dark:border-emerald-800/60'
                  : 'bg-[#fff8eb] dark:bg-amber-950/60 text-[#92400e] dark:text-amber-300 border-[#f3dcb3] dark:border-amber-800/60'
              }`}
            >
              {aiStatus.configured ? (
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              {aiStatus.configured ? 'Configured' : 'Configuration Required'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px] rounded-lg bg-[#faf9fd] dark:bg-[#221e38] border border-[#e9e3f4] dark:border-[#342e52] p-3.5">
          <div>
            <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2]">Provider</p>
            <p className="font-medium text-[#1b1734] dark:text-[#f2effa] mt-0.5">
              {aiStatus?.providerLabel || 'Cloudflare Workers AI'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2]">Primary Vision Model</p>
            <p className="font-medium text-[#1b1734] dark:text-[#f2effa] mt-0.5 font-mono text-[11.5px] break-all">
              {aiStatus?.primaryModel || '@cf/qwen/qwen3.8-27b'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2]">Fallback Vision Model</p>
            <p className="font-medium text-[#1b1734] dark:text-[#f2effa] mt-0.5 font-mono text-[11.5px] break-all">
              {aiStatus?.fallbackModel || '@cf/meta/llama-3.2-11b-vision-instruct'}
            </p>
          </div>
        </div>

        {!loadingAi && aiStatus && !aiStatus.configured && (
          <p className="text-[12px] text-[#92400e] dark:text-amber-200 bg-[#fff8eb] dark:bg-amber-950/50 border border-[#f3dcb3] dark:border-amber-800/60 rounded-md px-3 py-2 mt-3">
            Missing server environment variables: {aiStatus.missingVars.join(', ')}. Configure them on the backend server to enable live photo recognition. Manual complaint submission works normally.
          </p>
        )}
      </div>

      <div className="civix-card rounded-xl p-5">
        <h2 className="font-display text-[17px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
          Notification Preferences
        </h2>
        <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5 mb-4">
          Manage real-time notification alerts and table display density.
        </p>

        <div className="divide-y divide-[#efebf7] dark:divide-[#2e2849]">
          <ToggleRow
            title="Email Alerts"
            description="Receive status summaries whenever a complaint moves to a new stage."
            checked={profile.emailAlerts}
            onChange={(v) => toggleKey('emailAlerts', v)}
          />
          <ToggleRow
            title="SMS Updates"
            description="Receive text alerts for urgent road, power, or water issues."
            checked={profile.smsAlerts}
            onChange={(v) => toggleKey('smsAlerts', v)}
          />
          <ToggleRow
            title="Officer Messages"
            description="Get alerts when an assigned officer or field worker posts an update."
            checked={profile.officerMessages}
            onChange={(v) => toggleKey('officerMessages', v)}
          />
          <ToggleRow
            title="Resolution Uploads"
            description="Notify me as soon as resolution evidence is uploaded online."
            checked={profile.resolutionUploads}
            onChange={(v) => toggleKey('resolutionUploads', v)}
          />
          <ToggleRow
            title="Compact Table View"
            description="Use tighter row spacing in the Complaints management table."
            checked={profile.compactDensity}
            onChange={(v) => toggleKey('compactDensity', v)}
          />
        </div>
      </div>

      <div className="civix-card rounded-xl p-5">
        <h2 className="font-display text-[15.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
          Data &amp; Export
        </h2>
        <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5 mb-4">
          Download your complaint records directly from the database (including GPS coordinates).
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportCsv}
            disabled={complaints.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#ded8eb] dark:border-[#39335c] hover:bg-[#f4f1fa] dark:hover:bg-[#2a2444] text-[#3c3657] dark:text-[#e4def4] text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" strokeWidth={1.75} />
            Export CSV
          </button>
          <button
            onClick={handleExportJson}
            disabled={complaints.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#ded8eb] dark:border-[#39335c] hover:bg-[#f4f1fa] dark:hover:bg-[#2a2444] text-[#3c3657] dark:text-[#e4def4] text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" strokeWidth={1.75} />
            Export JSON
          </button>
        </div>
      </div>
    </div>
  );
}
