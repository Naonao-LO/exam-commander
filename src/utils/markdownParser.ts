import { ChecklistItem, Course, Importance, PracticeProblem, PrincipleCard, Topic } from '../types';

export interface ParsedTopicDraft {
  order?: number;
  moduleName?: string;
  title: string;
  importance: Importance;
  summary?: string;
  notesMarkdown?: string;
  checklist?: ChecklistItem[];
  cards: PrincipleCard[];
  problems: PracticeProblem[];
}

export interface ParseResult {
  topics: ParsedTopicDraft[];
  mode: 'structured' | 'natural';
  outlineCount: number;
  detailTopicCount: number;
  cardCount: number;
  problemCount: number;
  checklistCount: number;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeTopicTitle(raw: string): string {
  return raw
    .replace(/^专题\s*\d*\s*[：:.\-、]?\s*/i, '')
    .replace(/\[(?:高|中|低)\]/g, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[`*_~☆★]/g, '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function extractSectionCode(title: string): string | null {
  const m = title.match(/\b(\d+\.\d+)\b/);
  return m ? m[1] : null;
}

function cleanInlineMarkdown(str: string): string {
  return str.replace(/^\*\*|\*\*$/g, '').trim();
}

function inferImportance(text: string, fallback: Importance = '中'): Importance {
  if (/☆☆☆|★★★|明确必考|必考核心|肯定要考|必考|\[高\]|重要度\s*[：:]\s*高/.test(text)) {
    return '高';
  }
  if (/了解即可|不作重点|略看|\[低\]|重要度\s*[：:]\s*低|(?:^|[^☆])☆(?:[^☆]|$)/.test(text)) {
    return '低';
  }
  if (/☆☆|★★|高频|重点|\[中\]|重要度\s*[：:]\s*中/.test(text)) {
    return '中';
  }
  return fallback;
}

function extractChecklistItems(markdown: string): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const lines = markdown.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    const m = line.match(/^(?:[-*]\s*)?(?:\[\s?\]|□|☐)\s+(.+)$/);
    if (m) {
      const text = m[1].replace(/\*\*/g, '').trim();
      if (text.length >= 2) {
        items.push({ id: makeId('chk'), text, done: false });
      }
    }
  }
  return items;
}

/**
 * Reads any weight summary table at the top of natural Gemini notes
 * (e.g. `| ☆☆☆ 明确必考 | 2.5 齿轮齿形加工 | ... |`) and maps section codes/titles to Importance.
 */
function extractWeightHintsFromText(markdown: string): Record<string, Importance> {
  const map: Record<string, Importance> = {};
  const lines = markdown.split(/\r?\n/);

  for (const line of lines) {
    if (!line.includes('|')) continue;
    const cells = line
      .split('|')
      .map((c) => c.trim())
      .filter(Boolean);
    if (cells.length < 2) continue;
    const joined = cells.join(' ');
    const imp = inferImportance(joined, '中');
    // Only record rows that actually mention a weight cue
    if (!/☆|★|必考|高频|重点|了解/.test(joined)) continue;

    for (const cell of cells) {
      const code = extractSectionCode(cell);
      if (code) {
        map[code] = imp;
      }
      const norm = normalizeTopicTitle(cell);
      if (norm.length >= 2 && !/^(明确必考|高频重点|重点细节|了解即可|重要程度|章节内容)$/.test(norm)) {
        map[norm] = imp;
      }
    }
  }

  return map;
}

/**
 * Checks whether a line looks like a natural chapter/section heading, e.g.:
 * - `2.1 外圆面加工（重点：...）`
 * - `### 2.5 齿轮齿形加工`
 * - `**2.8 零件结构工艺性**`
 * - `## 第 2 章 常用表面切削加工`
 */
function matchNaturalSectionHeader(
  rawLine: string,
): { level: 'chapter' | 'section'; rawTitle: string; sectionCode?: string } | null {
  const line = rawLine.trim();
  if (!line || line.startsWith('|') || line.startsWith('>') || /^[-*•▪■□☐]/.test(line)) {
    return null;
  }

  // Strip optional markdown heading `#` and bold `**`
  const isMdHeading = /^#{1,4}\s+/.test(line);
  const stripped = line
    .replace(/^#{1,4}\s+/, '')
    .replace(/^\*\*(.+)\*\*$/, '$1')
    .trim();

  // Skip meta/noise headings from chat exports
  if (/^(【第\s*\d+\s*轮|复习总原则|考前通关自检|考场\s*\d+\s*秒|第\s*\d+\s*章\s*逐节详细)/.test(stripped)) {
    return null;
  }

  // 1) Numbered sub-section like `2.1 外圆面加工` or `2.6 成形面加工 & 2.7 光整加工`
  const subSecMatch = stripped.match(/^(\d+\.\d+)\s+(.+)$/);
  if (subSecMatch && stripped.length <= 90) {
    return {
      level: 'section',
      rawTitle: stripped,
      sectionCode: subSecMatch[1],
    };
  }

  // 2) Chapter heading like `第 1 章 ...` or `第一章 ...`
  const chapterMatch = stripped.match(/^第\s*[0-9一二三四五六七八九十]+\s*章[\s：:·\-]*(.*)$/);
  if (chapterMatch && stripped.length <= 80) {
    return {
      level: 'chapter',
      rawTitle: stripped,
    };
  }

  // 3) Markdown `##` or `###` heading with Chinese numbered section like `一、P73~P74...` or general topic heading
  if (isMdHeading && stripped.length >= 2 && stripped.length <= 70) {
    if (/^[一二三四五六七八九十]+[、.．]/.test(stripped) || /^##\s+/.test(line)) {
      return {
        level: 'section',
        rawTitle: stripped,
      };
    }
  }

  return null;
}

function parseNaturalStudyNotes(markdown: string): ParsedTopicDraft[] {
  const weightHints = extractWeightHintsFromText(markdown);
  const lines = markdown.split(/\r?\n/);

  interface RawBlock {
    level: 'chapter' | 'section';
    rawTitle: string;
    sectionCode?: string;
    moduleName?: string;
    bodyLines: string[];
  }

  const blocks: RawBlock[] = [];
  let currentChapterName: string | undefined;
  let currentBlock: RawBlock | null = null;

  for (const line of lines) {
    const header = matchNaturalSectionHeader(line);
    if (header) {
      if (header.level === 'chapter') {
        currentChapterName = header.rawTitle;
        currentBlock = {
          level: 'chapter',
          rawTitle: header.rawTitle,
          moduleName: header.rawTitle,
          bodyLines: [],
        };
        blocks.push(currentBlock);
      } else {
        currentBlock = {
          level: 'section',
          rawTitle: header.rawTitle,
          sectionCode: header.sectionCode,
          moduleName: currentChapterName,
          bodyLines: [],
        };
        blocks.push(currentBlock);
      }
      continue;
    }

    if (currentBlock) {
      currentBlock.bodyLines.push(line);
    }
  }

  // If we have concrete sub-sections (`2.1`, `2.2`...), drop empty wrapper chapter headings that only introduce them
  const hasSections = blocks.some((b) => b.level === 'section');
  const effectiveBlocks = hasSections
    ? blocks.filter((b) => b.level === 'section' || b.bodyLines.join('\n').trim().length > 120)
    : blocks;

  // Fallback: if user pasted a single unstructured note without recognizable headings, import as 1 whole study section
  if (effectiveBlocks.length === 0) {
    const trimmed = markdown.trim();
    if (!trimmed) return [];
    const firstNonEmpty =
      trimmed
        .split(/\r?\n/)
        .map((l) => l.replace(/^[#*>\-\s]+/, '').trim())
        .find((l) => l.length > 0) || '复习重点笔记';
    const title = firstNonEmpty.slice(0, 36);
    return [
      {
        title,
        importance: inferImportance(trimmed, '高'),
        notesMarkdown: trimmed,
        checklist: extractChecklistItems(trimmed),
        cards: [],
        problems: [],
      },
    ];
  }

  return effectiveBlocks.map((b, idx) => {
    const body = b.bodyLines.join('\n').trim();
    // Extract optional parenthetical focus hint as summary, e.g. `2.1 外圆面加工（重点：xxx）`
    let cleanTitle = b.rawTitle;
    let summary: string | undefined;
    const parenMatch = b.rawTitle.match(/^(.+?)[（(]([^）)]+)[）)]\s*$/);
    if (parenMatch) {
      cleanTitle = parenMatch[1].trim();
      summary = parenMatch[2].replace(/^[☆★\s]+/, '').trim();
    }

    const norm = normalizeTopicTitle(cleanTitle);
    const hintImp =
      (b.sectionCode && weightHints[b.sectionCode]) ||
      weightHints[norm] ||
      inferImportance(`${b.rawTitle}\n${body.slice(0, 180)}`, '中');

    return {
      order: idx + 1,
      moduleName: b.moduleName,
      title: cleanTitle,
      importance: hintImp,
      summary,
      notesMarkdown: body || undefined,
      checklist: extractChecklistItems(body),
      cards: [],
      problems: [],
    };
  });
}

// =====================================================================
// Legacy structured format (`## 专题：...`, `### 原理卡`, `### 重点题型`)
// =====================================================================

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
  const topicHeaderRegex = /^##\s+专题\s*\d*\s*[：:]\s*(.+)$/gm;
  const matches = [...markdown.matchAll(topicHeaderRegex)];

  for (let i = 0; i < matches.length; i++) {
    const startIdx = matches[i].index ?? 0;
    const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? markdown.length) : markdown.length;
    const rawHeader = matches[i][1].trim();
    const body = markdown.slice(startIdx + matches[i][0].length, endIdx).trim();

    const headerParts = rawHeader.split(/[|｜]/);
    let title = headerParts[0].replace(/[`*]/g, '').trim();
    let importance: Importance = '高';
    if (headerParts.length > 1) {
      importance = inferImportance(headerParts.slice(1).join(' '), '高');
    } else {
      const bracketImp = title.match(/\[(高|中|低)\]/);
      if (bracketImp) {
        importance = bracketImp[1] as Importance;
        title = title.replace(/\[(高|中|低)\]/g, '').trim();
      }
    }

    const cards: PrincipleCard[] = [];
    const problems: PracticeProblem[] = [];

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
            hint1: getField(fields, ['Hint 1', 'Hint1', '提示1']) || '先回忆本节的核心机理和涉及的基本规律。',
            hint2: getField(fields, ['Hint 2', 'Hint2', '提示2']) || '列出关键公式或边界条件，检查前提假设。',
            solution: getField(fields, ['完整解析']) || '暂无解析',
            mistakeSummary: getField(fields, ['易错点总结', '易错点']) || undefined,
            status: 'unseen',
          });
        }
      }
    }

    if (title) {
      topics.push({ title, importance, cards, problems });
    }
  }

  return topics;
}

function parseOutlineTopics(markdown: string): ParsedTopicDraft[] {
  const firstDetailIdx = markdown.search(/^##\s+专题/m);
  const outlineZone = firstDetailIdx >= 0 ? markdown.slice(0, firstDetailIdx) : markdown;

  const lines = outlineZone.split(/\r?\n/);
  const topics: ParsedTopicDraft[] = [];
  let currentModule: string | undefined;
  let lastTopic: ParsedTopicDraft | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const modMatch = line.match(/^#{2,4}\s+(.+)$/);
    if (modMatch && !/^专题/.test(modMatch[1].trim())) {
      currentModule = modMatch[1].replace(/[`*]/g, '').trim();
      continue;
    }

    const itemMatch = line.match(/^(?:(\d+)\.\s+|[-*]\s+)(?:\*\*)?专题\s*(\d+)?\s*[：:]\s*(.+)$/);
    if (itemMatch) {
      const orderNum = Number(itemMatch[2] || itemMatch[1] || topics.length + 1);
      const rest = itemMatch[3].trim();
      const importance = inferImportance(rest, '高');
      const cleanTitle = rest
        .replace(/`?\[(高|中|低)\](?:\*\*)?`?/g, '')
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

  // If the text matches the structured `## 专题：` / `专题 X：` template, use structured parser
  if (outlineTopics.length > 0 || detailedTopics.length > 0) {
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

    return {
      topics: merged,
      mode: 'structured',
      outlineCount: outlineTopics.length,
      detailTopicCount: detailedTopics.length,
      cardCount: merged.reduce((sum, t) => sum + t.cards.length, 0),
      problemCount: merged.reduce((sum, t) => sum + t.problems.length, 0),
      checklistCount: merged.reduce((sum, t) => sum + (t.checklist?.length || 0), 0),
    };
  }

  // Otherwise, use the flexible natural chapter/section notes parser!
  const naturalTopics = parseNaturalStudyNotes(markdown);
  return {
    topics: naturalTopics,
    mode: 'natural',
    outlineCount: 0,
    detailTopicCount: naturalTopics.length,
    cardCount: 0,
    problemCount: 0,
    checklistCount: naturalTopics.reduce((sum, t) => sum + (t.checklist?.length || 0), 0),
  };
}

export function mergeParsedIntoCourse(course: Course, parsed: ParsedTopicDraft[]): Course {
  const nextTopics: Topic[] = course.topics.map((t) => ({ ...t }));
  let nextOrder = nextTopics.reduce((max, t) => Math.max(max, t.order), 0) + 1;

  for (const draft of parsed) {
    const normDraft = normalizeTopicTitle(draft.title);
    const codeDraft = extractSectionCode(draft.title);

    const matchIdx = nextTopics.findIndex((t) => {
      const codeExist = extractSectionCode(t.title);
      if (codeDraft && codeExist && codeDraft === codeExist) return true;
      const normExist = normalizeTopicTitle(t.title);
      return normExist === normDraft || normExist.includes(normDraft) || normDraft.includes(normExist);
    });

    if (matchIdx >= 0) {
      const existing = nextTopics[matchIdx];
      const mergedChecklist =
        draft.checklist && draft.checklist.length > 0
          ? draft.checklist.map((item) => {
              const old = existing.checklist?.find((o) => o.text === item.text);
              return old ? { ...item, id: old.id, done: old.done } : item;
            })
          : existing.checklist;

      nextTopics[matchIdx] = {
        ...existing,
        importance: draft.importance || existing.importance,
        moduleName: draft.moduleName || existing.moduleName,
        summary: draft.summary || existing.summary,
        notesMarkdown: draft.notesMarkdown
          ? existing.notesMarkdown && existing.notesMarkdown !== draft.notesMarkdown
            ? `${existing.notesMarkdown}\n\n---\n\n${draft.notesMarkdown}`
            : draft.notesMarkdown
          : existing.notesMarkdown,
        checklist: mergedChecklist,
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
        order: nextOrder++,
        moduleName: draft.moduleName,
        title: draft.title,
        importance: draft.importance,
        summary: draft.summary,
        notesMarkdown: draft.notesMarkdown,
        checklist: draft.checklist,
        cards: draft.cards,
        problems: draft.problems,
        round1Status: 'todo',
        round2Status: 'todo',
      });
    }
  }

  return {
    ...course,
    topics: nextTopics,
  };
}

export function appendNotesToTopic(course: Course, topicId: string, extraMarkdown: string): Course {
  const extraChecklist = extractChecklistItems(extraMarkdown);
  return {
    ...course,
    topics: course.topics.map((t) => {
      if (t.id !== topicId) return t;
      const nextNotes = t.notesMarkdown
        ? `${t.notesMarkdown}\n\n---\n\n${extraMarkdown.trim()}`
        : extraMarkdown.trim();
      const nextChecklist = [...(t.checklist || []), ...extraChecklist];
      return {
        ...t,
        notesMarkdown: nextNotes,
        checklist: nextChecklist,
      };
    }),
  };
}
