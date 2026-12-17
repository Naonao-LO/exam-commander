import { Course, DayMode, ScheduledTask, Topic } from '../types';
import { addDaysISO, diffDaysISO, getDateRangeISO, getTodayISO } from './date';

export function getTopicRound1Load(topic: Topic): number {
  if (topic.importance === '高') return 2.5;
  if (topic.importance === '低') return 0.6;
  return 1.5;
}

export function getTopicRound2Load(): number {
  return 0.7;
}

export function getDayCapacity(dateISO: string, daySettings: Record<string, DayMode>, defaultHours: number): number {
  const mode = daySettings[dateISO] || 'standard';
  if (mode === 'rest') return 0;
  if (mode === 'light') return Math.max(1.5, Number((defaultHours * 0.5).toFixed(1)));
  return defaultHours;
}

/**
 * Evenly distributes an ordered list of topics across available days weighted by each day's remaining capacity.
 * Respects rest days (0 capacity) and prefers balancing daily load rather than front-loading 100% into early days.
 */
function distributeTopicsBalanced(
  topics: Topic[],
  availableDays: string[],
  dayRemainingCap: Record<string, number>,
  getLoad: (t: Topic) => number,
  maxDailyCapForCourse?: (dateISO: string) => number,
): Record<string, string> {
  const assignments: Record<string, string> = {};
  if (topics.length === 0 || availableDays.length === 0) return assignments;

  const usableDays = availableDays.filter((d) => {
    const cap = maxDailyCapForCourse
      ? Math.min(dayRemainingCap[d] ?? 0, maxDailyCapForCourse(d))
      : (dayRemainingCap[d] ?? 0);
    return cap > 0;
  });

  if (usableDays.length === 0) {
    // Fallback: if user marked every single day as rest before exam, assign to the last day before exam
    const fallbackDay = availableDays[availableDays.length - 1];
    for (const t of topics) assignments[t.id] = fallbackDay;
    return assignments;
  }

  const effectiveCaps = usableDays.map((d) =>
    maxDailyCapForCourse
      ? Math.min(dayRemainingCap[d] ?? 0, maxDailyCapForCourse(d))
      : (dayRemainingCap[d] ?? 0),
  );
  const totalCap = effectiveCaps.reduce((a, b) => a + b, 0);
  const totalLoad = topics.reduce((sum, t) => sum + getLoad(t), 0);

  // Target utilization ratio so days feel evenly paced (capped at 1.0 unless forced by tight deadline)
  const targetRatio = totalCap > 0 ? totalLoad / totalCap : 1;

  let dayIdx = 0;
  const usedInDay = new Array<number>(usableDays.length).fill(0);

  for (let i = 0; i < topics.length; i++) {
    const topic = topics[i];
    const load = getLoad(topic);

    while (dayIdx < usableDays.length - 1) {
      const cap = effectiveCaps[dayIdx];
      const targetForDay = Math.max(load, cap * Math.min(1, Math.max(0.55, targetRatio)));
      const alreadyUsed = usedInDay[dayIdx];

      // Move to next day if adding this topic exceeds the balanced target AND current day already has work
      if (alreadyUsed > 0 && alreadyUsed + load > targetForDay + 0.35) {
        dayIdx++;
      } else {
        break;
      }
    }

    const chosenDay = usableDays[dayIdx];
    assignments[topic.id] = chosenDay;
    usedInDay[dayIdx] += load;
    dayRemainingCap[chosenDay] = Math.max(0, (dayRemainingCap[chosenDay] ?? 0) - load);
  }

  return assignments;
}

/**
 * Re-computes schedules for all active courses from `startDateISO` (default today),
 * respecting rest days, 6h default daily capacity, primary/secondary priority, and 2-round splitting.
 */
export function recalculateSchedule(
  courses: Course[],
  daySettings: Record<string, DayMode>,
  defaultDailyHours: number,
  options?: {
    startDateISO?: string;
    resetPinned?: boolean;
  },
): Course[] {
  const startISO = options?.startDateISO || getTodayISO();
  const resetPinned = options?.resetPinned ?? false;

  // Determine overall horizon up to the latest exam date
  const activeCourses = courses
    .filter((c) => c.priorityMode !== 'paused' && c.topics.length > 0 && diffDaysISO(startISO, c.examDate) >= 1)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));

  if (activeCourses.length === 0) return courses;

  const latestExam = activeCourses[activeCourses.length - 1].examDate;
  const allDays = getDateRangeISO(startISO, addDaysISO(latestExam, -1));

  // Initialize remaining daily capacity map
  const dayRemainingCap: Record<string, number> = {};
  for (const d of allDays) {
    dayRemainingCap[d] = getDayCapacity(d, daySettings, defaultDailyHours);
  }

  // First deduct capacity of already pinned & uncompleted tasks if we are preserving pins
  if (!resetPinned) {
    for (const c of activeCourses) {
      for (const t of c.topics) {
        if (t.round1Status === 'todo' && t.pinnedRound1 && t.round1Date && dayRemainingCap[t.round1Date] !== undefined) {
          dayRemainingCap[t.round1Date] = Math.max(0, dayRemainingCap[t.round1Date] - getTopicRound1Load(t));
        }
        if (t.round2Status === 'todo' && t.pinnedRound2 && t.round2Date && dayRemainingCap[t.round2Date] !== undefined) {
          dayRemainingCap[t.round2Date] = Math.max(0, dayRemainingCap[t.round2Date] - getTopicRound2Load());
        }
      }
    }
  }

  // Find earliest primary exam date (for primary/secondary pacing)
  const earliestPrimaryCourse = activeCourses.find((c) => c.priorityMode === 'primary');

  const updatedCourseMap: Record<string, Course> = {};

  for (const course of activeCourses) {
    const lastStudyDay = addDaysISO(course.examDate, -1);
    const courseDays = getDateRangeISO(startISO, lastStudyDay);
    const activeStudyDays = courseDays.filter((d) => getDayCapacity(d, daySettings, defaultDailyHours) > 0);

    // Split active days into Round 1 and Round 2
    const desiredR2Days = Math.max(1, Math.min(course.round2Days || 2, Math.floor(activeStudyDays.length * 0.4) || 1));
    const round2ActiveDays =
      activeStudyDays.length > 1 ? activeStudyDays.slice(-desiredR2Days) : activeStudyDays.slice();
    const round1ActiveDays =
      activeStudyDays.length > desiredR2Days
        ? activeStudyDays.slice(0, activeStudyDays.length - desiredR2Days)
        : activeStudyDays.slice();

    // Determine daily cap limit for secondary courses while an earlier primary exam is still pending
    const maxCapFn =
      course.priorityMode === 'secondary' &&
      earliestPrimaryCourse &&
      earliestPrimaryCourse.id !== course.id &&
      earliestPrimaryCourse.examDate < course.examDate
        ? (dateISO: string) => {
            // Before the earlier primary exam finishes, secondary course only takes light sprinkling (~2h/day)
            if (dateISO < earliestPrimaryCourse.examDate) {
              return Math.min(2, defaultDailyHours * 0.35);
            }
            return defaultDailyHours;
          }
        : undefined;

    const r1TodoTopics = course.topics
      .filter((t) => t.round1Status === 'todo' && (resetPinned || !t.pinnedRound1))
      .sort((a, b) => a.order - b.order);

    const r2TodoTopics = course.topics
      .filter((t) => t.round2Status === 'todo' && (resetPinned || !t.pinnedRound2))
      .sort((a, b) => a.order - b.order);

    const r1Map = distributeTopicsBalanced(
      r1TodoTopics,
      round1ActiveDays.length > 0 ? round1ActiveDays : courseDays,
      dayRemainingCap,
      getTopicRound1Load,
      maxCapFn,
    );

    const r2Map = distributeTopicsBalanced(
      r2TodoTopics,
      round2ActiveDays.length > 0 ? round2ActiveDays : courseDays,
      dayRemainingCap,
      () => getTopicRound2Load(),
    );

    updatedCourseMap[course.id] = {
      ...course,
      topics: course.topics.map((t) => ({
        ...t,
        round1Date: r1Map[t.id] ?? t.round1Date,
        round2Date: r2Map[t.id] ?? t.round2Date,
        pinnedRound1: resetPinned ? false : t.pinnedRound1,
        pinnedRound2: resetPinned ? false : t.pinnedRound2,
      })),
    };
  }

  return courses.map((c) => updatedCourseMap[c.id] || c);
}

export function getTasksForDate(courses: Course[], dateISO: string): ScheduledTask[] {
  const tasks: ScheduledTask[] = [];
  for (const course of courses) {
    if (course.priorityMode === 'paused') continue;
    for (const topic of course.topics) {
      if (topic.round1Date === dateISO) {
        tasks.push({
          courseId: course.id,
          courseName: course.name,
          courseColor: course.color,
          examDate: course.examDate,
          topicId: topic.id,
          topic,
          phase: 1,
          date: dateISO,
          loadWeight: getTopicRound1Load(topic),
        });
      }
      if (topic.round2Date === dateISO && topic.round1Date !== dateISO) {
        tasks.push({
          courseId: course.id,
          courseName: course.name,
          courseColor: course.color,
          examDate: course.examDate,
          topicId: topic.id,
          topic,
          phase: 2,
          date: dateISO,
          loadWeight: getTopicRound2Load(),
        });
      }
    }
  }
  // Sort: earlier exam first, then Round 1 before Round 2, then topic order
  return tasks.sort((a, b) => {
    if (a.examDate !== b.examDate) return a.examDate.localeCompare(b.examDate);
    if (a.phase !== b.phase) return a.phase - b.phase;
    return a.topic.order - b.topic.order;
  });
}

export function countOverdueTasks(courses: Course[], todayISO: string): number {
  let count = 0;
  for (const c of courses) {
    if (c.priorityMode === 'paused') continue;
    for (const t of c.topics) {
      if (t.round1Status === 'todo' && t.round1Date && t.round1Date < todayISO) count++;
      if (t.round2Status === 'todo' && t.round2Date && t.round2Date < todayISO) count++;
    }
  }
  return count;
}
