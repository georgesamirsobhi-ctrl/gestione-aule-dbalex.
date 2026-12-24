// Copia per il server delle regole e dei testi dell'app. Uso: npm run server:regole
const { buildSync } = require('esbuild');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const radice = join(__dirname, '..');
const DESTINAZIONE = join(radice, 'api', '_condiviso', 'regole.js');

function generaRegoleServer() {
  return buildSync({
    absWorkingDir: radice, entryPoints: ['src/utils/condiviso-server.ts'], bundle: true, write: false,
    platform: 'node', format: 'cjs', target: 'node20', charset: 'utf8',
    banner: { js: '// FILE GENERATO da src/utils/condiviso-server.ts con `npm run server:regole`: non modificarlo a mano.' },
  }).outputFiles[0].text;
}
module.exports = { generaRegoleServer, DESTINAZIONE };
if (require.main === module) writeFileSync(DESTINAZIONE, generaRegoleServer());
