import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Coffee,
  Pin,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { AppState, Course, CoursePriorityMode, DayMode } from '../types';
import { addDaysISO, diffDaysISO, formatFriendlyDate, getDateRangeISO, getTodayISO } from '../utils/date';
import { getTasksForDate } from '../utils/scheduler';
import { COURSE_PALETTE } from '../utils/storage';

interface ScheduleViewProps {
  state: AppState;
  onUpdateCourse: (courseId: string, patch: Partial<Course>) => void;
  onAddCourse: (name: string, examDate: string) => void;
  onDeleteCourse: (courseId: string) => void;
  onChangeDefaultHours: (hours: number) => void;
  onChangeDayMode: (dateISO: string, mode: DayMode) => void;
  onRebalance: (resetPinned: boolean) => void;
  onMoveTopicDate: (courseId: string, topicId: string, phase: 1 | 2, newDateISO: string) => void;
  onOpenTopic: (courseId: string, topicId: string, phase: 1 | 2) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  state,
  onUpdateCourse,
  onAddCourse,
  onDeleteCourse,
  onChangeDefaultHours,
  onChangeDayMode,
  onRebalance,
  onMoveTopicDate,
  onOpenTopic,
}) => {
  const todayISO = getTodayISO();
  const [newName, setNewName] = useState('');
  const [newExamDate, setNewExamDate] = useState('2027-01-15');
  const [showAddForm, setShowAddForm] = useState(false);

  const sortedCourses = [...state.courses].sort((a, b) => a.examDate.localeCompare(b.examDate));
  const latestExam =
    sortedCourses.length > 0 ? sortedCourses[sortedCourses.length - 1].examDate : addDaysISO(todayISO, 14);
  const horizonEnd = latestExam >= todayISO ? latestExam : addDaysISO(todayISO, 14);
  const timelineDays = getDateRangeISO(todayISO, horizonEnd);

  const cycleDayMode = (current: DayMode): DayMode => {
    if (current === 'standard') return 'light';
    if (current === 'light') return 'rest';
    return 'standard';
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newExamDate) return;
    onAddCourse(newName.trim(), newExamDate);
    setNewName('');
    setShowAddForm(false);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      {/* Course & Exam Settings */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#18202B]">考期、主次策略与每日容量</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              修改考试日期、主次模式或二轮天数后，可一键智能重排；点击下方日历上的任意一天可切换休息日。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3 py-1.5 text-xs">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#1E3A5F]" />
              <span className="text-[#526071]">每日参考负荷</span>
              <input
                type="number"
                min={2}
                max={12}
                step={0.5}
                value={state.defaultDailyHours}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v >= 2 && v <= 12) onChangeDefaultHours(v);
                }}
                className="w-12 rounded-md border border-[#D6CFC1] bg-white px-1.5 py-0.5 text-center font-semibold text-[#1E3A5F]"
              />
              <span className="text-[#526071]">小时</span>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D1C3] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#F5F2EB]"
            >
              <Plus className="h-3.5 w-3.5" />
              新增科目
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleCreateCourse}
            className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] p-3.5"
          >
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-medium text-[#526071]">科目名称</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：材料科学基础"
                className="w-full rounded-lg border border-[#D6CFC1] bg-white px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#526071]">考试日期</label>
              <input
                type="date"
                value={newExamDate}
                onChange={(e) => setNewExamDate(e.target.value)}
                className="rounded-lg border border-[#D6CFC1] bg-white px-3 py-2 text-sm"
                required
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162C49]"
            >
              确认添加
            </button>
          </form>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {sortedCourses.map((c, idx) => {
            const leftDays = diffDaysISO(todayISO, c.examDate);
            const r1Done = c.topics.filter((t) => t.round1Status === 'done').length;
            const r2Done = c.topics.filter((t) => t.round2Status === 'done').length;

            return (
              <div key={c.id} className="rounded-xl border border-[#E5DFD3] bg-[#FCFBF8] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: c.color || COURSE_PALETTE[idx % COURSE_PALETTE.length] }}
                    />
                    <input
                      type="text"
                      value={c.name}
                      onChange={(e) => onUpdateCourse(c.id, { name: e.target.value })}
                      className="min-w-0 flex-1 truncate rounded bg-transparent text-sm font-bold text-[#18202B] focus:bg-white focus:px-1.5 focus:outline-none focus:ring-1 focus:ring-[#1E3A5F]"
                    />
                  </div>
                  {state.courses.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`确认删除科目「${c.name}」及其所有专题吗？`)) {
                          onDeleteCourse(c.id);
                        }
                      }}
                      className="text-[#94A3B8] hover:text-[#B85D3B]"
                      title="删除科目"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="mb-0.5 block text-[11px] text-[#64748B]">考试日期（剩 {Math.max(0, leftDays)} 天）</label>
                    <input
                      type="date"
                      value={c.examDate}
                      onChange={(e) => onUpdateCourse(c.id, { examDate: e.target.value })}
                      className="w-full rounded-lg border border-[#DCD4C5] bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] text-[#64748B]">主次策略</label>
                    <select
                      value={c.priorityMode}
                      onChange={(e) => onUpdateCourse(c.id, { priorityMode: e.target.value as CoursePriorityMode })}
                      className="w-full rounded-lg border border-[#DCD4C5] bg-white px-2 py-1 text-xs"
                    >
                      <option value="primary">主攻科目</option>
                      <option value="secondary">次要穿插</option>
                      <option value="paused">暂不排期</option>
                    </select>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs text-[#526071]">
                  <label className="flex items-center gap-1.5">
                    <span>二轮预留</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={c.round2Days}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(6, Number(e.target.value) || 1));
                        onUpdateCourse(c.id, { round2Days: val });
                      }}
                      className="w-10 rounded border border-[#DCD4C5] bg-white px-1 py-0.5 text-center font-semibold text-[#1E3A5F]"
                    />
                    <span>天</span>
                  </label>
                  <span>
                    {c.topics.length === 0 ? '0 专题' : `一轮 ${r1Done}/${c.topics.length} · 二轮 ${r2Done}/${c.topics.length}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE4] pt-4">
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <CalendarDays className="h-4 w-4 text-[#1E3A5F]" />
            <span>两轮排期会自动跳过所有「休息日」，并在未完成的专题间均衡分配每日负荷。</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onRebalance(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              智能重排剩余计划（保留手动固定）
            </button>
            <button
              type="button"
              onClick={() => onRebalance(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D1C3] bg-white px-3.5 py-2 text-xs font-medium text-[#526071] hover:bg-[#F5F2EB]"
            >
              全部重置重排
            </button>
          </div>
        </div>
      </section>

      {/* Day-by-day timeline */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-base font-bold text-[#18202B]">逐日两轮作战表（支持随时设休息日与微调）</h3>
          <span className="text-xs text-[#64748B]">共 {timelineDays.length} 天</span>
        </div>

        {timelineDays.map((dateISO) => {
          const mode: DayMode = state.daySettings[dateISO] || 'standard';
          const tasks = getTasksForDate(state.courses, dateISO);
          const examCourses = state.courses.filter((c) => c.examDate === dateISO);
          const isToday = dateISO === todayISO;

          return (
            <div
              key={dateISO}
              className={`rounded-2xl border bg-white px-4 py-3.5 transition ${
                isToday
                  ? 'border-[#1E3A5F]/45 ring-1 ring-[#1E3A5F]/15'
                  : mode === 'rest'
                    ? 'border-[#EED7CD] bg-[#FDF9F6]'
                    : 'border-[#E5DFD3]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#18202B]">{formatFriendlyDate(dateISO)}</span>
                  {isToday && (
                    <span className="rounded-full bg-[#1E3A5F] px-2 py-0.5 text-[11px] font-medium text-white">今天</span>
                  )}
                  {examCourses.map((ec) => (
                    <span
                      key={ec.id}
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                      style={{ backgroundColor: ec.color }}
                    >
                      考试：{ec.name}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onChangeDayMode(dateISO, cycleDayMode(mode))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    mode === 'rest'
                      ? 'bg-[#B85D3B] text-white'
                      : mode === 'light'
                        ? 'bg-[#FEF3C7] text-[#92400E]'
                        : 'border border-[#DCD4C5] bg-[#FAF8F4] text-[#475569] hover:bg-[#EFECE4]'
                  }`}
                  title="点击切换：标准日 / 轻学日 / 休息日"
                >
                  {mode === 'rest' && <Coffee className="h-3.5 w-3.5" />}
                  {mode === 'rest'
                    ? '休息日（点击恢复）'
                    : mode === 'light'
                      ? `轻学日 (~${(state.defaultDailyHours * 0.5).toFixed(0)}h)`
                      : `标准日 (~${state.defaultDailyHours}h)`}
                </button>
              </div>

              {mode === 'rest' ? (
                <div className="mt-2 text-xs text-[#A35A3E]">休息调整日 · 自动跳过排期</div>
              ) : tasks.length === 0 ? (
                <div className="mt-2 text-xs text-[#94A3B8]">
                  {examCourses.length > 0 ? '考试当天专注应考' : '暂无排期任务'}
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {tasks.map((task) => {
                    const isDone =
                      task.phase === 1 ? task.topic.round1Status === 'done' : task.topic.round2Status === 'done';
                    const isPinned = task.phase === 1 ? task.topic.pinnedRound1 : task.topic.pinnedRound2;

                    return (
                      <div
                        key={`${task.courseId}_${task.topicId}_r${task.phase}`}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                          isDone ? 'border-[#CFE3D9] bg-[#F7FBF9]' : 'border-[#EAE4D8] bg-[#FCFBF8]'
                        }`}
                      >
                        <div
                          onClick={() => onOpenTopic(task.courseId, task.topicId, task.phase)}
                          className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-2"
                        >
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: task.courseColor }} />
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              task.phase === 1 ? 'bg-[#EDF2F7] text-[#1E3A5F]' : 'bg-[#FDF0EA] text-[#B85D3B]'
                            }`}
                          >
                            {task.phase === 1 ? '一轮' : '二轮'}
                          </span>
                          <span className={`font-medium ${isDone ? 'text-[#5A6B62] line-through' : 'text-[#18202B]'}`}>
                            专题 {task.topic.order}：{task.topic.title}
                          </span>
                          {isPinned && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-[#64748B]" title="手动调整过日期">
                              <Pin className="h-3 w-3" />
                            </span>
                          )}
                          {isDone && <CheckCircle2 className="h-4 w-4 text-[#1F7A5A]" />}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onMoveTopicDate(task.courseId, task.topicId, task.phase, addDaysISO(dateISO, -1))
                            }
                            disabled={dateISO <= todayISO}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2DACB] bg-white text-[#526071] hover:bg-[#F3EFE6] disabled:opacity-35"
                            title="前移一天"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onMoveTopicDate(task.courseId, task.topicId, task.phase, addDaysISO(dateISO, 1))
                            }
                            disabled={addDaysISO(dateISO, 1) >= task.examDate}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2DACB] bg-white text-[#526071] hover:bg-[#F3EFE6] disabled:opacity-35"
                            title="后移一天"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
};
