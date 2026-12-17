import React from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Coffee,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AppState, DayMode, ScheduledTask } from '../types';
import { addDaysISO, diffDaysISO, formatFriendlyDate, getTodayISO } from '../utils/date';
import { countOverdueTasks, getTasksForDate } from '../utils/scheduler';

interface TodayViewProps {
  state: AppState;
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onChangeDayMode: (dateISO: string, mode: DayMode) => void;
  onRebalance: () => void;
  onOpenTopic: (courseId: string, topicId: string, phase: 1 | 2) => void;
  onToggleTopicDone: (courseId: string, topicId: string, phase: 1 | 2) => void;
  onGoImport: (courseId?: string) => void;
  onGoSchedule: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  selectedDate,
  onSelectDate,
  onChangeDayMode,
  onRebalance,
  onOpenTopic,
  onToggleTopicDone,
  onGoImport,
  onGoSchedule,
}) => {
  const todayISO = getTodayISO();
  const dayMode: DayMode = state.daySettings[selectedDate] || 'standard';
  const tasks = getTasksForDate(state.courses, selectedDate);
  const overdueCount = countOverdueTasks(state.courses, todayISO);
  const totalTopicsAcrossAll = state.courses.reduce((sum, c) => sum + c.topics.length, 0);

  const upcomingExams = state.courses
    .filter((c) => diffDaysISO(todayISO, c.examDate) >= 0)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));

  const completedToday = tasks.filter((t) =>
    t.phase === 1 ? t.topic.round1Status === 'done' : t.topic.round2Status === 'done',
  ).length;

  const examsOnSelectedDate = state.courses.filter((c) => c.examDate === selectedDate);

  const renderTaskCard = (task: ScheduledTask) => {
    const isDone = task.phase === 1 ? task.topic.round1Status === 'done' : task.topic.round2Status === 'done';
    const cardCount = task.topic.cards.length;
    const probCount = task.topic.problems.length;
    const checklist = task.topic.checklist || [];
    const checklistDone = checklist.filter((c) => c.done).length;
    const hasNotes = Boolean(task.topic.notesMarkdown && task.topic.notesMarkdown.trim().length > 0);
    const fuzzyCount =
      task.topic.cards.filter((c) => c.status === 'fuzzy').length +
      task.topic.problems.filter((p) => p.status === 'fuzzy').length;

    return (
      <div
        key={`${task.courseId}_${task.topicId}_r${task.phase}`}
        className={`group rounded-2xl border bg-white p-5 transition-all hover:shadow-sm ${
          isDone ? 'border-[#CFE3D9] bg-[#FAFDFB] opacity-85' : 'border-[#E5DFD3] hover:border-[#C9C0AF]'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleTopicDone(task.courseId, task.topicId, task.phase);
            }}
            className={`mt-0.5 shrink-0 transition ${
              isDone ? 'text-[#1F7A5A]' : 'text-[#A0AEC0] hover:text-[#1E3A5F]'
            }`}
            title={isDone ? '取消完成标记' : '标记为已攻克'}
          >
            {isDone ? <CheckCircle2 className="h-6 w-6" /> : <Circle className="h-6 w-6" />}
          </button>

          <div
            className="min-w-0 flex-1 cursor-pointer"
            onClick={() => onOpenTopic(task.courseId, task.topicId, task.phase)}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 font-medium text-white"
                style={{ backgroundColor: task.courseColor }}
              >
                {task.courseName}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-medium ${
                  task.phase === 1 ? 'bg-[#EDF2F7] text-[#1E3A5F]' : 'bg-[#FDF0EA] text-[#B85D3B]'
                }`}
              >
                {task.phase === 1 ? '一轮精学' : '二轮速过'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  task.topic.importance === '高'
                    ? 'bg-[#FDF0EA] text-[#B85D3B]'
                    : task.topic.importance === '低'
                      ? 'bg-[#F1F5F9] text-[#64748B]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {task.topic.importance === '高' ? '必考重点' : task.topic.importance === '低' ? '了解即可' : '高频重点'}
              </span>
              {fuzzyCount > 0 && (
                <span className="rounded-full bg-[#FDF0EA] px-2 py-0.5 font-medium text-[#B85D3B]">
                  {fuzzyCount} 项待攻克薄弱点
                </span>
              )}
            </div>

            <h3
              className={`mt-2 text-base font-bold sm:text-lg ${
                isDone ? 'text-[#5A6B62] line-through' : 'text-[#18202B] group-hover:text-[#1E3A5F]'
              }`}
            >
              {task.topic.title}
            </h3>

            {task.topic.summary && (
              <p className="mt-1.5 line-clamp-2 text-sm text-[#526071]">{task.topic.summary}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
              <div className="flex flex-wrap items-center gap-3">
                {checklist.length > 0 && (
                  <span>
                    清单 {checklistDone}/{checklist.length}
                  </span>
                )}
                {hasNotes && <span>含完整讲义/表格</span>}
                {cardCount > 0 && <span>原理卡 {cardCount} 张</span>}
                {probCount > 0 && <span>重点题 {probCount} 道</span>}
                {!hasNotes && checklist.length === 0 && cardCount === 0 && probCount === 0 && (
                  <span className="text-[#B85D3B]">仅大纲 · 点进入可随时补充本节笔记</span>
                )}
              </div>
              <span className="inline-flex items-center gap-1 font-semibold text-[#1E3A5F] group-hover:translate-x-0.5 transition">
                打开本节复习
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      {/* Top countdown strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {upcomingExams.slice(0, 3).map((c) => {
          const left = diffDaysISO(todayISO, c.examDate);
          const doneR1 = c.topics.filter((t) => t.round1Status === 'done').length;
          return (
            <div
              key={c.id}
              onClick={onGoSchedule}
              className="cursor-pointer rounded-2xl border border-[#E5DFD3] bg-white px-4 py-3.5 transition hover:border-[#C9C0AF]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 truncate">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="truncate text-sm font-semibold text-[#1C2430]">{c.name}</span>
                </div>
                <span className="shrink-0 rounded-md bg-[#F5F2EB] px-2 py-0.5 text-xs font-bold text-[#1E3A5F]">
                  {left === 0 ? '今天考试' : `剩 ${left} 天`}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-[#64748B]">
                <span>考试日 {c.examDate.slice(5)}</span>
                <span>
                  {c.topics.length > 0 ? `一轮 ${doneR1}/${c.topics.length}` : '尚未导入专题'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Date switcher & daily mode control */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DFD3] bg-white px-5 py-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectDate(addDaysISO(selectedDate, -1))}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] text-[#334155] hover:bg-[#EFECE4]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="px-2">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-[#18202B]">{formatFriendlyDate(selectedDate)}</span>
              {selectedDate === todayISO && (
                <span className="rounded-full bg-[#1E3A5F] px-2 py-0.5 text-[11px] font-medium text-white">今天</span>
              )}
            </div>
            {selectedDate !== todayISO && (
              <button
                type="button"
                onClick={() => onSelectDate(todayISO)}
                className="text-xs font-medium text-[#1E3A5F] underline-offset-2 hover:underline"
              >
                回到今天
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSelectDate(addDaysISO(selectedDate, 1))}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] text-[#334155] hover:bg-[#EFECE4]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Day intensity toggle (hidden hours budget behind simple mode labels) */}
        <div className="flex items-center gap-1 rounded-xl bg-[#F4F1EA] p-1 text-xs font-medium">
          {(
            [
              { key: 'standard', label: `标准日 (~${state.defaultDailyHours}h)` },
              { key: 'light', label: `轻学日 (~${(state.defaultDailyHours * 0.5).toFixed(0)}h)` },
              { key: 'rest', label: '休息日' },
            ] as { key: DayMode; label: string }[]
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onChangeDayMode(selectedDate, item.key)}
              className={`rounded-lg px-3 py-1.5 transition ${
                dayMode === item.key
                  ? item.key === 'rest'
                    ? 'bg-[#B85D3B] text-white shadow-xs'
                    : 'bg-white text-[#1E3A5F] shadow-xs'
                  : 'text-[#526071] hover:text-[#1C2430]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overdue gentle reminder */}
      {overdueCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EED7CD] bg-[#FDF7F3] px-5 py-3.5 text-sm">
          <div className="text-[#8F4326]">
            前几天还有 <strong>{overdueCount}</strong> 个目标未勾选完成，可以一键重新均匀排进后续学习日。
          </div>
          <button
            type="button"
            onClick={onRebalance}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85D3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9D4E30]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            智能顺延重排
          </button>
        </div>
      )}

      {/* Exam day notice */}
      {examsOnSelectedDate.length > 0 && (
        <div className="rounded-2xl border border-[#C9D8EB] bg-[#EFF5FC] px-5 py-4 text-sm text-[#1E3A5F]">
          <strong>考试日提醒：</strong>今天有{' '}
          {examsOnSelectedDate.map((c) => `《${c.name}》`).join('、')} 期末考试，稳住心态，祝发挥顺利！
        </div>
      )}

      {/* Main Content */}
      {totalTopicsAcrossAll === 0 ? (
        <div className="rounded-3xl border border-[#E5DFD3] bg-white p-8 text-center sm:p-10">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3EFE6] text-[#1E3A5F]">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-[#18202B]">网站已就绪，导入第一门课即可开始科学排期</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#526071]">
            已经为你预留好 <strong>12.25 / 1.11 / 1.12</strong> 三门期末考期槽位与每天约{' '}
            <strong>{state.defaultDailyHours} 小时</strong>的隐形容量排期引擎。把你在 Gemini 笔记本生成的专题大纲或详细复习包粘贴进来，系统立刻为你排出两轮每日核心目标。
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onGoImport(state.courses[0]?.id)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#162C49]"
            >
              <Upload className="h-4 w-4" />
              去导入 Gemini 复习包
            </button>
            <button
              type="button"
              onClick={onGoSchedule}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCD4C5] bg-[#FAF8F4] px-5 py-3 text-sm font-semibold text-[#1C2430] hover:bg-[#EFECE4]"
            >
              <CalendarDays className="h-4 w-4" />
              先设置课程与休息日
            </button>
          </div>
        </div>
      ) : dayMode === 'rest' ? (
        <div className="rounded-3xl border border-[#E5DFD3] bg-white p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF0EA] text-[#B85D3B]">
            <Coffee className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-bold text-[#18202B]">这一天已设为休息日</h3>
          <p className="mt-1.5 text-sm text-[#526071]">
            放空大脑也是科学复习的一部分，剩余目标已自动绕开今天并顺延排好。
          </p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-3xl border border-[#E5DFD3] bg-white p-10 text-center">
          <h3 className="text-base font-semibold text-[#18202B]">这一天暂无安排的复习专题</h3>
          <p className="mt-1.5 text-sm text-[#526071]">
            你可以去「全局排期」点击一键智能排期，或去「二轮薄弱池」自由过一遍标记的薄弱项。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-bold text-[#18202B]">
              今日核心目标
              <span className="ml-2 text-xs font-normal text-[#64748B]">
                （已完成 {completedToday} / {tasks.length} 个专题 · 专注在纸上攻克即可）
              </span>
            </h2>
          </div>
          {tasks.map(renderTaskCard)}
        </div>
      )}
    </div>
  );
};
