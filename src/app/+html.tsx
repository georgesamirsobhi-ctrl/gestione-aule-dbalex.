import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Pagina HTML del SITO (l'app Android non la usa). Serve all'app per iPhone: nome, icona e schermo intero
// quando il sito viene aggiunto alla schermata Home da Safari. Nessun service worker: ogni versione
// pubblicata arriva da sola alla riapertura.

// Su iPhone Safari ingrandisce la pagina quando si tocca un campo con testo sotto i 16px: qui si evita.
const STILI = `
body { background-color: #151E2E; }
@supports (-webkit-touch-callout: none) {
  input, textarea, select { font-size: 16px !important; }
}`;

// Su Android l'app è l'APK (con le notifiche): il browser non deve proporre da solo di installare il sito.
const NIENTE_INVITO_BROWSER = `window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); });`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="it">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <meta name="theme-color" content="#151E2E" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black" />
        <meta name="apple-mobile-web-app-title" content="DB ALEX" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: STILI }} />
        <script dangerouslySetInnerHTML={{ __html: NIENTE_INVITO_BROWSER }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
