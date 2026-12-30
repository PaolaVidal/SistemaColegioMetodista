import {
  abrir, archivoSesion, dialogo, estudiantesDe, expect, ingresar, test,
} from './ayudas';

// Recorridos completos entre roles: lo que uno registra, el otro lo ve. Modifican datos: use siempre una base de pruebas.
const marca = Date.now().toString(36);

async function como(browser, rol) {
  const contexto = await browser.newContext({ storageState: archivoSesion(rol) });
  return contexto.newPage();
}

async function elegir(page, control, opcion) {
  await control.click();
  await page.getByRole('option', { name: opcion }).first().click();
}

test.describe('administración', () => {
  test.use({ storageState: archivoSesion('admin') });

  test('crea un usuario que puede entrar y cambiar su contraseña', async ({ page, browser }) => {
    const usuario = `sec-${marca}`;
    await abrir(page, '/admin/usuarios');
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const d = dialogo(page);
    await d.locator('#nombre_usuario').fill(usuario);
    await d.locator('#id_rol').selectOption({ label: 'Secretaría' });
    await d.locator('#correo-usuario').fill(`${usuario}@colegiometodista.test`);
    await d.locator('#contrasena-usuario').fill('corta');
    await d.locator('#confirmacion-usuario').fill('corta');
    await d.getByRole('button', { name: 'Registrar usuario' }).click();
    await expect(d.getByText('al menos 8 caracteres')).toBeVisible();
    await d.locator('#contrasena-usuario').fill('Clave-inicial-1');
    await d.locator('#confirmacion-usuario').fill('Clave-inicial-1');
    await d.getByRole('button', { name: 'Registrar usuario' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Sin esto, el contexto nuevo hereda la sesión del administrador y cerrarla la cerraría en todas las pruebas.
    const contexto = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const nueva = await contexto.newPage();
    await ingresar(nueva, usuario, 'Clave-inicial-1');
    await nueva.waitForURL('**/secretaria');
    await abrir(nueva, '/secretaria/perfil');
    await nueva.locator('#contrasena-actual').fill('Clave-inicial-1');
    await nueva.locator('#contrasena-nueva').fill('Clave-nueva-22');
    await nueva.locator('#contrasena-confirmacion').fill('Clave-nueva-22');
    await nueva.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(nueva.getByText('Contraseña actualizada')).toBeVisible();
    await nueva.getByRole('button', { name: /Cerrar sesión/ }).click();
    await nueva.waitForURL(/\/(login)?$/);
    await ingresar(nueva, usuario, 'Clave-inicial-1');
    await expect(nueva.getByText('Correo o contraseña incorrectos.')).toBeVisible();
    await ingresar(nueva, usuario, 'Clave-nueva-22');
    await nueva.waitForURL('**/secretaria');
  });

  test('registra un estudiante y lo matricula', async ({ page }) => {
    const apellido = `Prueba${marca}`;
    await abrir(page, '/admin/estudiantes');
    await page.getByRole('button', { name: 'Registrar estudiante' }).click();
    let d = dialogo(page);
    await d.locator('#nombres').fill('Lucía');
    await d.locator('#apellidos').fill(apellido);
    await d.locator('#codigo_nie').fill(String(Date.now()).slice(-9));
    await d.locator('#fecha_nacimiento').fill('2018-04-10');
    await d.getByText('Femenino').click();
    await d.getByRole('button', { name: /^(Registrar|Guardar|Crear)/ }).last().click();
    await expect(page.getByText(apellido).first()).toBeVisible();

    await abrir(page, '/admin/matriculas');
    await page.getByRole('button', { name: 'Registrar matrícula' }).click();
    d = dialogo(page);
    await d.locator('#wizard-buscar').fill(apellido);
    await d.getByRole('button', { name: new RegExp(apellido) }).click();
    const siguiente = d.getByRole('button', { name: 'Siguiente' });
    await siguiente.click();
    await d.getByRole('button', { name: /Activo/ }).click();
    await siguiente.click();
    await d.getByRole('button', { name: /cupos disponibles/ }).first().click();
    await siguiente.click();
    await d.getByRole('button', { name: /Sección/ }).first().click();
    await siguiente.click();
    await siguiente.click();
    await d.getByRole('button', { name: /^Confirmar/ }).click();
    await expect(page.getByText(new RegExp(`${apellido} registrada correctamente`))).toBeVisible();
  });

  test('un anuncio programado no se ve hasta su fecha y uno publicado sí', async ({ page, browser }) => {
    await abrir(page, '/admin/comunicados');
    const crear = async (titulo, fecha) => {
      await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
      await page.locator('#anuncio-titulo').fill(titulo);
      await page.locator('#anuncio-contenido').fill('Contenido de prueba');
      if (fecha) await page.locator('#anuncio-fecha').fill(fecha);
      await page.getByRole('button', { name: /^(Publicar|Guardar|Crear|Programar)/ }).last().click();
      await expect(page.getByText('Comunicado creado.')).toBeVisible();
    };
    await crear(`Programado ${marca}`, '2035-01-10T08:00');
    await crear(`Publicado ${marca}`);
    const alumno = await como(browser, 'estudiante');
    const respuesta = alumno.waitForResponse((r) => r.url().includes('/api/anuncios?'));
    await abrir(alumno, '/estudiante/comunicados');
    expect(await (await respuesta).text(), 'la API no debe entregar anuncios programados').not.toContain(`Programado ${marca}`);
    await expect(alumno.getByText(`Publicado ${marca}`)).toBeVisible();
    await expect(alumno.getByText(`Programado ${marca}`)).toHaveCount(0);
  });
});

test.describe('secretaría', () => {
  test.use({ storageState: archivoSesion('secretaria') });

  test('registra un pago, rechaza un exceso y la familia ve el abono', async ({ page, browser }) => {
    const familia = await como(browser, 'encargado');
    await abrir(familia, '/encargado/estado-cuenta');
    const elegido = await familia.locator('#selector-hijo').innerText();
    const hijo = (await estudiantesDe(familia)).find((e) => elegido.includes(e.nombre));

    await abrir(page, '/secretaria/pagos');
    await page.locator('main input').first().fill(hijo.codigo_nie);
    await page.getByRole('button', { name: 'Registrar pago' }).first().click();
    const d = dialogo(page);
    await d.locator('#pago-monto').fill('9999');
    await d.getByRole('button', { name: 'Registrar pago' }).click();
    await expect(d.getByText(/saldo/i).last()).toBeVisible();
    await d.locator('#pago-monto').fill('12.50');
    await d.getByRole('button', { name: 'Registrar pago' }).click();
    await expect(page.getByText(/REC-\d{8}-\d{4}/).first()).toBeVisible();

    await abrir(familia, '/encargado/estado-cuenta');
    await expect(familia.locator('main').getByText('$12.50').first()).toBeVisible();
  });
});

test.describe('docente', () => {
  test.use({ storageState: archivoSesion('docente') });

  test('toma asistencia y queda guardada', async ({ page }) => {
    await abrir(page, '/docente/asistencias');
    await page.getByRole('button', { name: 'Todos presentes' }).click();
    await page.getByRole('radio', { name: 'Tardanza' }).first().click();
    await page.getByRole('button', { name: 'Guardar asistencia' }).click();
    await expect(page.getByText(/guardada \(\d+ estudiante/)).toBeVisible();
    await abrir(page, '/docente/asistencias');
    await expect(page.getByRole('radio', { name: 'Tardanza' }).first()).toBeChecked();
  });

  test('busca y filtra en Mi grado', async ({ page }) => {
    await abrir(page, '/docente/mi-grado');
    const estudiantes = page.getByRole('table').first().locator('tbody tr');
    const total = await estudiantes.count();
    expect(total).toBeGreaterThan(1);
    const nombre = await estudiantes.first().locator('p').first().innerText();

    // Sin tildes, en mayúsculas y con las palabras en otro orden también debe encontrarlo.
    const palabras = nombre.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().split(' ');
    const alReves = palabras.reverse().join(' ');
    await page.getByPlaceholder('Buscar estudiante o NIE...').fill(alReves);
    await expect(estudiantes).toHaveCount(1);
    await expect(estudiantes.first()).toContainText(nombre);
    await expect(estudiantes.first()).toBeInViewport();
    await expect(page.getByText('Rendimiento por asignatura · 1 estudiante(s) según los filtros')).toBeVisible();
    await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
    await expect(estudiantes).toHaveCount(total);

    await page.locator('#seccion-grado-a-cargo').click();
    await page.getByRole('option', { name: 'Sección A' }).click();
    await expect.poll(() => estudiantes.count()).toBeLessThan(total);
  });

  test('califica y el estudiante ve su nota', async ({ page, browser }) => {
    const alumno = await como(browser, 'estudiante');
    await abrir(alumno, '/estudiante');
    const [{ nombre }] = await estudiantesDe(alumno);

    await abrir(page, '/docente/calificaciones');
    await page.getByRole('button', { name: 'Calificar' }).first().click();
    const notas = page.getByLabel(`Nota de ${nombre}`);
    await notas.fill('11');
    await page.getByRole('button', { name: 'Guardar notas' }).click();
    await expect(page.getByText('Las notas deben estar entre 0 y 10.')).toBeVisible();
    await notas.fill('9.3');
    await page.getByRole('button', { name: 'Guardar notas' }).click();
    await expect(page.getByText(/Se guardaron \d+ nota/)).toBeVisible();

    await abrir(alumno, '/estudiante/evaluaciones');
    await alumno.getByRole('tab', { name: 'Período I', exact: true }).click();
    await expect(alumno.getByText('9.3', { exact: true }).first()).toBeVisible();
  });

  test('publica una tarea y ambos ven el mismo plazo', async ({ page, browser }) => {
    const titulo = `Tarea ${marca}`;
    const entrega = new Date(Date.now() + 5 * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/El_Salvador' });
    await abrir(page, '/docente/tareas');
    await page.getByRole('button', { name: 'Nueva tarea' }).click();
    const d = dialogo(page);
    await d.locator('#tarea-clase').selectOption({ index: 1 });
    await d.locator('#tarea-titulo').fill(titulo);
    await d.locator('#tarea-entrega').fill(entrega);
    await d.getByRole('button', { name: 'Crear tarea' }).click();
    await expect(page.getByText(titulo)).toBeVisible();
    await page.locator('main input').first().fill(titulo);
    await expect(page.getByText('Faltan 5 días')).toBeVisible();

    const alumno = await como(browser, 'estudiante');
    await abrir(alumno, '/estudiante/tareas');
    await expect(alumno.getByRole('button', { name: new RegExp(titulo) })).toContainText('Faltan 5 días');
  });

  test('confirma un anuncio y se muestra la hora correcta', async ({ page }) => {
    await abrir(page, '/docente/anuncios');
    await page.getByRole('button', { name: 'Estoy enterado' }).first().click();
    const ahora = new Date();
    const dia = ahora.toLocaleDateString('es-SV', { day: 'numeric', month: 'short', timeZone: 'America/El_Salvador' });
    const hora = ahora.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' }).slice(0, 2);
    await expect(page.getByText(new RegExp(`^Enterado el ${dia}.*${hora}:`)).first()).toBeVisible();
  });

  test('sube una planificación y el administrador la recibe', async ({ page, browser }) => {
    const titulo = `Plan ${marca}`;
    await abrir(page, '/docente/planificaciones');
    await page.getByRole('button', { name: 'Nueva planificación' }).click();
    const d = dialogo(page);
    await d.locator('#plan-materia').click();
    await page.getByRole('option').nth(1).click();
    await d.locator('label:has(input[type=checkbox])').first().check();
    await d.locator('#plan-titulo').fill(titulo);
    await d.locator('#plan-archivo').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%prueba\n%%EOF') });
    await d.getByRole('button', { name: 'Subir planificación' }).click();
    await expect(page.locator('main').getByText(titulo)).toBeVisible();

    const admin = await como(browser, 'admin');
    await abrir(admin, '/admin/planificaciones');
    await expect(admin.getByText(titulo)).toBeVisible();
    const descarga = admin.waitForEvent('download');
    await admin.getByRole('button', { name: 'Descargar' }).first().click();
    expect((await descarga).suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('registra un demérito y la familia lo ve', async ({ page, browser }) => {
    const motivo = `Falta ${marca}`;
    const familia = await como(browser, 'encargado');
    await abrir(familia, '/encargado');
    const elegido = await familia.locator('#selector-hijo').innerText();
    const hijo = (await estudiantesDe(familia)).find((e) => elegido.includes(e.nombre));

    await abrir(page, '/docente/demeritos');
    await page.getByRole('button', { name: 'Nuevo demérito' }).click();
    const d = dialogo(page);
    await d.locator('#demerito-estudiante').click();
    await page.getByPlaceholder('Buscar...').last().fill(hijo.codigo_nie);
    await page.getByRole('option', { name: new RegExp(hijo.codigo_nie) }).click();
    await d.locator('#demerito-motivo').fill(motivo);
    await d.getByRole('button', { name: 'Registrar demérito' }).click();
    await expect(page.locator('main').getByText(motivo)).toBeVisible();

    await abrir(familia, '/encargado/demeritos');
    await expect(familia.getByText(motivo)).toBeVisible();
  });
});

test.describe('encargado', () => {
  test.use({ storageState: archivoSesion('encargado') });

  test('cambia de hijo y los datos cambian con él', async ({ page }) => {
    await abrir(page, '/encargado');
    const elegido = await page.locator('#selector-hijo').innerText();
    const hijos = await estudiantesDe(page);
    const actual = hijos.find((e) => elegido.includes(e.nombre));
    const otro = hijos.find((e) => e.id !== actual.id);
    await expect(page.getByRole('heading', { name: `Resumen de ${actual.nombre}` })).toBeVisible();
    await elegir(page, page.locator('#selector-hijo'), new RegExp(otro.nombre));
    await expect(page.getByRole('heading', { name: `Resumen de ${otro.nombre}` })).toBeVisible();
    await abrir(page, '/encargado/calificaciones');
    await expect(page.locator('#selector-hijo')).toContainText(otro.nombre);
  });
});

test('cerrar sesión impide volver con el botón Atrás', async ({ page }) => {
  await ingresar(page, 'admin2');
  await page.waitForURL('**/admin');
  await page.getByRole('button', { name: /Cerrar sesión/ }).click();
  await page.waitForURL(/\/(login)?$/);
  await page.goBack();
  await expect(page).not.toHaveURL(/\/admin/);
});
