# Calendario per Meta Ray-Ban Display

Web app nativa per gli occhiali **Meta Ray-Ban Display (600×600 HUD additivo)** costruita con il design system ufficiale di Meta (`@wearables-ui-toolkit/mrbd` e `@wearables-ui-toolkit/icons`), completa di sincronizzazione **Google Calendar**, selezione multi-calendario e **collegamento rapido da Smartphone**.

## Funzionalità principali

- **Interfaccia ufficiale Meta Ray-Ban Display**: utilizza `App`, `SubNavigationPager`, `VerticalList`, `ListItem` (con `Switch`), `Container` + `MaterialLibrary`, `Button`, `Chip`, `Modal`, `Toast` e `useBackNavigation`.
- **Vista Giornaliera (`Giorno`)**: barra navigazione giorno, card **In corso / Prossimo impegno** in evidenza con conto alla rovescia live e lista cronologica degli appuntamenti con colore del calendario e icona Google Meet.
- **Vista Settimanale (`Settimana`)**: fascia 7 giorni (Lun–Dom) con indicatori colorati per calendario e anteprima immediata degli impegni del giorno focalizzato.
- **Vista Mensile (`Mese`)**: griglia mensile ad alto contrasto studiata per il display additivo 600×600, con indicatori colorati e barra di anteprima del giorno selezionato (premi `Enter` per aprire il giorno).
- **Collegamento rapido con QR Code dallo Smartphone (`/phone`)**:
  - Sul telefono apri `https://tua-app.vercel.app/phone`, fai **Accedi con Google** in 1 tap, scegli comodamente quali calendari del tuo profilo mostrare e premi **Genera QR Code per gli occhiali**.
  - Inquadra il QR Code sul telefono con i **Meta Ray-Ban Display**: gli occhiali aprono l'app già collegata al tuo Google Calendar (il QR contiene solo un codice monouso da 5 minuti, mai il token Google).
  - Supporta anche la modalità inversa (codice di 6 caratteri mostrato sugli occhiali in **Calendari → Da Smartphone**) e il **rinnovo automatico permanente** quando `GOOGLE_CLIENT_SECRET` è impostato su Vercel.

## Deploy su Vercel (con supporto multi-utente)

Le credenziali OAuth su Vercel identificano **l'app** presso Google, non un singolo account: chiunque apra l'app può accedere con il **proprio** account Google e scegliere i propri calendari.

### 1. Configura Google Cloud Console
1. Apri [Google Cloud Console](https://console.cloud.google.com/apis/credentials) e abilita **Google Calendar API**.
2. Configura la **Schermata consenso OAuth**:
   - In stato **Test** possono accedere fino a 100 email aggiunte in *Utenti di test*.
   - Per aprirla pubblicamente a chiunque, pubblica l'app in stato **In produzione**.
3. Crea un **ID client OAuth** di tipo **Applicazione web** e aggiungi:
   - **Origini JavaScript autorizzate**: `https://tua-app.vercel.app` (e `http://localhost:5173` per test locali)
   - **URI di reindirizzamento autorizzati**: `https://tua-app.vercel.app/phone` e `https://tua-app.vercel.app/` (più `http://localhost:5173/phone` per test locali)

### 2. Configura Vercel
1. Importa questo repository su Vercel (framework preset: **Vite**).
2. Nella scheda **Settings → Environment Variables** aggiungi:
   - `VITE_GOOGLE_CLIENT_ID` = il tuo Client ID Google
   - `GOOGLE_CLIENT_SECRET` = il tuo Client Secret Google *(consigliato: mantiene gli occhiali collegati permanentemente tramite Refresh Token)*
3. Nella scheda **Storage** del progetto Vercel collega **Upstash Redis** (piano gratuito): Vercel inserirà in automatico `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` per gestire i codici temporanei da 5 minuti tra smartphone e occhiali.
4. Fai il redeploy e apri l'URL HTTPS sui tuoi **Meta Ray-Ban Display**!

## Avvio in locale

```bash
npm install
npm run dev
```

- Vista occhiali: `http://localhost:5173/` (aggiungi `?device=glasses` per il 600×600 a tutto schermo).
- Companion smartphone: `http://localhost:5173/phone` (gli endpoint `/api/pair` e `/api/google-auth` funzionano anche in locale via Vite dev middleware).
