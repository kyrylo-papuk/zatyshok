/**
 * School diaries used in Ukraine. None of them lets another app read marks or the timetable (no public API,
 * no calendar export was found, checked in December 2026), so the app only opens the student's diary; the
 * timetable comes in through a calendar file or Google Calendar (SchedulePanel).
 */
export interface Diary {
  id: string;
  name: string;
  /** Where a student signs in. */
  url: string;
}

export const DIARIES: Diary[] = [
  { id: 'nz', name: 'Нові знання (nz.ua)', url: 'https://nz.ua/' },
  { id: 'eschool', name: 'Єдина школа', url: 'https://eschool-ua.com/login' },
  { id: 'human', name: 'HUMAN Школа', url: 'https://lms.human.ua/' },
  { id: 'miyklas', name: 'МійКлас', url: 'https://miyklas.com.ua/Account/Login' },
  { id: 'eschools', name: 'E-Schools.info', url: 'https://e-schools.info/login_' },
  { id: 'mriia', name: 'Мрія', url: 'https://mriia.gov.ua/' },
  { id: 'classroom', name: 'Google Classroom', url: 'https://classroom.google.com/' },
];
export const DIARY: Record<string, Diary> = Object.fromEntries(DIARIES.map((d) => [d.id, d]));
