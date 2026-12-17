import React, { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  FileText,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AppState, SyncConfig } from '../types';
import { parseStudyMarkdown } from '../utils/markdownParser';
import { buildStep1OutlinePrompt, buildStep2DetailPrompt } from '../utils/prompts';
import { SUPABASE_SETUP_SQL } from '../utils/storage';
import { UpdateCheckResult } from '../utils/updater';
import { APP_VERSION } from '../version';

interface ImportViewProps {
  state: AppState;
  initialCourseId?: string;
  onImportMarkdown: (courseId: string, markdown: string) => { addedOrUpdated: number; cards: number; problems: number };
  onUpdateSyncConfig: (patch: Partial<SyncConfig>) => void;
  onPushCloud: () => Promise<void>;
  onPullCloud: () => Promise<void>;
  onImportFullBackup: (jsonText: string) => boolean;
  syncStatusMsg: string | null;
  isSyncing: boolean;
  updateInfo: UpdateCheckResult | null;
  isCheckingUpdate: boolean;
  onCheckUpdate: () => Promise<void>;
}

export const ImportView: React.FC<ImportViewProps> = ({
  state,
  initialCourseId,
  onImportMarkdown,
  onUpdateSyncConfig,
  onPushCloud,
  onPullCloud,
  onImportFullBackup,
  syncStatusMsg,
  isSyncing,
  updateInfo,
  isCheckingUpdate,
  onCheckUpdate,
}) => {
  const defaultId = initialCourseId && state.courses.some((c) => c.id === initialCourseId)
    ? initialCourseId
    : state.courses[0]?.id || '';

  const [targetCourseId, setTargetCourseId] = useState(defaultId);
  const [rangeText, setRangeText] = useState('第 1 ~ 4 个专题');
  const [rawMarkdown, setRawMarkdown] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [showSyncPanel, setShowSyncPanel] = useState(false);

  const selectedCourse = state.courses.find((c) => c.id === targetCourseId) || state.courses[0];

  const preview = useMemo(() => {
    if (!rawMarkdown.trim()) return null;
    return parseStudyMarkdown(rawMarkdown);
  }, [rawMarkdown]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      window.prompt('请手动复制以下内容：', text);
    }
  };

  const handleConfirmImport = () => {
    if (!selectedCourse || !rawMarkdown.trim()) return;
    const result = onImportMarkdown(selectedCourse.id, rawMarkdown);
    setImportFeedback(
      `已成功导入「${selectedCourse.name}」：处理 ${result.addedOrUpdated} 个专题、${result.cards} 张原理卡、${result.problems} 道重点题，并已自动刷新两轮排期！`,
    );
    setRawMarkdown('');
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `exam-commander-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportFullBackup(String(reader.result || ''));
      setImportFeedback(ok ? '已从备份文件恢复全部进度与课程。' : '备份文件格式不正确，请确认是本工具导出的 JSON。');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      {/* Main Markdown Importer */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#18202B]">导入 Gemini 笔记本生成的复习包</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              支持直接粘贴【专题大纲清单】或【专题原理卡 + 重点题】（也可两者一起粘）。多次分批导入同一门课时，系统会按专题名自动合并补全，不覆盖已有打卡进度。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-[#526071]">导入到科目：</label>
            <select
              value={selectedCourse?.id || ''}
              onChange={(e) => setTargetCourseId(e.target.value)}
              className="rounded-xl border border-[#DCD4C5] bg-[#FAF8F4] px-3 py-1.5 text-sm font-semibold text-[#1E3A5F]"
            >
              {state.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}（考期 {c.examDate.slice(5)}）
                </option>
              ))}
            </select>
          </div>
        </div>

        <textarea
          value={rawMarkdown}
          onChange={(e) => {
            setRawMarkdown(e.target.value);
            if (importFeedback) setImportFeedback(null);
          }}
          rows={11}
          placeholder="把桌面端 Gemini 笔记本生成的大纲或 `## 专题：...` 结构化 Markdown 直接粘贴到这里..."
          className="mt-4 w-full rounded-2xl border border-[#DCD4C5] bg-[#FCFBF8] p-4 font-mono text-xs leading-relaxed text-[#1C2430] placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
        />

        {/* Real-time parse preview */}
        {preview && (
          <div className="mt-3 rounded-xl border border-[#D8E2EC] bg-[#F5F8FC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#1E3A5F]">
                <FileText className="h-4 w-4" />
                <span>
                  实时识别：<strong>{preview.topics.length}</strong> 个专题（含大纲 {preview.outlineCount} 项、详版{' '}
                  {preview.detailTopicCount} 个）、<strong>{preview.cardCount}</strong> 张原理卡、
                  <strong>{preview.problemCount}</strong> 道重点题
                </span>
              </div>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={preview.topics.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-40"
              >
                <Upload className="h-3.5 w-3.5" />
                确认导入并自动排期
              </button>
            </div>

            {preview.topics.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {preview.topics.map((t, i) => (
                  <span
                    key={`${t.title}_${i}`}
                    className="rounded-lg border border-[#D8E2EC] bg-white px-2.5 py-1 text-[11px] text-[#334155]"
                  >
                    {t.title}
                    <span className="ml-1 text-[#64748B]">
                      [{t.importance} · {t.cards.length}卡/{t.problems.length}题]
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {importFeedback && (
          <div className="mt-3 rounded-xl border border-[#C6E3D5] bg-[#EEF9F3] px-4 py-3 text-sm font-medium text-[#1F7A5A]">
            {importFeedback}
          </div>
        )}
      </section>

      {/* Built-in Prompt Templates for Gemini Notebook */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#B85D3B]" />
          <h2 className="text-base font-bold text-[#18202B]">Gemini 笔记本专属两步提示词（一键复制）</h2>
        </div>
        <p className="mt-1 text-xs text-[#64748B]">
          已自动填入当前选中的科目名「{selectedCourse?.name || '未选'}」，复制到桌面端 Gemini 笔记本直接生成。
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Step 1 */}
          <div className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] bg-[#FCFBF8] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#1E3A5F]">第一步：生成全课专题大纲</span>
                <button
                  type="button"
                  onClick={() => copyText('step1', buildStep1OutlinePrompt(selectedCourse?.name || ''))}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#162C49]"
                >
                  {copiedKey === 'step1' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'step1' ? '已复制' : '复制大纲 Prompt'}
                </button>
              </div>
              <pre className="mt-3 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#EAE4D8] bg-white p-3 font-sans text-xs leading-relaxed text-[#475569]">
                {buildStep1OutlinePrompt(selectedCourse?.name || '')}
              </pre>
            </div>
          </div>

          {/* Step 2 */}
          <div className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] bg-[#FCFBF8] p-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#B85D3B]">第二步：分批生成原理卡 + 重点题</span>
                <button
                  type="button"
                  onClick={() => copyText('step2', buildStep2DetailPrompt(selectedCourse?.name || '', rangeText))}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B85D3B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#9D4E30]"
                >
                  {copiedKey === 'step2' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'step2' ? '已复制' : '复制详版 Prompt'}
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span className="text-[#64748B]">本次生成批次：</span>
                <input
                  type="text"
                  value={rangeText}
                  onChange={(e) => setRangeText(e.target.value)}
                  className="rounded-lg border border-[#DCD4C5] bg-white px-2.5 py-1 text-xs font-medium text-[#18202B]"
                />
              </div>
              <pre className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#EAE4D8] bg-white p-3 font-sans text-xs leading-relaxed text-[#475569]">
                {buildStep2DetailPrompt(selectedCourse?.name || '', rangeText)}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Cross-device Sync & JSON Backup */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#1E3A5F]" />
            <div>
              <h2 className="text-sm font-bold text-[#18202B]">多设备同步（电脑 + 平板）与数据备份</h2>
              <p className="text-xs text-[#64748B]">
                默认自动保存在本机浏览器；配置免费 Supabase 或导出 JSON 即可在平板与电脑间无缝接力。
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCD4C5] bg-[#FAF8F4] px-3 py-1.5 text-xs font-medium text-[#1C2430] hover:bg-[#EFECE4]"
            >
              <Download className="h-3.5 w-3.5" />
              导出备份 JSON
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCD4C5] bg-[#FAF8F4] px-3 py-1.5 text-xs font-medium text-[#1C2430] hover:bg-[#EFECE4]">
              <Upload className="h-3.5 w-3.5" />
              导入备份
              <input type="file" accept="application/json" onChange={handleUploadBackupFile} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setShowSyncPanel((v) => !v)}
              className="rounded-xl bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#162C49]"
            >
              {showSyncPanel ? '收起云同步设置' : '配置云端实时同步'}
            </button>
          </div>
        </div>

        {showSyncPanel && (
          <div className="mt-4 space-y-4 border-t border-[#EFECE4] pt-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#526071]">Supabase Project URL</label>
                <input
                  type="text"
                  value={state.syncConfig.supabaseUrl}
                  onChange={(e) => onUpdateSyncConfig({ supabaseUrl: e.target.value })}
                  placeholder="https://xxxx.supabase.co"
                  className="w-full rounded-lg border border-[#DCD4C5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#526071]">Supabase Anon Key</label>
                <input
                  type="password"
                  value={state.syncConfig.supabaseAnonKey}
                  onChange={(e) => onUpdateSyncConfig({ supabaseAnonKey: e.target.value })}
                  placeholder="eyJhbGciOi..."
                  className="w-full rounded-lg border border-[#DCD4C5] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#526071]">个人同步口令（多设备填一致）</label>
                <input
                  type="text"
                  value={state.syncConfig.syncKey}
                  onChange={(e) => onUpdateSyncConfig({ syncKey: e.target.value })}
                  placeholder="例如：my-finals-2026"
                  className="w-full rounded-lg border border-[#DCD4C5] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#475569]">
                <input
                  type="checkbox"
                  checked={state.syncConfig.autoSync}
                  onChange={(e) => onUpdateSyncConfig({ autoSync: e.target.checked })}
                  className="rounded border-[#DCD4C5]"
                />
                每次修改进度后自动同步至云端
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={onPullCloud}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCD4C5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1E3A5F] hover:bg-[#F5F2EB] disabled:opacity-50"
                >
                  <CloudDownload className="h-3.5 w-3.5" />
                  从云端拉取
                </button>
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={onPushCloud}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#162C49] disabled:opacity-50"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  上传当前进度到云端
                </button>
              </div>
            </div>

            {syncStatusMsg && (
              <div className="rounded-lg bg-[#F4F1EA] px-3 py-2 text-xs text-[#334155]">{syncStatusMsg}</div>
            )}

            <div className="rounded-xl border border-[#EAE4D8] bg-[#FCFBF8] p-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#526071]">Supabase 一次性建表 SQL</span>
                <button
                  type="button"
                  onClick={() => copyText('sql', SUPABASE_SETUP_SQL)}
                  className="text-xs font-medium text-[#1E3A5F] hover:underline"
                >
                  {copiedKey === 'sql' ? '已复制 SQL' : '复制 SQL'}
                </button>
              </div>
              <pre className="overflow-x-auto text-[11px] leading-relaxed text-[#64748B]">{SUPABASE_SETUP_SQL}</pre>
            </div>
          </div>
        )}
      </section>

      {/* App Version & Manual Update Check */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DFD3] bg-white px-5 py-4 text-xs">
        <div className="text-[#526071]">
          当前版本：<strong className="text-[#18202B]">v{APP_VERSION}</strong>
          {updateInfo && !updateInfo.hasUpdate && !updateInfo.error && (
            <span className="ml-2 text-[#1F7A5A]">· 已是最新版本</span>
          )}
          {updateInfo?.error && <span className="ml-2 text-[#B85D3B]">· {updateInfo.error}</span>}
          {updateInfo?.hasUpdate && (
            <span className="ml-2 font-semibold text-[#B85D3B]">· 发现新版 v{updateInfo.latestVersion}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {updateInfo?.hasUpdate && (
            <a
              href={updateInfo.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl bg-[#B85D3B] px-3 py-1.5 font-semibold text-white hover:bg-[#9D4E30]"
            >
              <Download className="h-3.5 w-3.5" />
              下载 v{updateInfo.latestVersion} APK
            </a>
          )}
          <button
            type="button"
            onClick={onCheckUpdate}
            disabled={isCheckingUpdate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCD4C5] bg-[#FAF8F4] px-3 py-1.5 font-medium text-[#1E3A5F] hover:bg-[#EFECE4] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
            {isCheckingUpdate ? '检查中...' : '检查软件更新'}
          </button>
        </div>
      </section>
    </div>
  );
};
