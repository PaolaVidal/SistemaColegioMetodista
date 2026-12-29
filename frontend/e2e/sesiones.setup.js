import { test as setup } from '@playwright/test';
import { ROLES, archivoSesion, ingresar } from './ayudas';

// Una sola sesión por rol para todas las pruebas: el inicio de sesión está limitado por minuto.
Object.entries(ROLES).forEach(([rol, usuario]) => {
  setup(`inicia sesión como ${rol}`, async ({ page }) => {
    await ingresar(page, usuario);
    await page.waitForURL(`**/${rol}`);
    await page.context().storageState({ path: archivoSesion(rol) });
  });
});
