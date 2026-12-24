// Le funzioni di api/ in locale, collegate SOLO agli emulatori (progetto finto) e senza inviare notifiche vere.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

process.env.FIREBASE_PROJECT_ID = 'demo-gestione-aule';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.EXPO_PUSH_URL = 'http://127.0.0.1:8086/push-finto';
const carica = createRequire(__filename);
export const pushRicevuti: any[] = [];

export const avvia = (porta = 8086) => new Promise<() => void>((pronto) => {
  const funzioni: Record<string, any> = { '/api/notifica': carica('../../api/notifica.js'), '/api/delete-user': carica('../../api/delete-user.js') };
  const server = createServer((req, res: any) => {
    let testo = '';
    req.on('data', (d) => (testo += d)).on('end', () => {
      res.status = (n: number) => { res.statusCode = n; return res; };
      res.json = (x: any) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(x)); };
      if (req.url === '/push-finto') { pushRicevuti.push(...JSON.parse(testo)); res.json({}); return; }
      (req as any).body = testo;
      const f = funzioni[req.url || ''];
      if (f) f(req, res); else res.status(404).json({});
    });
  }).listen(porta, '127.0.0.1', () => pronto(() => { server.closeAllConnections(); server.close(); }));
});
if (require.main === module) avvia().then(() => console.log('Server di prova pronto su 8086.'));
