import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookMarked, CalendarRange, CheckSquare, Cloud, Compass, Download, RefreshCw, Upload, X } from 'lucide-react';
import { AppState, Course, DayMode, ItemStatus, SyncConfig } from './types';
import { getTodayISO } from './utils/date';
import { appendNotesToTopic, mergeParsedIntoCourse, ParsedTopicDraft } from './utils/markdownParser';
import { recalculateSchedule } from './utils/scheduler';
import {
  COURSE_PALETTE,
  loadLocalState,
  pullStateFromCloud,
  pushStateToCloud,
  saveLocalState,
} from './utils/storage';
import { checkForAppUpdate, UpdateCheckResult } from './utils/updater';
import { TodayView } from './components/TodayView';
import { ScheduleView } from './components/ScheduleView';
import { ReviewPoolView } from './components/ReviewPoolView';
import { ImportView } from './components/ImportView';
import { TopicStudyView } from './components/TopicStudyView';

type TabKey = 'today' | 'schedule' | 'review' | 'import';

interface ActiveTopicRef {
  courseId: string;
  topicId: string;
  phase: 1 | 2;
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [activeTopic, setActiveTopic] = useState<ActiveTopicRef | null>(null);
  const [importCourseId, setImportCourseId] = useState<string | undefined>(undefined);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);

  const autoSyncTimer = useRef<number | null>(null);
  const skipNextAutoPushRef = useRef<boolean>(false);
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  const isCloudConfigured = Boolean(
    state.syncConfig.supabaseUrl.trim() &&
      state.syncConfig.supabaseAnonKey.trim() &&
      state.syncConfig.syncKey.trim(),
  );

  // Safe auto-pull helper: only replaces local state if remote is newer (or local has no topics yet)
  const autoPullIfNewer = useCallback(async () => {
    const cur = stateRef.current;
    if (
      !cur.syncConfig.autoSync ||
      !cur.syncConfig.supabaseUrl.trim() ||
      !cur.syncConfig.supabaseAnonKey.trim() ||
      !cur.syncConfig.syncKey.trim()
    ) {
      return;
    }
    setIsSyncing(true);
    const res = await pullStateFromCloud(cur);
    if (res.ok && res.state && res.remoteUpdatedAt) {
      const localTime = Date.parse(cur.updatedAt || '') || 0;
      const remoteTime = Date.parse(res.remoteUpdatedAt) || 0;
      const localTopicCount = cur.courses.reduce((s, c) => s + c.topics.length, 0);
      const remoteTopicCount = res.state.courses.reduce((s, c) => s + c.topics.length, 0);

      if (remoteTime > localTime || (localTopicCount === 0 && remoteTopicCount > 0)) {
        skipNextAutoPushRef.current = true;
        setState(res.state);
        setSyncStatusMsg(`已自动拉取云端最新进度 (${new Date().toLocaleTimeString()})`);
      } else {
        setSyncStatusMsg(`已是最新 (${new Date().toLocaleTimeString()})`);
      }
    }
    setIsSyncing(false);
  }, []);

  // Auto-pull on app launch and whenever returning from background
  useEffect(() => {
    autoPullIfNewer();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        autoPullIfNewer();
      }
    };
    const handleFocus = () => {
      autoPullIfNewer();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [autoPullIfNewer, state.syncConfig.autoSync, state.syncConfig.supabaseUrl, state.syncConfig.syncKey]);

  // Silent update check once on launch
  useEffect(() => {
    checkForAppUpdate().then((res) => {
      if (res.hasUpdate) {
        setUpdateInfo(res);
      }
    });
  }, []);

  const handleManualCheckUpdate = async () => {
    setIsCheckingUpdate(true);
    const res = await checkForAppUpdate();
    setUpdateInfo(res);
    if (res.hasUpdate) setDismissedUpdateBanner(false);
    setIsCheckingUpdate(false);
  };

  // Persist to localStorage on every change + auto-push if enabled
  useEffect(() => {
    saveLocalState(state);
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }
    if (
      state.syncConfig.autoSync &&
      state.syncConfig.supabaseUrl.trim() &&
      state.syncConfig.supabaseAnonKey.trim() &&
      state.syncConfig.syncKey.trim()
    ) {
      if (autoSyncTimer.current) window.clearTimeout(autoSyncTimer.current);
      autoSyncTimer.current = window.setTimeout(() => {
        setIsSyncing(true);
        pushStateToCloud(state).then((res) => {
          if (res.ok) setSyncStatusMsg(`已自动同步至云端 (${new Date().toLocaleTimeString()})`);
          setIsSyncing(false);
        });
      }, 1500);
    }
    return () => {
      if (autoSyncTimer.current) window.clearTimeout(autoSyncTimer.current);
    };
  }, [state]);

  const mutateState = (updater: (prev: AppState) => AppState) => {
    setState((prev) => ({
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleChangeDayMode = (dateISO: string, mode: DayMode) => {
    mutateState((prev) => {
      const nextDaySettings = { ...prev.daySettings, [dateISO]: mode };
      const nextCourses = recalculateSchedule(prev.courses, nextDaySettings, prev.defaultDailyHours, {
        resetPinned: false,
      });
      return {
        ...prev,
        daySettings: nextDaySettings,
        courses: nextCourses,
      };
    });
  };

  const handleRebalance = (resetPinned = false) => {
    mutateState((prev) => ({
      ...prev,
      courses: recalculateSchedule(prev.courses, prev.daySettings, prev.defaultDailyHours, {
        resetPinned,
      }),
    }));
  };

  const handleToggleTopicDone = (courseId: string, topicId: string, phase: 1 | 2) => {
    mutateState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== courseId) return c;
        return {
          ...c,
          topics: c.topics.map((t) => {
            if (t.id !== topicId) return t;
            if (phase === 1) {
              return { ...t, round1Status: t.round1Status === 'done' ? 'todo' : 'done' };
            }
            return { ...t, round2Status: t.round2Status === 'done' ? 'todo' : 'done' };
          }),
        };
      }),
    }));
  };

  const handleUpdateCardStatus = (courseId: string, topicId: string, cardId: string, status: ItemStatus) => {
    mutateState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== courseId) return c;
        return {
          ...c,
          topics: c.topics.map((t) => {
            if (t.id !== topicId) return t;
            return {
              ...t,
              cards: t.cards.map((card) => (card.id === cardId ? { ...card, status } : card)),
            };
          }),
        };
      }),
    }));
  };

  const handleUpdateProblemStatus = (courseId: string, topicId: string, problemId: string, status: ItemStatus) => {
    mutateState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== courseId) return c;
        return {
          ...c,
          topics: c.topics.map((t) => {
            if (t.id !== topicId) return t;
            return {
              ...t,
              problems: t.problems.map((prob) => (prob.id === problemId ? { ...prob, status } : prob)),
            };
          }),
        };
      }),
    }));
  };

  const handleUpdateCourse = (courseId: string, patch: Partial<Course>) => {
    mutateState((prev) => {
      const nextCourses = prev.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c));
      return {
        ...prev,
        courses: recalculateSchedule(nextCourses, prev.daySettings, prev.defaultDailyHours, { resetPinned: false }),
      };
    });
  };

  const handleAddCourse = (name: string, examDate: string) => {
    mutateState((prev) => {
      const newCourse: Course = {
        id: `course_${Date.now().toString(36)}`,
        name,
        examDate,
        color: COURSE_PALETTE[prev.courses.length % COURSE_PALETTE.length],
        priorityMode: 'secondary',
        round2Days: 2,
        topics: [],
      };
      return {
        ...prev,
        courses: [...prev.courses, newCourse],
      };
    });
  };

  const handleDeleteCourse = (courseId: string) => {
    mutateState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
    }));
  };

  const handleChangeDefaultHours = (hours: number) => {
    mutateState((prev) => ({
      ...prev,
      defaultDailyHours: hours,
      courses: recalculateSchedule(prev.courses, prev.daySettings, hours, { resetPinned: false }),
    }));
  };

  const handleMoveTopicDate = (courseId: string, topicId: string, phase: 1 | 2, newDateISO: string) => {
    mutateState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== courseId) return c;
        return {
          ...c,
          topics: c.topics.map((t) => {
            if (t.id !== topicId) return t;
            if (phase === 1) {
              return { ...t, round1Date: newDateISO, pinnedRound1: true };
            }
            return { ...t, round2Date: newDateISO, pinnedRound2: true };
          }),
        };
      }),
    }));
  };

  const handleToggleChecklistItem = (courseId: string, topicId: string, itemId: string) => {
    mutateState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== courseId) return c;
        return {
          ...c,
          topics: c.topics.map((t) => {
            if (t.id !== topicId) return t;
            return {
              ...t,
              checklist: (t.checklist || []).map((item) =>
                item.id === itemId ? { ...item, done: !item.done } : item,
              ),
            };
          }),
        };
      }),
    }));
  };

  const handleAppendNotesToTopic = (courseId: string, topicId: string, extraMarkdown: string) => {
    mutateState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === courseId ? appendNotesToTopic(c, topicId, extraMarkdown) : c)),
    }));
  };

  const handleImportDrafts = (courseId: string, drafts: ParsedTopicDraft[]) => {
    mutateState((prev) => {
      const mergedCourses = prev.courses.map((c) => (c.id === courseId ? mergeParsedIntoCourse(c, drafts) : c));
      const scheduled = recalculateSchedule(mergedCourses, prev.daySettings, prev.defaultDailyHours, {
        resetPinned: false,
      });
      return {
        ...prev,
        courses: scheduled,
      };
    });
    return {
      addedOrUpdated: drafts.length,
      checklists: drafts.reduce((sum, d) => sum + (d.checklist?.length || 0), 0),
      cards: drafts.reduce((sum, d) => sum + d.cards.length, 0),
      problems: drafts.reduce((sum, d) => sum + d.problems.length, 0),
    };
  };

  const handleUpdateSyncConfig = (patch: Partial<SyncConfig>) => {
    setState((prev) => ({
      ...prev,
      syncConfig: { ...prev.syncConfig, ...patch },
    }));
  };

  const handlePushCloud = async () => {
    setIsSyncing(true);
    const res = await pushStateToCloud(state);
    setSyncStatusMsg(res.message);
    if (res.ok && res.syncedAt) {
      handleUpdateSyncConfig({ lastSyncedAt: res.syncedAt });
    }
    setIsSyncing(false);
  };

  const handlePullCloud = async () => {
    setIsSyncing(true);
    const res = await pullStateFromCloud(state);
    setSyncStatusMsg(res.message);
    if (res.ok && res.state) {
      skipNextAutoPushRef.current = true;
      setState(res.state);
    }
    setIsSyncing(false);
  };

  const handleImportFullBackup = (jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as AppState;
      if (!Array.isArray(parsed.courses)) return false;
      setState({
        ...parsed,
        syncConfig: state.syncConfig,
        updatedAt: new Date().toISOString(),
      });
      return true;
    } catch {
      return false;
    }
  };

  const totalFuzzyCount = state.courses.reduce(
    (sum, c) =>
      sum +
      c.topics.reduce(
        (ts, t) =>
          ts +
          t.cards.filter((card) => card.status === 'fuzzy').length +
          t.problems.filter((prob) => prob.status === 'fuzzy').length,
        0,
      ),
    0,
  );

  const activeCourseObj = activeTopic ? state.courses.find((c) => c.id === activeTopic.courseId) : undefined;
  const activeTopicObj =
    activeTopic && activeCourseObj ? activeCourseObj.topics.find((t) => t.id === activeTopic.topicId) : undefined;

  const navItems: { key: TabKey; label: string; icon: React.ReactNode; badge?: number }[] = [
    { key: 'today', label: '今日指令', icon: <CheckSquare className="h-4 w-4" /> },
    { key: 'schedule', label: '全局排期', icon: <CalendarRange className="h-4 w-4" /> },
    { key: 'review', label: '二轮薄弱池', icon: <BookMarked className="h-4 w-4" />, badge: totalFuzzyCount },
    { key: 'import', label: '资料导入', icon: <Upload className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1C2430]">
      {/* Clean Sticky Navigation */}
      <header
        className="sticky top-0 z-30 border-b border-[#E5DFD3] bg-[#F7F5EF]/95 backdrop-blur-md"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div
            onClick={() => {
              setActiveTopic(null);
              setActiveTab('today');
            }}
            className="flex cursor-pointer items-center gap-2.5"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E3A5F] text-white shadow-xs">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-[#18202B] sm:text-base">期末复习指挥官</h1>
              <p className="hidden text-[11px] text-[#64748B] sm:block">两轮节奏 · 理解着背 · 纸笔自主思考</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isCloudConfigured && (
              <button
                type="button"
                onClick={handlePullCloud}
                disabled={isSyncing}
                title={syncStatusMsg || '点击立即从云端拉取最新进度'}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E5DFD3] bg-white px-2.5 text-xs font-medium text-[#1E3A5F] transition hover:bg-[#F5F2EB] disabled:opacity-60"
              >
                {isSyncing ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 text-[#1F7A5A]" />
                )}
                <span className="hidden md:inline">{isSyncing ? '同步中' : '云同步'}</span>
              </button>
            )}

            <nav className="flex items-center gap-1 rounded-2xl border border-[#E5DFD3] bg-white p-1">
            {navItems.map((item) => {
              const isActive = !activeTopic && activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTopic(null);
                    setActiveTab(item.key);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
                    isActive
                      ? 'bg-[#1E3A5F] text-white shadow-xs'
                      : 'text-[#526071] hover:bg-[#F5F2EB] hover:text-[#18202B]'
                  }`}
                >
                  {item.icon}
                  <span className="hidden sm:inline">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-[#FDF0EA] text-[#B85D3B]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          </div>
        </div>
      </header>

      {/* Update Available Banner */}
      {updateInfo?.hasUpdate && !dismissedUpdateBanner && (
        <div className="border-b border-[#D4E4F4] bg-[#EEF5FC] px-4 py-2.5 text-xs text-[#1E3A5F] sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#1E3A5F] px-2 py-0.5 text-[10px] font-bold text-white">新版本</span>
              <span>
                发现 <strong>v{updateInfo.latestVersion}</strong>（当前 v{updateInfo.currentVersion}），可直接下载新版
                APK 覆盖安装。
              </span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={updateInfo.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-3 py-1 font-semibold text-white hover:bg-[#162C49]"
              >
                <Download className="h-3.5 w-3.5" />
                一键下载新版 APK
              </a>
              <button
                type="button"
                onClick={() => setDismissedUpdateBanner(true)}
                className="rounded-lg p-1 text-[#526071] hover:bg-white/60"
                title="暂不更新"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="px-4 pt-6 sm:px-6">
        {activeTopic && activeCourseObj && activeTopicObj ? (
          <TopicStudyView
            course={activeCourseObj}
            topic={activeTopicObj}
            phase={activeTopic.phase}
            onBack={() => setActiveTopic(null)}
            onToggleTopicDone={handleToggleTopicDone}
            onToggleChecklistItem={handleToggleChecklistItem}
            onAppendNotes={handleAppendNotesToTopic}
            onUpdateCardStatus={handleUpdateCardStatus}
            onUpdateProblemStatus={handleUpdateProblemStatus}
            onGoImport={(cid) => {
              setActiveTopic(null);
              setImportCourseId(cid);
              setActiveTab('import');
            }}
          />
        ) : activeTab === 'today' ? (
          <TodayView
            state={state}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onChangeDayMode={handleChangeDayMode}
            onRebalance={() => handleRebalance(false)}
            onOpenTopic={(courseId, topicId, phase) => setActiveTopic({ courseId, topicId, phase })}
            onToggleTopicDone={handleToggleTopicDone}
            onGoImport={(cid) => {
              setImportCourseId(cid);
              setActiveTab('import');
            }}
            onGoSchedule={() => setActiveTab('schedule')}
          />
        ) : activeTab === 'schedule' ? (
          <ScheduleView
            state={state}
            onUpdateCourse={handleUpdateCourse}
            onAddCourse={handleAddCourse}
            onDeleteCourse={handleDeleteCourse}
            onChangeDefaultHours={handleChangeDefaultHours}
            onChangeDayMode={handleChangeDayMode}
            onRebalance={handleRebalance}
            onMoveTopicDate={handleMoveTopicDate}
            onOpenTopic={(courseId, topicId, phase) => setActiveTopic({ courseId, topicId, phase })}
          />
        ) : activeTab === 'review' ? (
          <ReviewPoolView
            state={state}
            onUpdateCardStatus={handleUpdateCardStatus}
            onUpdateProblemStatus={handleUpdateProblemStatus}
            onOpenTopic={(courseId, topicId, phase) => setActiveTopic({ courseId, topicId, phase })}
          />
        ) : (
          <ImportView
            state={state}
            initialCourseId={importCourseId}
            onImportDrafts={handleImportDrafts}
            onAppendNotesToTopic={handleAppendNotesToTopic}
            onUpdateSyncConfig={handleUpdateSyncConfig}
            onPushCloud={handlePushCloud}
            onPullCloud={handlePullCloud}
            onImportFullBackup={handleImportFullBackup}
            syncStatusMsg={syncStatusMsg}
            isSyncing={isSyncing}
            updateInfo={updateInfo}
            isCheckingUpdate={isCheckingUpdate}
            onCheckUpdate={handleManualCheckUpdate}
          />
        )}
      </main>
    </div>
  );
}

export default App;
