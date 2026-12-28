<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $faker = fake('es_ES');

        DB::transaction(function () use ($faker): void {
            $roles = [];
            foreach (['Administrador', 'Docente', 'Secretaría', 'Encargado', 'Estudiante'] as $name) {
                $roles[$name] = DB::table('roles')->where('nombre', $name)->value('id')
                    ?? DB::table('roles')->insertGetId(['nombre' => $name]);
            }

            $adminUsers = [];
            foreach (range(1, 4) as $index) {
                $adminUsers[] = $this->createUser($roles['Administrador'], "admin{$index}", "admin{$index}@colegiometodista.test");
            }
            DB::select("SELECT set_config('app.usuario_id', ?, true), set_config('app.origen', 'seeder', true)", [(string) $adminUsers[0]]);
            foreach (range(1, 2) as $index) {
                $this->createUser($roles['Secretaría'], "secretaria{$index}", "secretaria{$index}@colegiometodista.test");
            }

            $cycles = [];
            foreach ([2025, 2026] as $year) {
                $cycles[$year] = DB::table('ciclos')->insertGetId([
                    'fecha_inicio' => "{$year}-01-15",
                    'fecha_fin' => "{$year}-11-30",
                    'activo' => $year === 2026,
                ]);
            }

            $grades = [];
            foreach (['Parvularia 6', '1ro Básico', '2do Básico', '3ro Básico', '4to Básico', '5to Básico'] as $name) {
                $grades[] = DB::table('grados')->insertGetId(['nombre' => $name]);
            }

            // ---------------------------------------------------------------
            // Períodos de evaluación por grado y ciclo (configurables por el
            // administrador): Parvularia tiene 2 períodos, de 1ro a 4to Básico
            // 3 y 5to Básico 4.
            // ---------------------------------------------------------------
            $periodCount = [];
            foreach ($cycles as $cycleId) {
                foreach ($grades as $gradeIndex => $gradeId) {
                    $periodCount[$cycleId][$gradeId] = match ($gradeIndex) {
                        0 => 2,
                        count($grades) - 1 => 4,
                        default => 3,
                    };
                    DB::table('periodos_grado')->insert([
                        'id_ciclo' => $cycleId,
                        'id_grado' => $gradeId,
                        'cantidad_periodos' => $periodCount[$cycleId][$gradeId],
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }

            $subjects = [];
            foreach ([
                ['Lengua y Literatura', 'LEN'],
                ['Precálculo', 'PRE'],
                ['Ciencias y Tecnología', 'CYT'],
                ['Ciudadanía y valores', 'CIU'],
                ['Idioma extranjero', 'IDI'],
                ['Educación Física', 'EDF'],
                ['Seminario', 'SEM'],
                ['Proyecto de vida y carrera', 'PVC'],
                ['Ciencias de la computación', 'COM'],
                ['Biblia', 'BIB'],
                ['Finanzas y economía', 'FIN'],
                ['Ortografía', 'ORT'],
            ] as [$name, $code]) {
                $subjects[] = DB::table('asignaturas')->insertGetId([
                    'nombre' => $name,
                    'descripcion' => "Asignatura de {$name}.",
                    'codigo' => $code,
                ]);
            }

            $teachers = [];
            foreach (range(1, 12) as $index) {
                $userId = $this->createUser($roles['Docente'], "docente{$index}", "docente{$index}@colegiometodista.test");
                $teachers[] = DB::table('docente')->insertGetId([
                    'id_usuario' => $userId,
                    'dui' => $faker->unique()->numerify('########-#'),
                    'nip' => $faker->unique()->numerify('#########'),
                    'nombres' => $faker->firstName(),
                    'apellidos' => $faker->lastName(),
                    'telefono' => $faker->numerify('####-####'),
                    'numero_isss' => $faker->unique()->numerify('###############'),
                    'afp' => $faker->unique()->numerify('AFP-###########'),
                    'activo' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            // ---------------------------------------------------------------
            // Docentes encargados (guías) de grado, asignados por el
            // administrador: uno por grado en cada ciclo. En 2026 docente1 es
            // encargado de Parvularia 6, docente2 de 1ro Básico, etc.; en 2025
            // lo fueron docente7 a docente12.
            // ---------------------------------------------------------------
            foreach ($cycles as $year => $cycleId) {
                foreach ($grades as $gradeIndex => $gradeId) {
                    DB::table('encargados_grado')->insert([
                        'id_ciclo' => $cycleId,
                        'id_grado' => $gradeId,
                        'id_docente' => $teachers[$gradeIndex + ($year === 2026 ? 0 : count($grades))],
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }

            $students = [];
            $guardians = [];
            foreach (range(1, 60) as $index) {
                $lastName = $faker->lastName();
                $studentUserId = $this->createUser($roles['Estudiante'], "estudiante{$index}", "estudiante{$index}@colegiometodista.test");
                $studentId = DB::table('estudiantes')->insertGetId([
                    'id_usuario' => $studentUserId,
                    'codigo_nie' => $faker->unique()->numerify('##########'),
                    'nombres' => $faker->firstName(),
                    'apellidos' => $lastName,
                    // Mismo correo que su cuenta: ambos campos guardan siempre el mismo valor.
                    'correo' => "estudiante{$index}@colegiometodista.test",
                    'activo' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $students[] = $studentId;

                $guardianUserId = $this->createUser($roles['Encargado'], "encargado{$index}", "encargado{$index}@colegiometodista.test");
                $guardianId = DB::table('responsables')->insertGetId([
                    'id_usuario' => $guardianUserId,
                    'nombres' => $faker->firstName(),
                    'apellidos' => $lastName,
                    'dui' => $faker->unique()->numerify('########-#'),
                    'telefono' => $faker->numerify('####-####'),
                    'correo' => "familia{$index}@colegiometodista.test",
                    'parentesco' => $index % 3 === 0 ? 'Madre' : 'Padre',
                    'activo' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $guardians[] = $guardianId;
                DB::table('estudiante_responsable')->insert([
                    'id_estudiante' => $studentId,
                    'id_responsable' => $guardianId,
                    'es_contacto_principal' => true,
                    'created_at' => now(),
                ]);
            }

            // ---------------------------------------------------------------
            // Hermanos: algunos encargados tienen varios hijos y en su portal
            // pueden cambiar entre ellos. encargado1 tiene a estudiante1, 2 y 3;
            // encargado11, 21, 31 y 41 tienen además al estudiante siguiente.
            // ---------------------------------------------------------------
            foreach ([0 => [1, 2], 10 => [11], 20 => [21], 30 => [31], 40 => [41]] as $guardianIndex => $siblingIndexes) {
                foreach ($siblingIndexes as $siblingIndex) {
                    DB::table('estudiante_responsable')->insert([
                        'id_estudiante' => $students[$siblingIndex],
                        'id_responsable' => $guardians[$guardianIndex],
                        'es_contacto_principal' => false,
                        'created_at' => now(),
                    ]);
                }
            }

            foreach ($students as $index => $studentId) {
                $isFemale = $index % 2 === 1;
                DB::table('ficha_estudiante')->insert([
                    'id_estudiante' => $studentId,
                    'fecha_nacimiento' => now()->subYears(8 + ($index % 10))->subDays($index)->toDateString(),
                    'sexo' => $isFemale ? 'F' : 'M',
                    'nacionalidad' => 'Salvadoreña',
                    'tipo_sangre' => $index % 3 === 0 ? 'O+' : 'A+',
                    'repite_grado' => $index % 10 === 0,
                    'anio_grado_anterior' => 2025,
                    'padece_enfermedad' => false,
                    'toma_medicamento' => false,
                    'posee_discapacidad' => false,
                    'alergico_medicamento' => $index % 12 === 0,
                    'nombre_medicamento_alergico' => $index % 12 === 0 ? 'Penicilina' : null,
                    'vacunado_covid' => true,
                    'residencia_estudiante' => 'Casa familiar',
                    'municipio' => 'San Salvador',
                    'departamento' => 'San Salvador',
                    'zona' => 'Urbana',
                    'sexo_responsable' => $isFemale ? 'M' : 'F',
                    'fecha_nacimiento_responsable' => now()->subYears(35 + ($index % 15))->toDateString(),
                    'vive_con_estudiante' => true,
                    'estado_familiar' => 'Casado',
                    'certificado' => true,
                    'boleta_calificaciones' => true,
                    'fotocopia_dui' => true,
                    'numero_partida_nacimiento' => 'PART-'.str_pad((string) $studentId, 6, '0', STR_PAD_LEFT),
                    'folio_partida_nacimiento' => (string) (100 + $index),
                    'tomo_partida_nacimiento' => 'TOMO-'.(1 + ($index % 5)),
                    'libro_partida_nacimiento' => 'LIBRO-'.(1 + ($index % 3)),
                    'carta_pastoral' => $index % 4 !== 0,
                    'nombre_iglesia_asiste' => $index % 4 !== 0 ? 'Iglesia Metodista Central' : null,
                    'nombre_madre' => $isFemale ? 'María' : 'Ana',
                    'dui_madre' => $faker->unique()->numerify('########-#'),
                    'profesion_madre' => 'Comerciante',
                    'telefono_madre' => $faker->numerify('####-####'),
                    'direccion_madre' => 'San Salvador',
                    'fecha_nacimiento_madre' => now()->subYears(35 + ($index % 15))->toDateString(),
                    'lugar_trabajo_madre' => 'Negocio familiar',
                    'nombre_padre' => $isFemale ? 'Carlos' : 'José',
                    'dui_padre' => $faker->unique()->numerify('########-#'),
                    'profesion_padre' => 'Empleado',
                    'telefono_padre' => $faker->numerify('####-####'),
                    'direccion_padre' => 'San Salvador',
                    'fecha_nacimiento_padre' => now()->subYears(38 + ($index % 15))->toDateString(),
                    'lugar_trabajo_padre' => 'Empresa privada',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $sections = [];
            foreach ($cycles as $cycleId) {
                foreach ($grades as $gradeId) {
                    foreach (['A', 'B'] as $name) {
                        $sections[] = [
                            'id' => DB::table('secciones')->insertGetId([
                                'id_grado' => $gradeId,
                                'id_ciclo' => $cycleId,
                                'nombre' => $name,
                                'capacidad' => 30,
                                'created_at' => now(),
                                'updated_at' => now(),
                            ]),
                            'cycle_id' => $cycleId,
                            'grade_id' => $gradeId,
                        ];
                    }
                }
            }

            // ---------------------------------------------------------------
            // $enrollments indexado por [ciclo][sección], para poder saber
            // exactamente qué estudiantes pertenecen a cada sección concreta.
            // ---------------------------------------------------------------
            $enrollments = [];
            foreach ($cycles as $cycleId) {
                foreach (array_slice($students, 0, 50) as $position => $studentId) {
                    $section = $sections[($position % 12) + ($cycleId === $cycles[2026] ? 12 : 0)];
                    $enrollments[$cycleId][$section['id']][$studentId] = DB::table('matriculas')->insertGetId([
                        'id_estudiante' => $studentId,
                        'id_ciclo' => $cycleId,
                        'id_seccion' => $section['id'],
                        'fecha_matricula' => now()->subMonths(2),
                        'estado' => true,
                        'created_at' => now()->subMonths(2),
                        'updated_at' => now()->subMonths(2),
                    ]);
                }
            }

            // ---------------------------------------------------------------
            // Cada asignación de curso guarda también section_id y teacher_id,
            // para poder filtrar $enrollments por sección y armar el horario
            // sin traslapes por docente más abajo.
            // ---------------------------------------------------------------
            $assignments = [];
            foreach ($sections as $sectionIndex => $section) {
                foreach ($subjects as $subjectIndex => $subjectId) {
                    $teacherId = $teachers[($sectionIndex + $subjectIndex) % count($teachers)];
                    $assignments[] = [
                        'id' => DB::table('asignaciones_cursos')->insertGetId([
                            'id_ciclo' => $section['cycle_id'],
                            'id_seccion' => $section['id'],
                            'id_asignatura' => $subjectId,
                            'id_docente' => $teacherId,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]),
                        'cycle_id' => $section['cycle_id'],
                        'section_id' => $section['id'],
                        'teacher_id' => $teacherId,
                        'subject_index' => $subjectIndex,
                        'grade_id' => $section['grade_id'],
                    ];
                }
            }

            // ---------------------------------------------------------------
            // Franjas horarias disponibles por día. Cada asignatura recibe
            // varias clases por semana, cada una en un día distinto, en una
            // franja libre tanto para el docente como para la sección: así
            // ningún docente se traslapa y ninguna sección tiene dos clases
            // a la vez. Los días y periodos de inicio rotan según la
            // asignatura para repartir las clases por toda la semana. Si no
            // quedara una franja válida, se lanza una excepción clara en vez
            // de insertar un horario inválido en silencio.
            // ---------------------------------------------------------------
            // 12 asignaturas x 2 clases = 24 de las 30 franjas semanales de cada sección.
            $sessionsPerSubject = 2;
            $days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
            $periods = [
                ['07:30', '08:20'],
                ['08:20', '09:10'],
                ['09:10', '10:00'],
                ['10:20', '11:10'],
                ['11:10', '12:00'],
                ['12:00', '12:50'],
            ];
            // Se indexa también por ciclo: el mismo docente puede repetir el
            // mismo horario semanal en ciclos distintos (años lectivos
            // distintos no compiten por la misma franja real), igual que
            // ahora lo permite el trigger fn_check_horario_solapado.
            $teacherScheduleUsed = []; // [id_ciclo][id_docente][dia_semana][period_index] => true
            $sectionScheduleUsed = []; // [id_seccion][dia_semana][period_index] => true

            foreach ($assignments as $assignment) {
                $sectionEnrollments = $enrollments[$assignment['cycle_id']][$assignment['section_id']] ?? [];
                $teacherId = $assignment['teacher_id'];
                $cycleId = $assignment['cycle_id'];
                $sectionId = $assignment['section_id'];
                $subjectIndex = $assignment['subject_index'];
                $usedDays = [];

                foreach (range(0, $sessionsPerSubject - 1) as $session) {
                    $slot = null;
                    foreach (range(0, count($days) - 1) as $dayOffset) {
                        $day = $days[($subjectIndex + $session + $dayOffset) % count($days)];
                        if (isset($usedDays[$day])) {
                            continue;
                        }
                        foreach (range(0, count($periods) - 1) as $periodOffset) {
                            $periodIndex = ($subjectIndex + $periodOffset) % count($periods);
                            if (empty($teacherScheduleUsed[$cycleId][$teacherId][$day][$periodIndex])
                                && empty($sectionScheduleUsed[$sectionId][$day][$periodIndex])) {
                                $slot = ['day' => $day, 'period' => $periods[$periodIndex], 'index' => $periodIndex];
                                break 2;
                            }
                        }
                    }

                    if ($slot === null) {
                        throw new \RuntimeException(
                            "No quedan franjas horarias libres para el docente {$teacherId} y la sección {$sectionId} ".
                            "en el ciclo {$cycleId}. Agrega más periodos por día o reduce las clases por asignatura."
                        );
                    }

                    $teacherScheduleUsed[$cycleId][$teacherId][$slot['day']][$slot['index']] = true;
                    $sectionScheduleUsed[$sectionId][$slot['day']][$slot['index']] = true;
                    $usedDays[$slot['day']] = true;

                    DB::table('horarios')->insert([
                        'id_asignacion_curso' => $assignment['id'],
                        'dia_semana' => $slot['day'],
                        'hora_inicio' => $slot['period'][0],
                        'hora_fin' => $slot['period'][1],
                    ]);
                }

                // Por cada período del grado: una actividad en cada bloque de 35 % y el examen fijo de 30 %.
                foreach (range(1, $periodCount[$assignment['cycle_id']][$assignment['grade_id']]) as $period) {
                    $evaluations = [
                        ['nombre' => 'Actividades en clase', 'ponderacion' => 35, 'bloque' => 1],
                        ['nombre' => 'Laboratorio', 'ponderacion' => 35, 'bloque' => 2],
                        ['nombre' => 'Examen del período', 'ponderacion' => 30, 'bloque' => 3],
                    ];
                    foreach ($evaluations as $evaluation) {
                        $evaluationId = DB::table('evaluaciones')->insertGetId($evaluation + [
                            'id_asignacion_curso' => $assignment['id'],
                            'periodo' => $period,
                        ]);
                        foreach ($sectionEnrollments as $enrollmentId) {
                            DB::table('calificaciones')->insert([
                                'id_evaluacion' => $evaluationId,
                                'id_matricula' => $enrollmentId,
                                'nota' => $faker->randomFloat(2, 5, 10),
                            ]);
                        }
                    }
                }

                foreach ($sectionEnrollments as $enrollmentId) {
                    foreach (range(1, 3) as $day) {
                        DB::table('asistencias')->insert([
                            'id_matricula' => $enrollmentId,
                            'id_asignacion_curso' => $assignment['id'],
                            'fecha' => now()->subDays($day)->toDateString(),
                            'estado' => $faker->randomElement(['Presente', 'Presente', 'Presente', 'Tardanza', 'Ausente']),
                        ]);
                    }
                }

                DB::table('tareas')->insert([
                    'id_asignacion_curso' => $assignment['id'],
                    'titulo' => $faker->sentence(4),
                    'descripcion' => $faker->paragraph(),
                    'fecha_entrega' => now()->addDays(10),
                    'fecha_publicacion' => now()->subDays(3),
                    'estado' => 'publicada',
                ]);
            }

            $fees = [];
            $feeAmounts = [];
            $monthlyFees = [];
            foreach ($cycles as $cycleId) {
                // Aranceles base del sistema (protegidos); los demás los crea el colegio desde Pagos → Aranceles.
                foreach ([['Matrícula', 150], ['Mensualidad', 85]] as [$concept, $amount]) {
                    $fees[] = $feeId = DB::table('aranceles_base')->insertGetId([
                        'id_ciclo' => $cycleId,
                        'nombre_concepto' => $concept,
                        'monto_estandar' => $amount,
                        'dia_vencimiento_mes' => 10,
                        'fecha_vencimiento' => $concept === 'Matrícula'
                            ? substr((string) DB::table('ciclos')->where('id', $cycleId)->value('fecha_inicio'), 0, 8).'10' : null,
                        'recargo_mora' => 10,
                        'tipo_cobro' => $concept === 'Mensualidad' ? 'mensual' : 'unico',
                        'protegido' => true,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                    $feeAmounts[$feeId] = $amount;
                    if ($concept === 'Mensualidad') {
                        $monthlyFees[$cycleId] = $feeId;
                    }
                }
            }
            foreach (array_slice($students, 0, 30) as $studentId) {
                $accountId = DB::table('cuentas_por_cobrar')->insertGetId([
                    'id_estudiante' => $studentId,
                    'id_arancel' => $monthlyFees[$cycles[2026]],
                    'concepto' => 'Mensualidad de septiembre 2026',
                    'monto_original' => 85,
                    'monto_mora' => 0,
                    'saldo_pendiente' => 85,
                    'fecha_emision' => now()->subDays(20)->toDateString(),
                    'fecha_vencimiento' => now()->subDays(5)->toDateString(),
                    'estado' => 'pendiente',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                if ($studentId % 4 === 0) {
                    DB::table('pagos')->insert([
                        'id_cuenta_cobrar' => $accountId,
                        'registrado_por' => $adminUsers[$studentId % count($adminUsers)],
                        'concepto' => 'Abono mensualidad',
                        'monto_pago' => 40,
                        'fecha_pago' => now()->subDays(2)->toDateString(),
                        'numero_comprobante' => 'COMP-'.str_pad((string) $studentId, 6, '0', STR_PAD_LEFT),
                    ]);
                }
            }
            foreach (array_slice($students, 0, 15) as $index => $studentId) {
                DB::table('descuentos_alumnos')->insert([
                    'id_estudiante' => $studentId,
                    'id_arancel' => $fees[$index % count($fees)],
                    'porcentaje_descuento' => 10,
                    'monto_fijo_ajustado' => round($feeAmounts[$fees[$index % count($fees)]] * 0.9, 2),
                    'motivo' => 'Descuento por hermanos matriculados',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            foreach ($students as $index => $studentId) {
                DB::table('demeritos')->insert([
                    'id_estudiante' => $studentId,
                    'registrado_por' => $adminUsers[$index % count($adminUsers)],
                    'motivo' => $faker->randomElement(['Llegada tardía', 'Uniforme incompleto', 'Uso inadecuado del celular']),
                    'estado' => $index % 5 !== 0,
                    'created_at' => now()->subDays($index % 20),
                    'updated_at' => now()->subDays($index % 20),
                ]);
                DB::table('documentos_estudiantes')->insert([
                    'id_estudiante' => $studentId,
                    'subido_por' => $adminUsers[$index % count($adminUsers)],
                    'tipo_documento' => 'Partida de nacimiento',
                    'nombre_archivo' => "partida-{$studentId}.pdf",
                    'ruta_archivo' => "documentos/estudiantes/partida-{$studentId}.pdf",
                ]);
            }

            foreach ($adminUsers as $userId) {
                DB::table('anuncios')->insert([
                    'autor_id' => $userId,
                    'titulo' => $faker->sentence(5),
                    'contenido' => $faker->paragraphs(2, true),
                    'fecha_publicacion' => now()->subDays(2),
                ]);
                DB::table('notificaciones')->insert([
                    'id_usuario_destino' => $userId,
                    'tipo' => 'general',
                    'canal' => 'correo',
                    'asunto' => 'Información del colegio',
                    'contenido' => $faker->sentence(12),
                    'fecha_envio' => now()->toDateString(),
                    'estado_envio' => 'enviado',
                    'created_at' => now(),
                ]);
            }
        });
    }

    private function createUser(int $roleId, string $username, string $email): int
    {
        return DB::table('usuarios')->insertGetId([
            'id_rol' => $roleId,
            'nombre_usuario' => $username,
            'correo' => $email,
            'contrasena' => Hash::make('password123'),
            'activo' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
