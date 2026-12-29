import { expect, test as base } from '@playwright/test';

export const CLAVE = 'password123';
export const ROLES = {
  admin: 'admin1', secretaria: 'secretaria1', docente: 'docente1', estudiante: 'estudiante1', encargado: 'encargado1',
};
export const archivoSesion = (rol) => `e2e/.sesiones/${rol}.json`;

export async function ingresar(page, usuario, clave = CLAVE) {
  await page.goto('/login');
  await page.getByLabel('Correo o nombre de usuario').fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

export async function abrir(page, ruta) {
  await page.goto(ruta);
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('main').getByText(/^Cargando/)).toHaveCount(0, { timeout: 15000 });
}

// Los seeders generan nombres al azar: se leen de la API con la sesión abierta en la página.
export async function estudiantesDe(page) {
  const lista = await page.evaluate(async () => {
    const respuesta = await fetch('/api/estudiantes?orden=id', { headers: { Accept: 'application/json' } });
    return (await respuesta.json()).data;
  });
  return lista.map((e) => ({ ...e, nombre: `${e.nombres} ${e.apellidos}`.trim() }));
}

export const dialogo = (page) => page.getByRole('dialog').last();

// Toda prueba falla si la página lanza un error de JavaScript o la API responde 5xx, aunque la pantalla se vea bien.
export const test = base.extend({
  vigilancia: [async ({ context }, use) => {
    const problemas = [];
    context.on('weberror', (e) => problemas.push(`JavaScript: ${e.error().message}`));
    context.on('response', (r) => { if (r.status() >= 500) problemas.push(`${r.status()} ${r.request().method()} ${r.url()}`); });
    await use(problemas);
    expect(problemas, 'errores ocurridos durante la prueba').toEqual([]);
  }, { auto: true }],
});

export { expect };
