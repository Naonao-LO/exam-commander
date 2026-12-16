import React, { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, Eye, Flag, Lightbulb, PenTool, Sparkles } from 'lucide-react';
import { AppState, ItemStatus } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ReviewPoolViewProps {
  state: AppState;
  onUpdateCardStatus: (courseId: string, topicId: string, cardId: string, status: ItemStatus) => void;
  onUpdateProblemStatus: (courseId: string, topicId: string, problemId: string, status: ItemStatus) => void;
  onOpenTopic: (courseId: string, topicId: string, phase: 1 | 2) => void;
}

export const ReviewPoolView: React.FC<ReviewPoolViewProps> = ({
  state,
  onUpdateCardStatus,
  onUpdateProblemStatus,
  onOpenTopic,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'fuzzy' | 'quick_pass'>('fuzzy');
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const [probStage, setProbStage] = useState<Record<string, number>>({});

  const targetCourses =
    selectedCourseId === 'all' ? state.courses : state.courses.filter((c) => c.id === selectedCourseId);

  const fuzzyCards = targetCourses.flatMap((c) =>
    c.topics.flatMap((t) =>
      t.cards
        .filter((card) => card.status === 'fuzzy')
        .map((card) => ({ course: c, topic: t, card })),
    ),
  );

  const fuzzyProblems = targetCourses.flatMap((c) =>
    c.topics.flatMap((t) =>
      t.problems
        .filter((prob) => prob.status === 'fuzzy')
        .map((prob) => ({ course: c, topic: t, prob })),
    ),
  );

  const allCards = targetCourses.flatMap((c) =>
    c.topics.flatMap((t) => t.cards.map((card) => ({ course: c, topic: t, card }))),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DFD3] bg-white p-5">
        <div>
          <h2 className="text-base font-bold text-[#18202B]">二轮速过 & 薄弱急救池</h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            一轮里随手标为“模糊/卡壳”的原理卡与重点题会汇总在这里，二轮过通一条直接划掉。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="rounded-xl border border-[#DCD4C5] bg-[#FAF8F4] px-3 py-1.5 text-xs font-medium text-[#1C2430]"
          >
            <option value="all">全部科目</option>
            {state.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="flex rounded-xl bg-[#F4F1EA] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setViewMode('fuzzy')}
              className={`rounded-lg px-3 py-1.5 transition ${
                viewMode === 'fuzzy' ? 'bg-white text-[#B85D3B] shadow-xs' : 'text-[#526071]'
              }`}
            >
              薄弱急救池 ({fuzzyCards.length + fuzzyProblems.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('quick_pass')}
              className={`rounded-lg px-3 py-1.5 transition ${
                viewMode === 'quick_pass' ? 'bg-white text-[#1E3A5F] shadow-xs' : 'text-[#526071]'
              }`}
            >
              全课原理快刷 ({allCards.length})
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'fuzzy' ? (
        fuzzyCards.length === 0 && fuzzyProblems.length === 0 ? (
          <div className="rounded-3xl border border-[#E5DFD3] bg-white p-10 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF7F1] text-[#1F7A5A]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-[#18202B]">当前薄弱池为空</h3>
            <p className="mt-1.5 text-sm text-[#64748B]">
              一轮精学时，遇到没完全顺通的原理卡或卡壳题，点击「模糊/卡壳·入二轮」就会自动收进这里。
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {fuzzyCards.length > 0 && (
              <section className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C2430]">
                  <BookOpen className="h-4 w-4 text-[#1E3A5F]" />
                  待二轮攻克的原理卡（{fuzzyCards.length}）
                </h3>
                {fuzzyCards.map(({ course, topic, card }) => {
                  const isOpen = !!openMap[card.id];
                  return (
                    <div key={card.id} className="rounded-2xl border border-[#E5C6B8] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className="rounded-full px-2 py-0.5 font-medium text-white"
                            style={{ backgroundColor: course.color }}
                          >
                            {course.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenTopic(course.id, topic.id, 2)}
                            className="text-[#526071] hover:text-[#1E3A5F] hover:underline"
                          >
                            专题 {topic.order}：{topic.title}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdateCardStatus(course.id, topic.id, card.id, 'mastered')}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1F7A5A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#196449]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          已掌握 · 移出
                        </button>
                      </div>

                      <h4 className="mt-2 text-base font-bold text-[#18202B]">{card.title}</h4>
                      <div className="mt-2.5 rounded-xl border border-[#EAE4D8] bg-[#FAF8F4] px-3.5 py-2.5">
                        <MarkdownRenderer content={card.coreQuestion} />
                      </div>

                      <button
                        type="button"
                        onClick={() => setOpenMap((p) => ({ ...p, [card.id]: !p[card.id] }))}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A5F]"
                      >
                        {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        {isOpen ? '收起解析' : '展开理解逻辑链与公式'}
                      </button>

                      {isOpen && (
                        <div className="mt-3 space-y-2.5 border-t border-[#EFECE4] pt-3">
                          <MarkdownRenderer content={card.logicChain} />
                          {card.formulaAndCondition && card.formulaAndCondition !== '无' && (
                            <div className="rounded-xl border border-[#EAE4D8] bg-[#FCFBF8] p-3">
                              <MarkdownRenderer content={card.formulaAndCondition} />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {fuzzyProblems.length > 0 && (
              <section className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C2430]">
                  <PenTool className="h-4 w-4 text-[#B85D3B]" />
                  待二轮重练的重点题（{fuzzyProblems.length}）
                </h3>
                {fuzzyProblems.map(({ course, topic, prob }) => {
                  const stage = probStage[prob.id] || 0;
                  return (
                    <div key={prob.id} className="rounded-2xl border border-[#E5C6B8] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className="rounded-full px-2 py-0.5 font-medium text-white"
                            style={{ backgroundColor: course.color }}
                          >
                            {course.name}
                          </span>
                          <span className="rounded bg-[#F1ECE2] px-2 py-0.5 font-medium text-[#475569]">
                            {prob.typeLabel}
                          </span>
                          <span className="text-[#64748B]">专题 {topic.order}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdateProblemStatus(course.id, topic.id, prob.id, 'mastered')}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1F7A5A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#196449]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          已攻克 · 移出
                        </button>
                      </div>

                      <div className="mt-3">
                        <MarkdownRenderer content={prob.stem} />
                      </div>

                      <div className="mt-3.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setProbStage((p) => ({ ...p, [prob.id]: stage === 1 ? 0 : 1 }))}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCD4C5] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#1E3A5F]"
                        >
                          <Lightbulb className="h-3.5 w-3.5" />
                          Hint 1
                        </button>
                        <button
                          type="button"
                          onClick={() => setProbStage((p) => ({ ...p, [prob.id]: stage === 2 ? 1 : 2 }))}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCD4C5] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#1E3A5F]"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Hint 2
                        </button>
                        <button
                          type="button"
                          onClick={() => setProbStage((p) => ({ ...p, [prob.id]: stage === 3 ? 0 : 3 }))}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-3 py-1 text-xs font-medium text-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {stage >= 3 ? '收起解析' : '查看解析'}
                        </button>
                      </div>

                      {stage >= 1 && (
                        <div className="mt-3 space-y-2">
                          <div className="rounded-xl bg-[#F5F8FC] p-3 text-sm">
                            <div className="mb-1 text-xs font-semibold text-[#1E3A5F]">Hint 1</div>
                            <MarkdownRenderer content={prob.hint1} />
                          </div>
                          {stage >= 2 && (
                            <div className="rounded-xl bg-[#EEF4FB] p-3 text-sm">
                              <div className="mb-1 text-xs font-semibold text-[#1E3A5F]">Hint 2</div>
                              <MarkdownRenderer content={prob.hint2} />
                            </div>
                          )}
                          {stage >= 3 && (
                            <div className="rounded-xl bg-[#F7FBF9] p-3.5 text-sm">
                              <div className="mb-1 text-xs font-semibold text-[#1F7A5A]">完整解析</div>
                              <MarkdownRenderer content={prob.solution} />
                              {prob.mistakeSummary && (
                                <div className="mt-2 rounded-lg bg-[#FDF6F1] p-2.5 text-xs text-[#9D4E30]">
                                  <strong>易错点：</strong>
                                  <MarkdownRenderer content={prob.mistakeSummary} />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )
      ) : (
        /* Quick Pass Mode: ultra-compact list of all core questions & logic chains for Round 2 speed review */
        <div className="space-y-3">
          {allCards.length === 0 ? (
            <div className="rounded-2xl border border-[#E5DFD3] bg-white p-8 text-center text-sm text-[#64748B]">
              所选科目还没有导入原理卡片。
            </div>
          ) : (
            allCards.map(({ course, topic, card }) => {
              const isOpen = !!openMap[`qp_${card.id}`];
              return (
                <div
                  key={card.id}
                  className="rounded-2xl border border-[#E5DFD3] bg-white px-5 py-4 transition hover:border-[#C9C0AF]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div
                      onClick={() => setOpenMap((p) => ({ ...p, [`qp_${card.id}`]: !p[`qp_${card.id}`] }))}
                      className="flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#64748B]">
                        <span className="font-semibold" style={{ color: course.color }}>
                          {course.name} · 专题 {topic.order}
                        </span>
                        {card.status === 'fuzzy' && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#FDF0EA] px-1.5 py-0.5 font-medium text-[#B85D3B]">
                            <Flag className="h-3 w-3" /> 曾标模糊
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-semibold text-[#18202B]">{card.title}</div>
                      <div className="mt-1 text-sm text-[#475569]">
                        <MarkdownRenderer content={card.coreQuestion} />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setOpenMap((p) => ({ ...p, [`qp_${card.id}`]: !p[`qp_${card.id}`] }))}
                      className="shrink-0 rounded-lg border border-[#DCD4C5] px-2.5 py-1 text-xs font-medium text-[#1E3A5F]"
                    >
                      {isOpen ? '收起' : '看逻辑链'}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="mt-3 space-y-2 border-t border-[#EFECE4] pt-3">
                      <MarkdownRenderer content={card.logicChain} />
                      {card.formulaAndCondition && card.formulaAndCondition !== '无' && (
                        <div className="rounded-xl bg-[#FAF8F4] p-3">
                          <MarkdownRenderer content={card.formulaAndCondition} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
