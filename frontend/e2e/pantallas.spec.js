import { readFileSync } from 'node:fs';
import {
  abrir, archivoSesion, expect, test,
} from './ayudas';

// Las rutas salen del menú real: una pantalla nueva queda cubierta sin tocar esta prueba.
// Se leen del texto para no depender de los iconos de React que importa ese archivo.
const menu = readFileSync(new URL('../src/config/navegacion.js', import.meta.url), 'utf8');
const rutas = [...new Set([...menu.matchAll(/ruta: '([^']+)'/g)].map((m) => m[1]))];
const deRol = (rol) => rutas.filter((r) => r === `/${rol}` || r.startsWith(`/${rol}/`));
const MENUS = {
  admin: deRol('admin'),
  secretaria: deRol('secretaria'),
  docente: deRol('docente'),
  estudiante: deRol('estudiante'),
  encargado: deRol('estudiante').map((r) => r.replace('/estudiante', '/encargado')),
};

Object.entries(MENUS).forEach(([rol, pantallas]) => {
  test.describe(`pantallas de ${rol}`, () => {
    test.use({ storageState: archivoSesion(rol) });

    [...pantallas, `/${rol}/perfil`].forEach((ruta) => {
      test(`${ruta} abre completa y sin desbordarse`, async ({ page }) => {
        await abrir(page, ruta);
        await expect(page).toHaveURL(new RegExp(`${ruta}$`));
        await expect(page.locator('main')).not.toHaveText(/undefined|NaN|Invalid Date|\[object Object\]/);
        const sobra = await page.evaluate(() => {
          const main = document.querySelector('main');
          return Math.max(document.documentElement.scrollWidth - window.innerWidth, main.scrollWidth - main.clientWidth);
        });
        expect(sobra, 'desplazamiento horizontal de la página').toBeLessThanOrEqual(0);
      });
    });
  });
});

test.describe('límites entre roles', () => {
  test.use({ storageState: archivoSesion('estudiante') });
  ['/admin', '/admin/usuarios', '/secretaria/pagos', '/docente/calificaciones'].forEach((ruta) => {
    test(`un estudiante no entra a ${ruta}`, async ({ page }) => {
      await page.goto(ruta);
      await expect(page).toHaveURL(/\/estudiante$/);
    });
  });
});
