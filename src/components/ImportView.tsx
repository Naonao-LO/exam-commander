import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  FileText,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppState, Importance, SyncConfig } from '../types';
import { ParsedTopicDraft, parseStudyMarkdown } from '../utils/markdownParser';
import { buildStep1OutlinePrompt, buildStep2DetailPrompt } from '../utils/prompts';
import { SUPABASE_SETUP_SQL } from '../utils/storage';
import { UpdateCheckResult } from '../utils/updater';
import { APP_VERSION } from '../version';

interface ImportViewProps {
  state: AppState;
  initialCourseId?: string;
  onImportDrafts: (courseId: string, drafts: ParsedTopicDraft[]) => { addedOrUpdated: number; checklists: number; cards: number; problems: number };
  onAppendNotesToTopic: (courseId: string, topicId: string, extraMarkdown: string) => void;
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
  onImportDrafts,
  onAppendNotesToTopic,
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
  const defaultId =
    initialCourseId && state.courses.some((c) => c.id === initialCourseId)
      ? initialCourseId
      : state.courses[0]?.id || '';

  const [targetCourseId, setTargetCourseId] = useState(defaultId);
  const [importMode, setImportMode] = useState<'split' | 'append'>('split');
  const [appendTopicId, setAppendTopicId] = useState('');
  const [rawMarkdown, setRawMarkdown] = useState('');
  const [editableDrafts, setEditableDrafts] = useState<ParsedTopicDraft[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [showSyncPanel, setShowSyncPanel] = useState(false);
  const [showPromptDrawer, setShowPromptDrawer] = useState(false);
  const [rangeText, setRangeText] = useState('第 1 ~ 4 个专题');

  const selectedCourse = state.courses.find((c) => c.id === targetCourseId) || state.courses[0];

  useEffect(() => {
    if (selectedCourse && selectedCourse.topics.length > 0) {
      if (!selectedCourse.topics.some((t) => t.id === appendTopicId)) {
        setAppendTopicId(selectedCourse.topics[0].id);
      }
    } else {
      setAppendTopicId('');
    }
  }, [selectedCourse, appendTopicId]);

  const parsedPreview = useMemo(() => {
    if (!rawMarkdown.trim()) return null;
    return parseStudyMarkdown(rawMarkdown);
  }, [rawMarkdown]);

  useEffect(() => {
    if (parsedPreview) {
      setEditableDrafts(parsedPreview.topics);
    } else {
      setEditableDrafts([]);
    }
  }, [parsedPreview]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      window.prompt('请手动复制以下内容：', text);
    }
  };

  const cycleImportance = (imp: Importance): Importance => {
    if (imp === '高') return '中';
    if (imp === '中') return '低';
    return '高';
  };

  const handleConfirmImport = () => {
    if (!selectedCourse || !rawMarkdown.trim()) return;

    if (importMode === 'append') {
      if (!appendTopicId) return;
      const topicObj = selectedCourse.topics.find((t) => t.id === appendTopicId);
      onAppendNotesToTopic(selectedCourse.id, appendTopicId, rawMarkdown);
      setImportFeedback(`已将补充笔记追加到「${topicObj?.title || '所选章节'}」末尾（原笔记与打卡进度均保留）！`);
      setRawMarkdown('');
      return;
    }

    if (editableDrafts.length === 0) return;
    const result = onImportDrafts(selectedCourse.id, editableDrafts);
    setImportFeedback(
      `已成功导入「${selectedCourse.name}」：识别并排期 ${result.addedOrUpdated} 个章节/专题（含 ${result.checklists} 条勾选任务），已自动刷新两轮复习计划！`,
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
      {/* Main Free-Form Importer */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#18202B]">自由粘贴复习重点 · 自动按章节排期</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              无需强迫 AI 套死板模板！直接把你和 Gemini 聊出来的<strong>整章重点、复习清单、对比表格或整课划重点</strong>原样粘贴进来，自动按 2.1 / 2.2 / 第X章 拆解并识别必考权重排入两轮计划。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-[#526071]">目标科目：</label>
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

        {/* Mode toggle: Auto split chapters vs Append to one section */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-xl bg-[#F4F1EA] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setImportMode('split')}
              className={`rounded-lg px-3.5 py-1.5 transition ${
                importMode === 'split' ? 'bg-white text-[#1E3A5F] shadow-xs' : 'text-[#526071]'
              }`}
            >
              按章节自动拆解并排期（推荐）
            </button>
            <button
              type="button"
              onClick={() => setImportMode('append')}
              disabled={!selectedCourse || selectedCourse.topics.length === 0}
              className={`rounded-lg px-3.5 py-1.5 transition disabled:opacity-40 ${
                importMode === 'append' ? 'bg-white text-[#B85D3B] shadow-xs' : 'text-[#526071]'
              }`}
            >
              追加追问笔记到某一节
            </button>
          </div>

          {importMode === 'append' && selectedCourse && selectedCourse.topics.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#526071]">追加到：</span>
              <select
                value={appendTopicId}
                onChange={(e) => setAppendTopicId(e.target.value)}
                className="max-w-[260px] rounded-xl border border-[#DCD4C5] bg-[#FAF8F4] px-3 py-1.5 font-medium text-[#18202B]"
              >
                {selectedCourse.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <textarea
          value={rawMarkdown}
          onChange={(e) => {
            setRawMarkdown(e.target.value);
            if (importFeedback) setImportFeedback(null);
          }}
          rows={11}
          placeholder={
            importMode === 'split'
              ? '直接粘贴你和 Gemini 的自然复习清单（如第 2 章 2.1~2.8 重点、权重表、对比表格、□ 勾选清单等），软件会自动识别章节与权重...'
              : '粘贴你针对某一节追问 Gemini 得到的深度解析（如 2.8 节每张图的改错对照表），会原样追加到该节末尾...'
          }
          className="mt-3.5 w-full rounded-2xl border border-[#DCD4C5] bg-[#FCFBF8] p-4 font-mono text-xs leading-relaxed text-[#1C2430] placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
        />

        {/* Real-time preview & editable importance */}
        {rawMarkdown.trim() && importMode === 'append' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EED7CD] bg-[#FDF7F3] px-4 py-3">
            <span className="text-xs text-[#8F4326]">
              将把以上内容（含表格与公式）直接追加到所选小节末尾，不会覆盖已有笔记。
            </span>
            <button
              type="button"
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85D3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9D4E30]"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              确认追加到该节
            </button>
          </div>
        )}

        {rawMarkdown.trim() && importMode === 'split' && editableDrafts.length > 0 && (
          <div className="mt-3 rounded-xl border border-[#D8E2EC] bg-[#F5F8FC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#1E3A5F]">
                <FileText className="h-4 w-4" />
                <span>
                  自动识别出 <strong>{editableDrafts.length}</strong> 个章节/专题（点重要度标签可微调，点 × 可剔除多余项）
                </span>
              </div>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49]"
              >
                <Upload className="h-3.5 w-3.5" />
                确认导入并自动排期
              </button>
            </div>

            <div className="mt-3 space-y-1.5">
              {editableDrafts.map((t, idx) => (
                <div
                  key={`${t.title}_${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D8E2EC] bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-[#18202B]">{t.title}</span>
                    {t.checklist && t.checklist.length > 0 && (
                      <span className="ml-2 text-[#1F7A5A]">· {t.checklist.length} 条清单</span>
                    )}
                    {t.notesMarkdown && (
                      <span className="ml-2 text-[#64748B]">· 约 {t.notesMarkdown.length} 字讲义</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setEditableDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, importance: cycleImportance(item.importance) } : item,
                          ),
                        )
                      }
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                        t.importance === '高'
                          ? 'bg-[#FDF0EA] text-[#B85D3B]'
                          : t.importance === '低'
                            ? 'bg-[#F1F5F9] text-[#64748B]'
                            : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                      title="点击切换重要度：必考重点 / 高频重点 / 了解即可"
                    >
                      {t.importance === '高' ? '必考(高)' : t.importance === '低' ? '了解(低)' : '高频(中)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditableDrafts((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-[#94A3B8] hover:bg-[#FDF0EA] hover:text-[#B85D3B]"
                      title="不导入此项"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {importFeedback && (
          <div className="mt-3 rounded-xl border border-[#C6E3D5] bg-[#EEF9F3] px-4 py-3 text-sm font-medium text-[#1F7A5A]">
            {importFeedback}
          </div>
        )}
      </section>

      {/* Optional collapsible Prompt Templates (no longer forced!) */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-5">
        <button
          type="button"
          onClick={() => setShowPromptDrawer((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#B85D3B]" />
            <div>
              <h2 className="text-sm font-bold text-[#18202B]">可选：如果你需要让 AI 帮你出“带阶梯提示的刷题卡”</h2>
              <p className="text-xs text-[#64748B]">日常直接粘贴自然复习清单即可，不需要点开这里。</p>
            </div>
          </div>
          {showPromptDrawer ? (
            <ChevronUp className="h-4 w-4 text-[#64748B]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#64748B]" />
          )}
        </button>

        {showPromptDrawer && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#EFECE4] pt-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#E5DFD3] bg-[#FCFBF8] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1E3A5F]">大纲拆解参考提示词</span>
                <button
                  type="button"
                  onClick={() => copyText('step1', buildStep1OutlinePrompt(selectedCourse?.name || ''))}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-2.5 py-1 text-xs font-medium text-white"
                >
                  {copiedKey === 'step1' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'step1' ? '已复制' : '复制'}
                </button>
              </div>
              <pre className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#EAE4D8] bg-white p-2.5 font-sans text-xs text-[#475569]">
                {buildStep1OutlinePrompt(selectedCourse?.name || '')}
              </pre>
            </div>

            <div className="rounded-xl border border-[#E5DFD3] bg-[#FCFBF8] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#B85D3B]">带 Hint 刷题卡参考提示词</span>
                <button
                  type="button"
                  onClick={() => copyText('step2', buildStep2DetailPrompt(selectedCourse?.name || '', rangeText))}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B85D3B] px-2.5 py-1 text-xs font-medium text-white"
                >
                  {copiedKey === 'step2' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'step2' ? '已复制' : '复制'}
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span className="text-[#64748B]">范围：</span>
                <input
                  type="text"
                  value={rangeText}
                  onChange={(e) => setRangeText(e.target.value)}
                  className="rounded-lg border border-[#DCD4C5] bg-white px-2 py-0.5 text-xs"
                />
              </div>
              <pre className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#EAE4D8] bg-white p-2.5 font-sans text-xs text-[#475569]">
                {buildStep2DetailPrompt(selectedCourse?.name || '', rangeText)}
              </pre>
            </div>
          </div>
        )}
      </section>

      {/* Cross-device Sync & JSON Backup */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#1E3A5F]" />
            <div>
              <h2 className="text-sm font-bold text-[#18202B]">多设备同步（电脑 + 平板/手机）与数据备份</h2>
              <p className="text-xs text-[#64748B]">
                默认自动保存在本机；配置免费 Supabase 后，打开自动拉取最新进度、修改自动上传。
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
                每次修改进度后自动同步至云端（打开时自动拉取）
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
