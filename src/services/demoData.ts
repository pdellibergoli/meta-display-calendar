import type { CalendarEvent, GoogleCalendarInfo } from '../types/calendar';
import { addDays, startOfDay } from '../utils/dateUtils';

export const DEMO_CALENDARS: GoogleCalendarInfo[] = [
  {
    id: 'demo-personal',
    summary: 'Personale',
    description: 'Calendario principale del profilo Google',
    backgroundColor: '#3B9EFF',
    primary: true,
    accessRole: 'owner',
  },
  {
    id: 'demo-work',
    summary: 'Lavoro & Progetti',
    description: 'Riunioni, sprint e scadenze team',
    backgroundColor: '#A855F7',
    primary: false,
    accessRole: 'owner',
  },
  {
    id: 'demo-family',
    summary: 'Famiglia',
    description: 'Impegni condivisi in famiglia',
    backgroundColor: '#34D399',
    primary: false,
    accessRole: 'writer',
  },
  {
    id: 'demo-fitness',
    summary: 'Sport & Salute',
    description: 'Allenamenti, corsa e visite',
    backgroundColor: '#FB923C',
    primary: false,
    accessRole: 'owner',
  },
];

function makeTimed(
  dayBase: Date,
  offsetDays: number,
  startHour: number,
  startMin: number,
  durationMins: number
): { start: Date; end: Date } {
  const day = addDays(dayBase, offsetDays);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), startHour, startMin, 0);
  const end = new Date(start.getTime() + durationMins * 60000);
  return { start, end };
}

function makeAllDay(dayBase: Date, offsetDays: number, spanDays = 1): { start: Date; end: Date } {
  const start = addDays(dayBase, offsetDays);
  const end = addDays(start, spanDays);
  return { start, end };
}

export function generateDemoEvents(referenceDate: Date = new Date()): CalendarEvent[] {
  const today = startOfDay(referenceDate);
  const nowHour = referenceDate.getHours();
  const upcomingHour = Math.min(20, Math.max(9, nowHour + 1));

  const calMap = new Map(DEMO_CALENDARS.map((c) => [c.id, c]));

  const create = (
    id: string,
    calendarId: string,
    title: string,
    range: { start: Date; end: Date },
    extra: Partial<CalendarEvent> = {}
  ): CalendarEvent => {
    const cal = calMap.get(calendarId)!;
    return {
      id,
      calendarId,
      calendarName: cal.summary,
      calendarColor: cal.backgroundColor,
      title,
      start: range.start,
      end: range.end,
      allDay: Boolean(extra.allDay),
      status: 'confirmed',
      ...extra,
    };
  };

  return [
    // Today
    create('ev-today-0', 'demo-work', 'Sprint Q4 — Rilascio v2.4', makeAllDay(today, 0), {
      allDay: true,
      description: 'Finestra di rilascio e monitoraggio telemetria app.',
    }),
    create('ev-today-1', 'demo-work', 'Daily Standup Team', makeTimed(today, 0, 9, 30, 30), {
      meetingLink: 'https://meet.google.com/abc-defg-hij',
      location: 'Google Meet',
      description: 'Allineamento giornaliero su design HUD e integrazione Google Calendar.',
    }),
    create(
      'ev-today-2',
      'demo-work',
      'Review Design Meta Display',
      makeTimed(today, 0, upcomingHour, 0, 60),
      {
        meetingLink: 'https://meet.google.com/xyz-uvwx-klm',
        location: 'Sala Vetro • Piano 3',
        description: 'Verifica leggibilità su lente additiva 600×600 e navigazione Neural Band.',
      }
    ),
    create('ev-today-3', 'demo-personal', 'Pranzo con Marco', makeTimed(today, 0, 13, 0, 60), {
      location: 'Bistrot Centrale, Via Torino 18',
      description: 'Tavolo prenotato a nome Paolo.',
    }),
    create('ev-today-4', 'demo-fitness', 'Corsa 8 km al Parco', makeTimed(today, 0, 18, 30, 50), {
      location: 'Parco Sempione',
      description: 'Ritmo medio 5:05/km + defaticamento.',
    }),
    create('ev-today-5', 'demo-family', 'Cena in famiglia', makeTimed(today, 0, 20, 30, 90), {
      location: 'Casa',
      description: 'Portare il dolce dalla pasticceria.',
    }),

    // Tomorrow (+1)
    create('ev-p1-1', 'demo-personal', 'Caffè & Pianificazione', makeTimed(today, 1, 9, 0, 45), {
      location: 'Bar Brera',
    }),
    create('ev-p1-2', 'demo-family', 'Mercatino & Regali', makeTimed(today, 1, 11, 30, 120), {
      location: 'Centro Storico',
      description: 'Acquisto regali natalizi e ritiro pacco.',
    }),
    create('ev-p1-3', 'demo-fitness', 'Padel doppio', makeTimed(today, 1, 17, 0, 90), {
      location: 'Club Sportivo Nord • Campo 4',
    }),

    // +2 days
    create('ev-p2-1', 'demo-family', 'Pranzo della Domenica', makeTimed(today, 2, 12, 45, 135), {
      location: 'Casa dei nonni',
    }),
    create('ev-p2-2', 'demo-personal', 'Preparazione settimana', makeTimed(today, 2, 19, 0, 45), {
      description: 'Controllo scadenze e priorità della settimana.',
    }),

    // +3 days
    create('ev-p3-1', 'demo-work', 'All-Hands Aziendale', makeTimed(today, 3, 10, 0, 60), {
      meetingLink: 'https://meet.google.com/all-hand-2026',
      location: 'Google Meet',
      description: 'Aggiornamento obiettivi trimestrali e demo prodotto.',
    }),
    create('ev-p3-2', 'demo-work', '1:1 con Chiara', makeTimed(today, 3, 15, 0, 45), {
      meetingLink: 'https://meet.google.com/one-on-one',
      location: 'Google Meet',
    }),
    create('ev-p3-3', 'demo-fitness', 'Palestra — Forza', makeTimed(today, 3, 18, 45, 60), {
      location: 'Virgin Active',
    }),

    // +4 days
    create('ev-p4-1', 'demo-personal', 'Visita Dentistica', makeTimed(today, 4, 11, 0, 45), {
      location: 'Studio Dr. Bianchi, Corso Magenta 42',
    }),
    create('ev-p4-2', 'demo-work', 'Demo Cliente Milano', makeTimed(today, 4, 15, 30, 90), {
      location: 'Porta Nuova • Torre A',
      description: 'Presentazione prototipo live sugli occhiali Meta Ray-Ban Display.',
    }),

    // +5 days
    create('ev-p5-1', 'demo-work', 'Retrospettiva Sprint', makeTimed(today, 5, 14, 0, 60), {
      meetingLink: 'https://meet.google.com/retro-team',
      location: 'Google Meet',
    }),
    create('ev-p5-2', 'demo-family', 'Cinema serale', makeTimed(today, 5, 21, 0, 120), {
      location: 'Anteo Palazzo del Cinema',
    }),

    // -1 day (Yesterday)
    create('ev-m1-1', 'demo-work', 'Architettura API OAuth', makeTimed(today, -1, 10, 30, 60), {
      meetingLink: 'https://meet.google.com/oauth-sync',
      location: 'Google Meet',
    }),
    create('ev-m1-2', 'demo-fitness', 'Nuoto libero', makeTimed(today, -1, 19, 0, 45), {
      location: 'Piscina Cozzi',
    }),

    // -2 days
    create('ev-m2-1', 'demo-personal', 'Rinnovo documenti', makeTimed(today, -2, 9, 15, 45), {
      location: 'Comune • Sportello 4',
    }),
    create('ev-m2-2', 'demo-family', 'Recita scolastica', makeTimed(today, -2, 16, 30, 90), {
      location: 'Auditorium',
    }),

    // -4 days
    create('ev-m4-1', 'demo-work', 'Kickoff Calendario HUD', makeTimed(today, -4, 11, 0, 60), {
      meetingLink: 'https://meet.google.com/kickoff-hud',
      location: 'Google Meet',
    }),

    // +7 days
    create('ev-p7-1', 'demo-family', 'Festività in Famiglia', makeAllDay(today, 7), {
      allDay: true,
      location: 'Casa',
    }),
    create('ev-p7-2', 'demo-personal', 'Aperitivo con amici', makeTimed(today, 8, 18, 30, 90), {
      location: 'Navigli',
    }),

    // +10 days
    create('ev-p10-1', 'demo-work', 'Chiusura bilanci anno', makeTimed(today, 10, 10, 0, 90), {
      location: 'Ufficio',
    }),
    create('ev-p10-2', 'demo-fitness', 'Camminata in montagna', makeTimed(today, 11, 8, 30, 240), {
      location: 'Valtellina',
    }),
  ];
}
