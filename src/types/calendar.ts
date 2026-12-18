export interface GoogleCalendarInfo {
  id: string;
  summary: string;
  description?: string;
  backgroundColor: string;
  foregroundColor?: string;
  primary?: boolean;
  accessRole?: string;
  timeZone?: string;
}

export interface CalendarEvent {
  id: string;
  calendarId: string;
  calendarName: string;
  calendarColor: string;
  title: string;
  description?: string;
  location?: string;
  start: Date;
  end: Date;
  allDay: boolean;
  meetingLink?: string;
  htmlLink?: string;
  status?: 'confirmed' | 'tentative' | 'cancelled';
}

export type SyncMode = 'demo' | 'google';

export interface GoogleUserProfile {
  email: string;
  name?: string;
  picture?: string;
}
