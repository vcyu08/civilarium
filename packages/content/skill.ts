/**
 * M14 ramp, in thousandths: where a worker new to a facility starts, or a graduate of its trade, and how it rises
 * every 30 days to full.
 */
export const RAMP = { newcomer: 600, graduate: 800, step: 100, stepDays: 30, full: 1000 } as const;

/**
 * M14 school: two teaching places and four student places. A course takes 180 student-days with a teacher present,
 * and adds 0.3 to its trade's skill, capped at 1.5, and one level of education, up to 3. Phase 2 decision 6: children
 * may study from 10. Each graduation also adds 5 knowledge, and the school 2 knowledge a day (content KNOWLEDGE).
 */
export const SCHOOL = { teachers: 2, students: 4, courseDays: 180, skillGain: 300, maxSkill: 1500, maxEducation: 3, studentAge: 10 } as const;
