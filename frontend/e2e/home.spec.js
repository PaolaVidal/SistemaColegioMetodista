import { expect, test } from './ayudas';

test('la bienvenida lleva al inicio de sesión', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Sistema Colegio Metodista');
  await expect(page.getByRole('heading', { name: /Colegio Metodista/ })).toBeVisible();

  await page.getByRole('link', { name: 'Ingresar al sistema' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await expect(page.getByLabel('Correo o nombre de usuario')).toBeVisible();
});

test('sin sesión no se abre ningún portal', async ({ page }) => {
  await page.goto('/admin/pagos');
  await expect(page).toHaveURL(/\/login$/);
});
