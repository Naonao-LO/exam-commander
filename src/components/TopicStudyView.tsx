import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Eye,
  Flag,
  Lightbulb,
  PenTool,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Course, ItemStatus, PracticeProblem, PrincipleCard, Topic } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface TopicStudyViewProps {
  course: Course;
  topic: Topic;
  phase: 1 | 2;
  onBack: () => void;
  onToggleTopicDone: (courseId: string, topicId: string, phase: 1 | 2) => void;
  onUpdateCardStatus: (courseId: string, topicId: string, cardId: string, status: ItemStatus) => void;
  onUpdateProblemStatus: (courseId: string, topicId: string, problemId: string, status: ItemStatus) => void;
  onGoImport: (courseId: string) => void;
}

export const TopicStudyView: React.FC<TopicStudyViewProps> = ({
  course,
  topic,
  phase,
  onBack,
  onToggleTopicDone,
  onUpdateCardStatus,
  onUpdateProblemStatus,
  onGoImport,
}) => {
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [problemStage, setProblemStage] = useState<Record<string, number>>({});
  const [onlyFuzzy, setOnlyFuzzy] = useState(phase === 2 && (topic.cards.some((c) => c.status === 'fuzzy') || topic.problems.some((p) => p.status === 'fuzzy')));

  const isDone = phase === 1 ? topic.round1Status === 'done' : topic.round2Status === 'done';

  const visibleCards = onlyFuzzy ? topic.cards.filter((c) => c.status === 'fuzzy') : topic.cards;
  const visibleProblems = onlyFuzzy ? topic.problems.filter((p) => p.status === 'fuzzy') : topic.problems;

  const fuzzyCardCount = topic.cards.filter((c) => c.status === 'fuzzy').length;
  const fuzzyProbCount = topic.problems.filter((p) => p.status === 'fuzzy').length;

  const toggleCard = (id: string) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const advanceProblemStage = (id: string, targetStage: number) => {
    setProblemStage((prev) => ({
      ...prev,
      [id]: prev[id] === targetStage ? targetStage - 1 : targetStage,
    }));
  };

  const renderCard = (card: PrincipleCard, idx: number) => {
    const isOpen = !!expandedCards[card.id];
    const hasFormula = card.formulaAndCondition && card.formulaAndCondition.trim() !== '无';
    const hasPitfall = card.pitfallComparison && card.pitfallComparison.trim() !== '无';

    return (
      <div
        key={card.id}
        className={`rounded-2xl border bg-white p-5 transition-all ${
          card.status === 'fuzzy'
            ? 'border-[#D98A6C] shadow-sm'
            : card.status === 'mastered'
              ? 'border-[#B9D8CB] bg-[#FCFDFC]'
              : 'border-[#E5DFD3]'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F1ECE2] text-xs font-semibold text-[#1E3A5F]">
              {idx + 1}
            </span>
            <h4 className="text-base font-semibold text-[#1C2430]">{card.title}</h4>
          </div>
          {card.status !== 'unseen' && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                card.status === 'mastered'
                  ? 'bg-[#E6F4EE] text-[#1F7A5A]'
                  : 'bg-[#FDF0EA] text-[#B85D3B]'
              }`}
            >
              {card.status === 'mastered' ? '已理解' : '模糊 · 待二轮'}
            </span>
          )}
        </div>

        {/* Always-visible core question to trigger active recall */}
        <div className="mt-3 rounded-xl border border-[#EAE4D8] bg-[#FAF8F4] px-4 py-3">
          <div className="mb-1 text-xs font-semibold tracking-wide text-[#736B5E]">核心追问（合书先自己顺一遍）</div>
          <MarkdownRenderer content={card.coreQuestion} className="font-medium text-[#1C2430]" />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleCard(card.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD4C5] bg-white px-3.5 py-2 text-sm font-medium text-[#1E3A5F] transition hover:bg-[#F5F2EB]"
          >
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            {isOpen ? '收起理解链与公式' : '展开理解逻辑链与公式'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateCardStatus(course.id, topic.id, card.id, card.status === 'mastered' ? 'unseen' : 'mastered')
              }
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                card.status === 'mastered'
                  ? 'bg-[#1F7A5A] text-white'
                  : 'border border-[#D7E6DF] bg-[#F3FAF7] text-[#1F7A5A] hover:bg-[#E4F4ED]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              已通
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateCardStatus(course.id, topic.id, card.id, card.status === 'fuzzy' ? 'unseen' : 'fuzzy')
              }
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                card.status === 'fuzzy'
                  ? 'bg-[#B85D3B] text-white'
                  : 'border border-[#EED7CD] bg-[#FDF5F1] text-[#B85D3B] hover:bg-[#F9E7DF]'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              模糊·入二轮
            </button>
          </div>
        </div>

        {isOpen && (
          <div className="mt-4 space-y-3.5 border-t border-[#EEE9DE] pt-4">
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">理解逻辑链</div>
              <MarkdownRenderer content={card.logicChain} />
            </div>

            {hasFormula && (
              <div className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] p-3.5">
                <div className="mb-1 text-xs font-semibold text-[#1E3A5F]">公式与适用条件</div>
                <MarkdownRenderer content={card.formulaAndCondition} />
              </div>
            )}

            {hasPitfall && (
              <div className="rounded-xl border border-[#F0DCCF] bg-[#FDF8F4] p-3.5">
                <div className="mb-1 text-xs font-semibold text-[#B85D3B]">易混辨析</div>
                <MarkdownRenderer content={card.pitfallComparison} />
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderProblem = (prob: PracticeProblem, idx: number) => {
    const stage = problemStage[prob.id] || 0;

    return (
      <div
        key={prob.id}
        className={`rounded-2xl border bg-white p-5 transition-all ${
          prob.status === 'fuzzy'
            ? 'border-[#D98A6C] shadow-sm'
            : prob.status === 'mastered'
              ? 'border-[#B9D8CB] bg-[#FCFDFC]'
              : 'border-[#E5DFD3]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#1E3A5F] text-xs font-semibold text-white">
              Q{idx + 1}
            </span>
            <span className="rounded-md bg-[#F1ECE2] px-2.5 py-0.5 text-xs font-medium text-[#4A5568]">
              {prob.typeLabel}
            </span>
          </div>
          {prob.status !== 'unseen' && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                prob.status === 'mastered'
                  ? 'bg-[#E6F4EE] text-[#1F7A5A]'
                  : 'bg-[#FDF0EA] text-[#B85D3B]'
              }`}
            >
              {prob.status === 'mastered' ? '独立已通' : '卡壳 · 待二轮'}
            </span>
          )}
        </div>

        {/* Problem stem */}
        <div className="mt-3.5 text-[15.5px] leading-relaxed text-[#18202B]">
          <MarkdownRenderer content={prob.stem} />
        </div>

        {/* Progressive hints & solution controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEE9DE] pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => advanceProblemStage(prob.id, 1)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                stage >= 1
                  ? 'bg-[#1E3A5F] text-white'
                  : 'border border-[#D8D1C3] bg-[#FAF8F4] text-[#334155] hover:bg-[#EFECE4]'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              Hint 1 · 思路方向
            </button>
            <button
              type="button"
              onClick={() => advanceProblemStage(prob.id, 2)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                stage >= 2
                  ? 'bg-[#1E3A5F] text-white'
                  : 'border border-[#D8D1C3] bg-[#FAF8F4] text-[#334155] hover:bg-[#EFECE4]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Hint 2 · 关键公式
            </button>
            <button
              type="button"
              onClick={() => advanceProblemStage(prob.id, 3)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                stage >= 3
                  ? 'bg-[#2C4F40] text-white'
                  : 'border border-[#D8D1C3] bg-white text-[#1E3A5F] hover:bg-[#F5F2EB]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {stage >= 3 ? '收起完整解析' : '核对完整解析'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateProblemStatus(course.id, topic.id, prob.id, prob.status === 'mastered' ? 'unseen' : 'mastered')
              }
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                prob.status === 'mastered'
                  ? 'bg-[#1F7A5A] text-white'
                  : 'border border-[#D7E6DF] bg-[#F3FAF7] text-[#1F7A5A] hover:bg-[#E4F4ED]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              独立通
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateProblemStatus(course.id, topic.id, prob.id, prob.status === 'fuzzy' ? 'unseen' : 'fuzzy')
              }
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                prob.status === 'fuzzy'
                  ? 'bg-[#B85D3B] text-white'
                  : 'border border-[#EED7CD] bg-[#FDF5F1] text-[#B85D3B] hover:bg-[#F9E7DF]'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              卡壳·入二轮
            </button>
          </div>
        </div>

        {/* Progressive revealed panels */}
        {stage >= 1 && (
          <div className="mt-3.5 space-y-2.5">
            <div className="rounded-xl border border-[#DCE4EE] bg-[#F5F8FC] p-3.5">
              <div className="mb-1 text-xs font-semibold text-[#1E3A5F]">Hint 1 · 思考切入点</div>
              <MarkdownRenderer content={prob.hint1} />
            </div>

            {stage >= 2 && (
              <div className="rounded-xl border border-[#DCE4EE] bg-[#EEF4FB] p-3.5">
                <div className="mb-1 text-xs font-semibold text-[#1E3A5F]">Hint 2 · 关键公式与边界条件</div>
                <MarkdownRenderer content={prob.hint2} />
              </div>
            )}

            {stage >= 3 && (
              <div className="rounded-xl border border-[#D4E6DD] bg-[#F7FBF9] p-4">
                <div className="mb-1.5 text-xs font-semibold text-[#1F7A5A]">完整解析</div>
                <MarkdownRenderer content={prob.solution} />

                {prob.mistakeSummary && (
                  <div className="mt-3 rounded-lg border border-[#F0DCCF] bg-[#FDF6F1] px-3.5 py-2.5">
                    <div className="mb-0.5 text-xs font-semibold text-[#B85D3B]">易错点总结</div>
                    <MarkdownRenderer content={prob.mistakeSummary} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-4xl pb-16">
      {/* Top sticky header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DFD3] bg-white px-5 py-4 shadow-xs">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] text-[#334155] transition hover:bg-[#EFECE4]"
            title="返回"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium text-white"
                style={{ backgroundColor: course.color }}
              >
                {course.name}
              </span>
              <span className="rounded-full bg-[#EFECE4] px-2.5 py-0.5 font-medium text-[#1E3A5F]">
                {phase === 1 ? '一轮精学' : '二轮速过'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  topic.importance === '高' ? 'bg-[#FDF0EA] text-[#B85D3B]' : 'bg-[#F1F5F9] text-[#475569]'
                }`}
              >
                重要度：{topic.importance}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-[#18202B] sm:text-xl">
              专题 {topic.order}：{topic.title}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleTopicDone(course.id, topic.id, phase)}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            isDone
              ? 'bg-[#1F7A5A] text-white shadow-xs hover:bg-[#196449]'
              : 'border border-[#1E3A5F] bg-[#1E3A5F] text-white hover:bg-[#162C49]'
          }`}
        >
          {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
          {isDone ? `第${phase}轮已完成` : `标记第${phase}轮已攻克`}
        </button>
      </div>

      {/* Round 2 quick filter banner */}
      {phase === 2 && (fuzzyCardCount > 0 || fuzzyProbCount > 0) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EED7CD] bg-[#FDF7F3] px-4 py-3 text-sm">
          <div className="text-[#8F4326]">
            二轮速过提示：本专题有 <strong>{fuzzyCardCount}</strong> 张模糊原理卡、<strong>{fuzzyProbCount}</strong>{' '}
            道卡壳重点题。
          </div>
          <button
            type="button"
            onClick={() => setOnlyFuzzy((v) => !v)}
            className="rounded-lg border border-[#DFB5A4] bg-white px-3 py-1 text-xs font-semibold text-[#B85D3B] hover:bg-[#FDF0EA]"
          >
            {onlyFuzzy ? '显示本专题全部内容' : '只看一轮薄弱项'}
          </button>
        </div>
      )}

      {/* Outline summary if no detailed content yet */}
      {topic.cards.length === 0 && topic.problems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D6CFC1] bg-white p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F0E7] text-[#1E3A5F]">
            <Upload className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-[#1C2430]">本专题目前只有大纲，尚未导入原理卡与重点题</h3>
          {topic.summary && (
            <div className="mx-auto mt-3 max-w-2xl rounded-xl border border-[#ECE7DC] bg-[#FAF8F4] p-4 text-left">
              <div className="mb-1 text-xs font-semibold text-[#64748B]">大纲核心考点</div>
              <MarkdownRenderer content={topic.summary} />
            </div>
          )}
          <button
            type="button"
            onClick={() => onGoImport(course.id)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
          >
            <Upload className="h-4 w-4" />
            去导入本专题的 Gemini 复习包
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Section 1: Principle Cards */}
          <section>
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#1E3A5F]" />
                <h3 className="text-base font-bold text-[#1C2430]">
                  第一步：理清原理 · 理解着背
                  <span className="ml-2 text-xs font-normal text-[#64748B]">（共 {visibleCards.length} 张）</span>
                </h3>
              </div>
            </div>
            {visibleCards.length === 0 ? (
              <div className="rounded-xl border border-[#EAE4D8] bg-white/70 p-4 text-sm text-[#64748B]">
                本专题暂无标记为“模糊”的原理卡。
              </div>
            ) : (
              <div className="space-y-3.5">{visibleCards.map((c, idx) => renderCard(c, idx))}</div>
            )}
          </section>

          {/* Section 2: Practice Problems */}
          <section>
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PenTool className="h-5 w-5 text-[#B85D3B]" />
                <h3 className="text-base font-bold text-[#1C2430]">
                  第二步：重点题型 · 纸上自主代练
                  <span className="ml-2 text-xs font-normal text-[#64748B]">（共 {visibleProblems.length} 题）</span>
                </h3>
              </div>
              <span className="text-xs text-[#6B7280]">建议先在草稿纸独立推演，卡壳再逐级点开 Hint</span>
            </div>
            {visibleProblems.length === 0 ? (
              <div className="rounded-xl border border-[#EAE4D8] bg-white/70 p-4 text-sm text-[#64748B]">
                本专题暂无标记为“卡壳”的重点题。
              </div>
            ) : (
              <div className="space-y-4">{visibleProblems.map((p, idx) => renderProblem(p, idx))}</div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
