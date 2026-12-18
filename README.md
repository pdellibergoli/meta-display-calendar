# Calendario per Meta Ray-Ban Display

Web app nativa per gli occhiali **Meta Ray-Ban Display (600×600 HUD additivo)** costruita con il design system ufficiale di Meta (`@wearables-ui-toolkit/mrbd` e `@wearables-ui-toolkit/icons`), completa di sincronizzazione **Google Calendar** con selezione multi-calendario.

## Funzionalità principali

- **Interfaccia ufficiale Meta Ray-Ban Display**: utilizza `App`, `SubNavigationPager`, `ListItem`, `Button`, `Modal`, `Toast`, `Chip`, `VerticalList`, materiali squircle e navigazione direzionale (Neural Band / touchpad / frecce tastiera).
- **Vista Giornaliera (`Giorno`)**: barra navigazione giorno, card **In corso / Prossimo impegno** in evidenza con conto alla rovescia live e lista cronologica degli appuntamenti con colore del calendario e icona Google Meet.
- **Vista Settimanale (`Settimana`)**: fascia 7 giorni (Lun–Dom) con indicatori colorati per calendario e anteprima immediata degli impegni del giorno focalizzato.
- **Vista Mensile (`Mese`)**: griglia mensile ad alto contrasto studiata per il display additivo 600×600, con indicatori colorati e barra di anteprima del giorno selezionato (premi `Enter` per aprire il giorno).
- **Sincronizzazione Google Calendar + Selezione Calendari (`Calendari`)**:
  - Legge tutti i calendari presenti nel tuo profilo Google (`calendarList.list`).
  - Permette di attivare/disattivare singolarmente ogni calendario (Personale, Lavoro, Famiglia, condivisi, ecc.) tramite gli switch nativi, oppure scegliere **Tutti** o **Solo principale**.
  - Include una **Modalità Demo** attiva subito all'avvio per testare tutte le viste prima ancora di configurare Google OAuth.

## Avvio in locale

```bash
npm install
npm run dev
```

Apri `http://localhost:5173`. Su desktop l'app viene mostrata in una cornice simulatore **600×600** (con toggle *Sfondo Nero Additivo* / *Simulazione Lente AR*); sugli occhiali (o aggiungendo `?device=glasses`) si apre a tutto schermo senza cornice.

## Configurazione Google Calendar (OAuth 2.0)

1. Apri [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
2. Crea o seleziona un progetto e abilita **Google Calendar API**.
3. Configura la **Schermata consenso OAuth** (aggiungi il tuo indirizzo Gmail tra gli *Utenti di test* se l'app è in modalità Test).
4. Crea un **ID client OAuth** di tipo **Applicazione web** e aggiungi:
   - **Origini JavaScript autorizzate**: `http://localhost:5173` (e il tuo URL HTTPS di deploy, es. Vercel/Cloudflare)
   - **URI di reindirizzamento autorizzati**: `http://localhost:5173/` (e il tuo URL HTTPS di deploy)
5. Copia il file `.env.example` in `.env` e inserisci il tuo Client ID:
   ```env
   VITE_GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
   ```
   *(In alternativa puoi incollarlo direttamente dalla scheda **Calendari → Client ID** dentro l'app.)*

## Deploy sugli occhiali Meta Ray-Ban Display

1. Pubblica la build (`npm run build`, cartella `dist/`) su un URL pubblico **HTTPS** (es. Vercel, Netlify o Cloudflare Pages).
2. Aggiungi l'URL HTTPS alle origini autorizzate nel tuo Google OAuth Client ID.
3. Apri l'URL sugli occhiali tramite **Developer Mode** / QR code dal Meta Wearables Developer workflow.
