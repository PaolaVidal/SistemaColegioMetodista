// Arranque de n8n: instala los flujos de esta carpeta y la credencial SMTP antes de iniciar el servicio.
// Así una instalación nueva (o un volumen de n8n vacío) queda lista sin importar nada a mano.
// Los flujos se vuelven a importar en cada arranque: los cambios se hacen en estos .json, no en el editor.
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SALIDA = '/tmp/flujos-colegio';
const CREDENCIAL = '/tmp/credencial-smtp.json';

const env = (nombre, defecto) => (process.env[nombre] || '').trim() || defecto;
const n8n = (...args) => execFileSync('n8n', args, { stdio: ['ignore', 'ignore', 'inherit'] });

function credencialSmtp() {
  // Sin servidor configurado se usa la bandeja de prueba y se ignora el resto de datos de .env.
  const host = env('SMTP_HOST', '');
  if (!host || host === 'mailpit') {
    return { host: 'mailpit', port: 1025, user: '', password: '', secure: false, disableStartTls: true };
  }
  const puerto = Number(env('SMTP_PUERTO', '465'));
  const usuario = env('SMTP_USUARIO', '');
  let clave = env('SMTP_CLAVE', '');
  // Google muestra la contraseña de aplicación en grupos separados por espacios.
  if (host === 'smtp.gmail.com') clave = clave.replace(/\s+/g, '');
  if (!usuario || !clave) throw new Error('Con SMTP_HOST debe indicar también SMTP_USUARIO y SMTP_CLAVE en .env.');
  return {
    host, port: puerto, user: usuario, password: clave,
    secure: puerto === 465, // 465 = TLS desde el inicio; 587 = STARTTLS
  };
}

function instalar() {
  const smtp = credencialSmtp();
  // Se usa la primera dirección válida: un nombre en CORREO_REMITENTE haría fallar todos los envíos.
  const correo = [env('CORREO_REMITENTE', ''), smtp.user, 'no-reply@colegiometodista.test']
    .find((c) => /^[^\s@<>]+@[^\s@<>]+$/.test(c));
  const remitente = `${env('NOMBRE_REMITENTE', 'Colegio Metodista').replace(/[<>"\r\n]/g, '')} <${correo}>`;

  fs.rmSync(SALIDA, { recursive: true, force: true });
  fs.mkdirSync(SALIDA);
  const ids = fs.readdirSync(__dirname).filter((f) => f.endsWith('.json')).map((archivo) => {
    const flujo = JSON.parse(fs.readFileSync(path.join(__dirname, archivo), 'utf8'));
    flujo.nodes.filter((n) => n.parameters.fromEmail).forEach((n) => { n.parameters.fromEmail = remitente; });
    fs.writeFileSync(path.join(SALIDA, archivo), JSON.stringify(flujo));
    return flujo.id;
  });

  try {
    fs.writeFileSync(CREDENCIAL, JSON.stringify([{
      id: 'colegiometodista-smtp', name: 'Correo del colegio (SMTP)', type: 'smtp', data: smtp,
    }]), { mode: 0o600 });
    n8n('import:credentials', `--input=${CREDENCIAL}`);
  } finally {
    fs.rmSync(CREDENCIAL, { force: true });
  }
  n8n('import:workflow', '--separate', `--input=${SALIDA}`);
  ids.forEach((id) => n8n('publish:workflow', `--id=${id}`));
  console.log(`[colegio] ${ids.length} flujos activos. Correos por ${smtp.host}:${smtp.port}, remitente ${remitente}.`);
}

try {
  instalar();
} catch (e) {
  console.error(`[colegio] ERROR: no se pudieron instalar los flujos de correo. ${e.message}`);
}

const servicio = spawn('/docker-entrypoint.sh', [], { stdio: 'inherit' });
['SIGTERM', 'SIGINT'].forEach((s) => process.on(s, () => servicio.kill(s)));
servicio.on('exit', (codigo) => process.exit(codigo ?? 1));
