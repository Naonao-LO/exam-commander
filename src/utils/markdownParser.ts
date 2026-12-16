import { Course, Importance, PracticeProblem, PrincipleCard, Topic } from '../types';

export interface ParsedTopicDraft {
  order?: number;
  moduleName?: string;
  title: string;
  importance: Importance;
  summary?: string;
  cards: PrincipleCard[];
  problems: PracticeProblem[];
}

export interface ParseResult {
  topics: ParsedTopicDraft[];
  outlineCount: number;
  detailTopicCount: number;
  cardCount: number;
  problemCount: number;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeTopicTitle(raw: string): string {
  return raw
    .replace(/^专题\s*\d*\s*[：:.\-、]?\s*/i, '')
    .replace(/\[(?:高|中)\]/g, '')
    .replace(/[`*_~]/g, '')
    .replace(/（[^）]*）/g, (m) => m)
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function cleanInlineMarkdown(str: string): string {
  return str.replace(/^\*\*|\*\*$/g, '').trim();
}

function parseImportance(text: string): Importance {
  if (/中/.test(text) && !/高/.test(text)) return '中';
  return '高';
}

function parseFieldBlocks(sectionText: string): Record<string, string> {
  const lines = sectionText.split(/\r?\n/);
  const fields: Record<string, string> = {};
  let currentKey: string | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (currentKey) {
      fields[currentKey] = buffer.join('\n').trim();
    }
  };

  // Match top-level field lines like:
  // * **核心追问**：xxx
  // - **Hint 1**：xxx
  // **题干**：xxx
  const fieldRegex = /^\s*(?:[-*]\s+)?\*\*([^*]+?)\*\*\s*[：:]\s*(.*)$/;

  for (const line of lines) {
    const match = line.match(fieldRegex);
    if (match) {
      const candidateKey = match[1].trim();
      const known =
        /^(核心追问|理解逻辑链|公式与条件|易混辨析|题干|Hint\s*1|Hint\s*2|提示\s*1|提示\s*2|完整解析|易错点总结|易错点)$/i.test(
          candidateKey,
        );
      if (known) {
        flush();
        currentKey = candidateKey;
        buffer = match[2] ? [match[2]] : [];
        continue;
      }
    }
    if (currentKey) {
      buffer.push(line);
    }
  }
  flush();
  return fields;
}

function getField(fields: Record<string, string>, candidates: string[]): string {
  for (const key of Object.keys(fields)) {
    const normalized = key.replace(/\s+/g, '').toLowerCase();
    for (const c of candidates) {
      if (normalized === c.replace(/\s+/g, '').toLowerCase()) {
        return fields[key];
      }
    }
  }
  return '';
}

function parseDetailedTopics(markdown: string): ParsedTopicDraft[] {
  const topics: ParsedTopicDraft[] = [];
  // Split by `## 专题...`
  const topicHeaderRegex = /^##\s+(?:专题\s*\d*\s*[：:]\s*)?(.+)$/gm;
  const matches = [...markdown.matchAll(topicHeaderRegex)];

  for (let i = 0; i < matches.length; i++) {
    const startIdx = matches[i].index ?? 0;
    const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? markdown.length) : markdown.length;
    const rawHeader = matches[i][1].trim();
    const body = markdown.slice(startIdx + matches[i][0].length, endIdx).trim();

    // Parse header: `<专题名称> | 重要度：<高/中>`
    const headerParts = rawHeader.split(/[|｜]/);
    let title = headerParts[0]
      .replace(/^专题\s*\d*\s*[：:]\s*/, '')
      .replace(/[`*]/g, '')
      .trim();
    let importance: Importance = '高';
    if (headerParts.length > 1) {
      importance = parseImportance(headerParts.slice(1).join(' '));
    } else {
      const bracketImp = title.match(/\[(高|中)\]/);
      if (bracketImp) {
        importance = bracketImp[1] as Importance;
        title = title.replace(/\[(高|中)\]/g, '').trim();
      }
    }

    const cards: PrincipleCard[] = [];
    const problems: PracticeProblem[] = [];

    // Locate ### 原理卡 and ### 重点题型 sections
    const subSectionRegex = /^###\s+(.+)$/gm;
    const subMatches = [...body.matchAll(subSectionRegex)];

    for (let s = 0; s < subMatches.length; s++) {
      const sStart = subMatches[s].index ?? 0;
      const sEnd = s + 1 < subMatches.length ? (subMatches[s + 1].index ?? body.length) : body.length;
      const subTitle = subMatches[s][1].trim();
      const subBody = body.slice(sStart + subMatches[s][0].length, sEnd).trim();

      if (/原理卡|核心原理|知识卡/.test(subTitle)) {
        const cardRegex = /^####\s+(?:卡片\s*\d*\s*[：:]\s*)?(.+)$/gm;
        const cardMatches = [...subBody.matchAll(cardRegex)];
        for (let c = 0; c < cardMatches.length; c++) {
          const cStart = cardMatches[c].index ?? 0;
          const cEnd = c + 1 < cardMatches.length ? (cardMatches[c + 1].index ?? subBody.length) : subBody.length;
          const cTitle = cleanInlineMarkdown(cardMatches[c][1].trim());
          const cBody = subBody.slice(cStart + cardMatches[c][0].length, cEnd).trim();
          const fields = parseFieldBlocks(cBody);

          cards.push({
            id: makeId('card'),
            title: cTitle,
            coreQuestion: getField(fields, ['核心追问']) || `试着不看笔记，自己复述「${cTitle}」的核心逻辑。`,
            logicChain: getField(fields, ['理解逻辑链']) || cBody,
            formulaAndCondition: getField(fields, ['公式与条件']) || '无',
            pitfallComparison: getField(fields, ['易混辨析']) || '无',
            status: 'unseen',
          });
        }
      } else if (/重点题|题型|代练|例题/.test(subTitle)) {
        const probRegex = /^####\s+(?:题型\s*\d*\s*[：:]\s*)?(.+)$/gm;
        const probMatches = [...subBody.matchAll(probRegex)];
        for (let p = 0; p < probMatches.length; p++) {
          const pStart = probMatches[p].index ?? 0;
          const pEnd = p + 1 < probMatches.length ? (probMatches[p + 1].index ?? subBody.length) : subBody.length;
          const pType = cleanInlineMarkdown(probMatches[p][1].trim());
          const pBody = subBody.slice(pStart + probMatches[p][0].length, pEnd).trim();
          const fields = parseFieldBlocks(pBody);

          problems.push({
            id: makeId('prob'),
            typeLabel: pType,
            stem: getField(fields, ['题干']) || pBody,
            hint1: getField(fields, ['Hint 1', 'Hint1', '提示1']) || '先回忆本专题的核心机理和涉及的基本物理定律。',
            hint2: getField(fields, ['Hint 2', 'Hint2', '提示2']) || '列出关键公式或边界条件，检查单位与前提假设。',
            solution: getField(fields, ['完整解析']) || '暂无解析',
            mistakeSummary: getField(fields, ['易错点总结', '易错点']) || undefined,
            status: 'unseen',
          });
        }
      }
    }

    if (title) {
      topics.push({
        title,
        importance,
        cards,
        problems,
      });
    }
  }

  return topics;
}

function parseOutlineTopics(markdown: string): ParsedTopicDraft[] {
  // Only scan text before the first `## 专题` block if both outline and details were pasted together
  const firstDetailIdx = markdown.search(/^##\s+专题/m);
  const outlineZone = firstDetailIdx >= 0 ? markdown.slice(0, firstDetailIdx) : markdown;

  const lines = outlineZone.split(/\r?\n/);
  const topics: ParsedTopicDraft[] = [];
  let currentModule: string | undefined;
  let lastTopic: ParsedTopicDraft | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Module heading: ### 第一模块：xxx
    const modMatch = line.match(/^#{2,4}\s+(.+)$/);
    if (modMatch && !/^专题/.test(modMatch[1].trim())) {
      currentModule = modMatch[1].replace(/[`*]/g, '').trim();
      continue;
    }

    // Topic outline item:
    // 1. **专题 1：xxx `[高]**`
    // 1. 专题 1：xxx [高]
    // - **专题 2：xxx** [中]
    const itemMatch = line.match(/^(?:(\d+)\.\s+|[-*]\s+)(?:\*\*)?专题\s*(\d+)?\s*[：:]\s*(.+)$/);
    if (itemMatch) {
      const orderNum = Number(itemMatch[2] || itemMatch[1] || topics.length + 1);
      let rest = itemMatch[3].trim();
      let importance: Importance = '高';
      const impMatch = rest.match(/\[(高|中)\]/);
      if (impMatch) {
        importance = impMatch[1] as Importance;
      }
      const cleanTitle = rest
        .replace(/`?\[(高|中)\](?:\*\*)?`?/g, '')
        .replace(/[`*]+$/g, '')
        .replace(/^\*\*|\*\*$/g, '')
        .trim();

      if (cleanTitle) {
        lastTopic = {
          order: orderNum,
          moduleName: currentModule,
          title: cleanTitle,
          importance,
          cards: [],
          problems: [],
        };
        topics.push(lastTopic);
      }
      continue;
    }

    // Core summary bullet under outline item
    const summaryMatch = line.match(/^[-*]\s*(?:\*\*)?核心考点(?:\*\*)?\s*[：:]\s*(.+)$/);
    if (summaryMatch && lastTopic) {
      lastTopic.summary = summaryMatch[1].trim();
    }
  }

  return topics;
}

export function parseStudyMarkdown(markdown: string): ParseResult {
  const outlineTopics = parseOutlineTopics(markdown);
  const detailedTopics = parseDetailedTopics(markdown);

  // Merge outline + detailed if pasted in one go
  const merged: ParsedTopicDraft[] = [...outlineTopics];

  for (const detail of detailedTopics) {
    const normDetail = normalizeTopicTitle(detail.title);
    const existing = merged.find((t) => {
      const normExist = normalizeTopicTitle(t.title);
      return normExist === normDetail || normExist.includes(normDetail) || normDetail.includes(normExist);
    });

    if (existing) {
      existing.importance = detail.importance || existing.importance;
      if (detail.cards.length > 0) existing.cards = detail.cards;
      if (detail.problems.length > 0) existing.problems = detail.problems;
    } else {
      merged.push(detail);
    }
  }

  const cardCount = merged.reduce((sum, t) => sum + t.cards.length, 0);
  const problemCount = merged.reduce((sum, t) => sum + t.problems.length, 0);

  return {
    topics: merged,
    outlineCount: outlineTopics.length,
    detailTopicCount: detailedTopics.length,
    cardCount,
    problemCount,
  };
}

export function mergeParsedIntoCourse(course: Course, parsed: ParsedTopicDraft[]): Course {
  const nextTopics: Topic[] = course.topics.map((t) => ({ ...t }));
  let nextOrder = nextTopics.reduce((max, t) => Math.max(max, t.order), 0) + 1;

  for (const draft of parsed) {
    const normDraft = normalizeTopicTitle(draft.title);
    const matchIdx = nextTopics.findIndex((t) => {
      const normExist = normalizeTopicTitle(t.title);
      return normExist === normDraft || normExist.includes(normDraft) || normDraft.includes(normExist);
    });

    if (matchIdx >= 0) {
      const existing = nextTopics[matchIdx];
      nextTopics[matchIdx] = {
        ...existing,
        importance: draft.importance || existing.importance,
        moduleName: draft.moduleName || existing.moduleName,
        summary: draft.summary || existing.summary,
        // Replace cards/problems only when draft actually provides them, preserving existing mastery if titles match
        cards:
          draft.cards.length > 0
            ? draft.cards.map((nc) => {
                const old = existing.cards.find((oc) => oc.title === nc.title);
                return old ? { ...nc, id: old.id, status: old.status } : nc;
              })
            : existing.cards,
        problems:
          draft.problems.length > 0
            ? draft.problems.map((np, idx) => {
                const old = existing.problems[idx];
                return old && old.typeLabel === np.typeLabel ? { ...np, id: old.id, status: old.status } : np;
              })
            : existing.problems,
      };
    } else {
      nextTopics.push({
        id: makeId('topic'),
        order: draft.order ?? nextOrder++,
        moduleName: draft.moduleName,
        title: draft.title,
        importance: draft.importance,
        summary: draft.summary,
        cards: draft.cards,
        problems: draft.problems,
        round1Status: 'todo',
        round2Status: 'todo',
      });
    }
  }

  nextTopics.sort((a, b) => a.order - b.order);
  return {
    ...course,
    topics: nextTopics,
  };
}
