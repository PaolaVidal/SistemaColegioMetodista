<?php

namespace App\Services\Asistente;

/**
 * Guía de uso del sistema para el asistente: qué apartado sirve para cada tarea y con qué pasos.
 *
 * Los pasos y nombres de botones están escritos según las pantallas (no los redacta el modelo, que podría
 * inventar opciones). Si cambia una pantalla o una ruta de frontend/src/config/navegacion.js, se actualiza aquí.
 */
class GuiaSistema
{
    private const NOMBRES_ROL = ['administrador' => 'la administración', 'docente' => 'los docentes', 'secretaria' => 'secretaría'];

    private const BASES = ['administrador' => '/admin', 'docente' => '/docente', 'secretaria' => '/secretaria'];

    // Nombre en el menú de los apartados cuya ruta no lleva tilde o espacio.
    private const ETIQUETAS = ['matriculas' => 'Matrículas', 'academico' => 'Académico', 'demeritos' => 'Deméritos', 'auditoria' => 'Auditoría', 'mi-grado' => 'Mi grado'];

    // Formas de preguntar cómo o dónde se hace algo. "¿cómo va Ana?" o "¿cómo están?" no lo son.
    private const PREGUNTA_USO = '/\bcomo\b(?!\s+(?:(?:le|les|me|te|se)\s+)?(?:va|van|esta|estan|estas|fue|sigue|siguen|anda|andan|llama|llaman|salio|salieron)\b)'
        .'|\b(?:a?donde|en (?:que|cual) (?:parte|apartado|opcion|menu|pantalla|modulo|lugar))\b'
        .'|\b(?:pasos para|no (?:encuentro|se como|se donde|puedo|me deja|logro|entiendo)|ayuda(?:me)? (?:a|con|para)|para que sirve|que opcion|necesito ayuda|que hago|me equivoque)\b/';

    // Acciones que se piden como si el asistente pudiera hacerlas ("cambia la nota de...", "quiero registrar...").
    private const PEDIDO = '/^(?:(?:por favor|hola|disculpe)\s+)*(?:(?:puedes|podrias|quiero|quisiera|necesito|deseo|me gustaria|tengo que|debo)\s+)?'
        .'(?:borra|elimina|crea|agrega|anade|registra|modifica|cambia|actualiza|edita|asigna|inscribe|sube|publica|envia|marca|quita|cancela|anula|descarga|imprime|configura'
        .'|(?:borr|elimin|cre|agreg|anad|registr|modific|cambi|actualiz|edit|asign|matricul|public|envi|marc|quit|cancel|anul|tom|pas|descarg|export|imprim|configur|calific|cobr|abr|cerr|inscrib|sub|pon|restablec)(?:ar|er|ir)(?:l[eao]s?)?'
        .'|matricula a|pon)\b/';

    private const VER = 'ver|veo|mir[ao]r?|consult\w*|revis\w*';

    private const CREAR = 'registr\w*|cre\w*|agreg\w*|nuev\w*|anad\w*|ingres\w*|edit\w*|cambi\w*|modific\w*|elimin\w*';

    // Cada tema: [título, apartado, palabras del asunto, palabras de la acción, pasos].
    private const PAGOS = [
        'registrar_pago' => ['Registrar un pago', 'pagos', 'pagos?|cobros?|cobrar|abonos?|cuotas?|mensualidad(?:es)?|colegiaturas?', 'registr\w*|cobr\w*|ingres\w*|anot\w*|abon\w*|recib\w*',
            'En la pestaña «Cuentas por cobrar» busque al estudiante y use el botón «Registrar pago» de la cuota. Indique el monto, la fecha y el concepto, y confirme.'],
        'estado_cuenta' => ['Ver estados de cuenta', 'pagos', 'estados? de cuenta|saldos?|deudas?|mora|morosos?|deben?|vencid[oa]s?|cuentas?', self::VER,
            'La pestaña «Estados de cuenta» muestra el saldo de cada estudiante y «Pagos pendientes», lo que falta por cobrar. El detalle se abre con «Ver estado de cuenta».'],
        'reagendar_mora' => ['Reagendar un cobro vencido', 'pagos', 'mora|vencimientos?|plazos?|recargos?|cobros?|cuotas?|fechas? de pago', 'reagend\w*|reprogram\w*|aplaz\w*|posterg\w*|prorrog\w*|extend\w*|exten\w*',
            'En la fila del cobro pulse «Reagendar», indique los días de plazo (15 por defecto) y confirme. Se quita el recargo por mora, que se suma otra vez si tampoco se paga en la nueva fecha.'],
        'asignar_arancel' => ['Asignar un arancel a estudiantes ya matriculados', 'pagos', 'aranceles|arancel|cobros?', 'asign\w*|aplic\w*|cobrar(le|les)?|agreg\w* .*(estudiantes?|alumn\w*|grados?|secci\w*)',
            'En la pestaña «Aranceles» pulse «Asignar» en la fila del arancel, elija todos, grados, secciones o estudiantes, revise el resumen y confirme. A quien ya lo tiene no se le cobra dos veces.'],
        'quitar_cobro' => ['Quitar un cobro asignado por error', 'pagos', 'aranceles|arancel|cobros?|cuotas?', 'quit\w*|desasign\w*',
            'En «Cuentas por cobrar» pulse «Quitar» en la fila del estudiante y confirme. Si el cobro ya tiene pagos, elimínelos antes en «Pagos recibidos».'],
        'aranceles' => ['Crear un arancel', 'pagos', 'aranceles|arancel|recargos?|conceptos? de cobro|precios?', self::CREAR.'|configur\w*|pon\w*',
            'En la pestaña «Aranceles» pulse «Nuevo arancel» e indique nombre, ciclo, tipo de cobro, monto, recargo por mora y cuándo vence: una fecha límite si es de pago único o el día de cada mes si es mensual. Si ya no se cobrará, use «Desactivar»: sus cobros sin pagar quedan cancelados, sin eliminarse.'],
        'descuentos' => ['Registrar un descuento o beca', 'pagos', 'descuentos?|becas?|becad[oa]s?', self::CREAR.'|aplic\w*|asign\w*|dar|doy',
            'En la pestaña «Descuentos y becas» pulse «Nuevo descuento o beca», busque al estudiante y elija el arancel al que se aplica.'],
    ];

    private const REPORTES = [
        'boletas' => ['Descargar boletas y libretas', 'reportes', 'boletas?|libretas?', 'descarg\w*|imprim\w*|gener\w*|sac\w*|ver|veo',
            'Elija el reporte «Boletas», seleccione los filtros y pulse «Generar reporte». Cada boleta tiene el botón «Libreta (Word)»; si generó toda la sección, use «Libretas de la sección (Word)» para un solo documento.'],
        'reportes' => ['Generar un reporte', 'reportes', 'reportes?|informes?|listados?|pdf|csv|excel', 'gener\w*|descarg\w*|imprim\w*|export\w*|sac\w*|hac\w*|hago|ver|veo',
            'Elija el reporte en el panel izquierdo, ajuste los filtros y pulse «Generar reporte». Luego puede usar «Imprimir / PDF» o «Descargar CSV».'],
    ];

    private const DEMERITOS = ['Registrar o anular un demérito', 'demeritos', 'demeritos?|conducta|disciplin\w*', self::CREAR.'|pon\w*|anul\w*',
        'Pulse «Nuevo demérito», elija al estudiante y escriba el motivo. Para anular uno, use «Editar» y cambie el «Estado» a Anulado.'];

    private const ANUNCIOS = ['Leer los anuncios', 'anuncios', 'comunicados?|anuncios?|avisos?|noticias?', 'ver|veo|leer|leo',
        'Muestra los comunicados publicados por la administración.'];

    private const SESION = ['Cerrar sesión', null, 'sesion|salir|salgo', 'cerr\w*|cierr\w*|salir|salgo',
        'Use el ícono de salida que está al pie del menú izquierdo, junto a su nombre de usuario.'];

    private const TEMAS = [
        'administrador' => [
            'contrasena' => ['Cambiar la contraseña de un usuario', 'usuarios', 'contrasenas?|clave|password', 'cambi\w*|restablec\w*|olvid\w*|recuper\w*',
                'Busque al usuario, abra «Editar», escriba la «Nueva contraseña» (mínimo 8 caracteres), confírmela y guarde.'],
            'anular_matricula' => ['Anular o editar una matrícula', 'matriculas', 'matriculas?', 'anul\w*|edit\w*|cambi\w*|cancel\w*|retir\w*|elimin\w*',
                'Abra el detalle de la matrícula, pulse «Editar» y cambie el «Estado» a Anulada. Esto retira al estudiante de las listas de la sección.'],
            'matricular' => ['Registrar una matrícula', 'matriculas', 'matricul\w*|inscri\w*', 'registr\w*|matricular\w*|matriculo|inscrib\w*|hac\w*|hago|nuev\w*',
                'Pulse «Registrar matrícula» y siga los pasos: elija al estudiante (o registre uno nuevo), su grado y sección, y los aranceles.'],
            'responsable' => ['Registrar un responsable', 'responsables', 'responsables?|padres?|madres?|papas?|mamas?|familiar(?:es)?|encargad[oa]s? (?:del|de un|de la) (?:estudiante|alumn[oa])', self::CREAR.'|asoci\w*|vincul\w*',
                'Pulse «Registrar responsable», complete sus datos y asocie a los estudiantes a su cargo. También puede asociarlo desde el expediente del estudiante.'],
            'encargado_grado' => ['Asignar el docente encargado de un grado', 'academico', 'encargad[oa]s?|guias?|titular(?:es)?', 'asign\w*|cambi\w*|pon\w*|defin\w*|configur\w*',
                'En la pestaña «Períodos y encargados» elija el ciclo y seleccione al docente en la fila del grado. Se guarda al elegirlo.'],
            'periodos' => ['Configurar los períodos de un grado', 'academico', 'periodos?', 'configur\w*|cambi\w*|pon\w*|defin\w*|asign\w*',
                'En la pestaña «Períodos y encargados» elija el ciclo y la cantidad de períodos de cada grado. Se guarda al elegirla.'],
            'semana_evaluaciones' => ['Organizar la semana de evaluaciones', 'horarios', '(?:semana|horarios?|calendario) de (?:las )?(?:evaluaciones|examenes)', self::CREAR.'|arm\w*|hac\w*|hago|pon\w*|gener\w*|organi\w*|program\w*|ocult\w*|mostr\w*|public\w*',
                'En la pestaña «Semana de evaluaciones» elija la semana y los grados que verán el horario. Arrastre las asignaturas a cada día o pulse «Generar automáticamente», y luego «Guardar horario». Con «Ocultar horario» deja de mostrarse.'],
            'horarios' => ['Armar o cambiar un horario', 'horarios', 'horarios?|bloques? de clase', self::CREAR.'|arm\w*|hac\w*|hago|pon\w*',
                'Elija el grado y la sección, o el docente, y pulse «Editar horario». Arrastre las asignaturas a la cuadrícula y, al terminar, pulse «Terminar edición». El sistema avisa si hay choques.'],
            'asignar_materia' => ['Asignar una asignatura a un docente', 'docentes', '(?:asignaturas?|materias?|clases?)\b.*\b(?:docentes?|profes\w*|maestr[oa]s?)|(?:docentes?|profes\w*|maestr[oa]s?)\b.*\b(?:asignaturas?|materias?|clases?)', 'asign\w*|dar|doy|pon\w*|cambi\w*|agreg\w*',
                'Seleccione al docente, abra la pestaña «Asignaturas» y en «Asignar nueva asignatura» elija grado, sección y asignatura. Pulse «Agregar». '
                .'Si la clase ya tiene docente, use «Reasignar» en su fila: pasa a otro docente disponible y conserva notas, asistencias y tareas.'],
            'demeritos' => self::DEMERITOS,
            'fechas_planificacion' => ['Revisar planificaciones y sus fechas', 'planificaciones', 'planificacion(?:es)?|planes de clase|entregas?', self::VER.'|fechas?|descarg\w*|cambi\w*',
                'En «Documentos subidos» se descargan y en «Cobertura por docente» se ve quién falta. El número de entregas y sus fechas se cambian con «Editar entregas», por separado para bachillerato y para los demás grados.'],
            'comunicados' => ['Publicar un comunicado', 'comunicados', 'comunicados?|anuncios?|avisos?|noticias?', self::CREAR.'|public\w*|envi\w*|hac\w*|hago',
                'Pulse «Nuevo», escriba el título y el contenido, indique la fecha y hora de publicación y guarde. Lo verá toda la comunidad educativa.'],
            'auditoria' => ['Ver quién hizo un cambio', 'auditoria', 'auditoria|bitacora|quien (?:hizo|modifico|cambio|elimino|borro|registro)', self::VER.'|cambi\w*',
                'Muestra quién cambió calificaciones, aranceles, cobros, pagos y descuentos, con el antes y el después. Puede filtrar por acción, módulo y usuario.'],
            'boletas' => self::REPORTES['boletas'],
            'reportes' => self::REPORTES['reportes'],
            'usuarios' => ['Crear una cuenta de usuario', 'usuarios', 'usuarios?|cuentas? de (?:acceso|usuario)|rol(?:es)?', self::CREAR.'|activ\w*|desactiv\w*',
                'Pulse «Nuevo usuario» e indique nombre de usuario, rol, correo y contraseña. Según el rol puede relacionarlo con un docente, estudiante '
                .'o responsable ya registrado que aún no tenga cuenta. Desde «Editar» puede cambiar su rol o estado.'],
            ...self::PAGOS,
            'ciclos' => ['Crear o activar un ciclo académico', 'academico', 'ciclos?|ano (?:escolar|lectivo|academico)', self::CREAR.'|abr\w*|activ\w*|finaliz\w*|cerr\w*|cierr\w*',
                'En la pestaña «Ciclos académicos» pulse «Nuevo ciclo». Con los botones de cada ciclo puede activarlo como actual o finalizarlo.'],
            'ver_asistencia' => ['Consultar la asistencia', 'asistencia', 'asistencias?|ausencias?|faltas?|faltado|faltan|inasistencias?|tardanzas?', self::VER,
                'Muestra lo registrado por los docentes. Puede filtrar por estudiante, rango de fechas, grado, sección, asignatura y estado.'],
            'ver_notas' => ['Consultar calificaciones', 'calificaciones', 'notas?|calificaciones|promedios?|rendimiento|riesgo|reprobad[oa]s?|evaluacion(?:es)?|flojos?|(?:mejor|peor)(?:es)? (?:alumn[oa]s?|estudiantes?)', self::VER,
                'Muestra las notas y promedios registrados por los docentes. Puede filtrar por estudiante, grado, sección, asignatura y período.'],
            'estudiante_nuevo' => ['Registrar un estudiante', 'estudiantes', 'estudiantes?|alumn[oa]s?', 'registr\w*|cre\w*|agreg\w*|nuev\w*|anad\w*|ingres\w*',
                'Pulse «Registrar estudiante» y complete sus datos. Al guardar, el sistema le permite asociar a su responsable y registrar la matrícula.'],
            'estudiante_editar' => ['Ver o editar el expediente de un estudiante', 'estudiantes', 'estudiantes?|alumn[oa]s?|expedientes?|nie', self::VER.'|edit\w*|cambi\w*|modific\w*|actualiz\w*|corr[ei]g\w*|busc\w*|expedientes?',
                'Busque al estudiante. En su fila, «Ver expediente» muestra sus datos, responsables, matrículas y deméritos, y «Editar» permite modificarlos.'],
            'docente_nuevo' => ['Registrar un docente', 'docentes', 'docentes?|profe(?:s|sor|sora|sores|soras)?|maestr[oa]s?', self::CREAR,
                'Pulse «Nuevo», complete los datos y use «Crear docente». Para modificar uno, selecciónelo en la lista.'],
            'asignaturas' => ['Crear una asignatura', 'academico', 'asignaturas?|materias?', self::CREAR,
                'En la pestaña «Asignaturas» pulse «Nueva asignatura» y complete el nombre y la descripción.'],
            'secciones' => ['Crear una sección', 'academico', 'seccion(?:es)?|cupos?|capacidad', self::CREAR,
                'En la pestaña «Secciones» pulse «Nueva sección» e indique ciclo, grado, letra y capacidad.'],
            'grados' => ['Crear un grado', 'academico', 'grados?', self::CREAR,
                'En la pestaña «Grados» pulse «Nuevo grado» y escriba su nombre.'],
            'sesion' => self::SESION,
        ],
        'docente' => [
            'recuperacion' => ['Registrar una recuperación', 'calificaciones', 'recuperacion(?:es)?|reprobad[oa]s?|reprobaron', 'registr\w*|calific\w*|pon\w*|cre\w*|hac\w*|hago',
                'Elija la clase y el período y pulse «Registrar recuperación». Solo aparece si algún estudiante reprobó; la nota se promedia con la del examen.'],
            'demeritos' => self::DEMERITOS,
            'tomar_asistencia' => ['Tomar asistencia', 'asistencias', 'asistencias?|lista|ausencias?|ausentes?|presentes?|tardanzas?|faltas?|faltado|faltan', 'equivoque|tom\w*|pas\w*|registr\w*|marc\w*|corr[ei]g\w*|cambi\w*|pon\w*',
                'Elija la clase y la fecha, marque el estado de cada estudiante (o «Todos presentes») y pulse «Guardar asistencia». Puede elegir una fecha anterior para corregirla.'],
            'calificar' => ['Registrar notas', 'calificaciones', 'notas?|calificaciones|promedios?|riesgo|rendimiento|calificar|califico|flojos?|(?:mejor|peor)(?:es)? (?:alumn[oa]s?|estudiantes?)', 'equivoque|registr\w*|pon\w*|sub\w*|ingres\w*|calific[ao]r?|cambi\w*|corr[ei]g\w*|modific\w*|guard\w*',
                'Elija la clase y el período, pulse «Calificar» en la actividad o el examen, escriba las notas y pulse «Guardar notas».'],
            'actividades' => ['Crear actividades de evaluación', 'calificaciones', 'actividad(?:es)?|evaluacion(?:es)?|examen(?:es)?|laboratorios?|porcentajes?|ponderacion(?:es)?|bloques?', self::CREAR.'|divid\w*|pon\w*',
                'Elija la clase y el período. En el primer o segundo bloque de 35 % pulse «Agregar actividad» e indique nombre y ponderación. El examen vale siempre 30 %.'],
            'tareas' => ['Publicar una tarea', 'tareas', 'tareas?|deberes', self::CREAR.'|public\w*|asign\w*|dej\w*|pon\w*|finaliz\w*',
                'Pulse «Nueva tarea», elija la clase, escriba el título y las indicaciones y defina cuándo se publica y la fecha límite.'],
            'planificaciones' => ['Subir una planificación', 'planificaciones', 'planificacion(?:es)?|planes de clase|documentos?', self::CREAR.'|sub\w*|entreg\w*|carg\w*',
                'Pulse «Nueva planificación», elija la materia, la sección y la entrega, escriba el título y adjunte el documento. La administración define cuántas entregas hay y sus fechas.'],
            'horario' => ['Ver o imprimir su horario', 'horario', 'horarios?', self::VER.'|imprim\w*|descarg\w*',
                'Muestra su semana de clases y, cuando la hay, la semana de evaluaciones; con «Imprimir» obtiene una copia.'],
            'mi_grado' => ['Ver el grado a su cargo', 'mi-grado', 'mi grado|grado a (?:mi )?cargo|encargad[oa]|guia', self::VER,
                'Si es docente encargado, muestra el rendimiento y la asistencia de todo el grado en todas las asignaturas.'],
            'anuncios' => self::ANUNCIOS,
            'reportes' => self::REPORTES['reportes'],
            'estudiantes' => ['Ver sus estudiantes', 'estudiantes', 'estudiantes?|alumn[oa]s?', self::VER.'|busc\w*',
                'Muestra los estudiantes de sus secciones; puede buscarlos y filtrarlos por sección.'],
            'asignaturas' => ['Ver sus asignaturas', 'asignaturas', 'asignaturas?|materias?|clases?', self::VER,
                'Muestra las asignaturas que imparte con su grado, sección y horario.'],
            'secciones' => ['Ver sus secciones', 'secciones', 'seccion(?:es)?|grupos?', self::VER,
                'Muestra los grupos a su cargo y sus listas de estudiantes.'],
            'sesion' => self::SESION,
        ],
        'secretaria' => [
            ...self::PAGOS,
            ...self::REPORTES,
            'anuncios' => self::ANUNCIOS,
            'sesion' => self::SESION,
        ],
    ];

    /** La frase pregunta cómo o dónde hacer algo, o pide que el asistente lo haga. */
    public function esSobreElUso(string $t): bool
    {
        return preg_match(self::PREGUNTA_USO, $t) === 1 || $this->esPedido($t);
    }

    public function esPedido(string $t): bool
    {
        return preg_match(self::PEDIDO, $t) === 1;
    }

    /**
     * Pasos para lo que se pregunta: {respuesta, enlaces}; null si ningún tema coincide.
     * Si la tarea es de otro rol se dice quién la hace, en vez de mandar a un apartado que no tiene.
     *
     * @return array{respuesta: string, enlaces: array<int, array{etiqueta: string, ruta: string}>}|null
     */
    public function orientar(string $rol, string $t): ?array
    {
        [$id, $puntos, $dudoso] = $this->mejor($rol, $t);
        foreach (array_keys(self::TEMAS) as $otro) {
            [$idOtro, $puntosOtro] = $otro === $rol ? [null, 0] : $this->mejor($otro, $t);
            // En el otro rol debe coincidir también la acción: así "ver notas" no se confunde con "registrar notas".
            if ($puntosOtro === 3 && $puntos < 3) {
                [$titulo, $apartado] = self::TEMAS[$otro][$idOtro];
                $enlaces = $id === null ? [] : $this->enlaces($rol, $id);

                return [
                    'respuesta' => "{$titulo} le corresponde a ".self::NOMBRES_ROL[$otro]." (apartado {$this->etiqueta($apartado)}); su usuario no tiene esa opción."
                        .($enlaces ? " En su menú, lo relacionado está en {$enlaces[0]['etiqueta']}." : ''),
                    'enlaces' => $enlaces,
                ];
            }
        }

        // Solo coincide el asunto y con varios apartados: que decida el modelo.
        return $id === null || $dudoso ? null : $this->tema($rol, $id);
    }

    /** Pasos de un tema del rol; null si no existe. */
    public function tema(string $rol, string $id): ?array
    {
        if (! isset(self::TEMAS[$rol][$id])) {
            return null;
        }
        [$titulo, $apartado, , , $pasos] = self::TEMAS[$rol][$id];

        return [
            'respuesta' => $apartado === null ? "{$titulo}: {$pasos}" : "{$titulo}: vaya a {$this->etiqueta($apartado)} en el menú. {$pasos}",
            'enlaces' => $this->enlaces($rol, $id),
        ];
    }

    /** Apartado donde el usuario puede revisar por su cuenta lo que pregunta; [] si no se reconoce. */
    public function apartadoRelacionado(string $rol, string $t): array
    {
        [$id] = $this->mejor($rol, $t);

        return $id === null ? [] : $this->enlaces($rol, $id);
    }

    /**
     * Para preguntas sin consulta disponible pero relacionadas con un apartado: dónde revisarlo.
     * Evita que el modelo afirme qué puede o no puede hacer el sistema.
     */
    public function alternativa(string $rol, string $t): ?array
    {
        [$id] = $this->mejor($rol, $t);
        if ($id === null || preg_match('/\b(?:que (?:es|son|significa)|explica\w*|definicion)\b/', $t)) {
            return null;
        }
        $enlaces = $this->enlaces($rol, $id);

        return $enlaces === [] ? null : [
            'respuesta' => "No tengo una consulta exacta para eso, pero puede revisarlo en {$enlaces[0]['etiqueta']}. ".self::TEMAS[$rol][$id][4],
            'enlaces' => $enlaces,
        ];
    }

    /** Temas del rol para que el modelo elija uno: id => título. */
    public function temas(string $rol): array
    {
        return array_map(fn ($tema) => $tema[0], self::TEMAS[$rol] ?? []);
    }

    /**
     * Tema con más coincidencias: 2 puntos por el asunto y 1 por la acción. En empate gana el primero (más específico);
     * el tercer valor avisa si el empate es entre apartados distintos y sin acción reconocida.
     */
    private function mejor(string $rol, string $t): array
    {
        $mejor = [null, 0, false];
        foreach (self::TEMAS[$rol] ?? [] as $id => [, $apartado, $asunto, $accion]) {
            if (preg_match('/\b(?:'.$asunto.')\b/', $t) !== 1) {
                continue;
            }
            $puntos = 2 + preg_match('/\b(?:'.$accion.')\b/', $t);
            if ($puntos > $mejor[1]) {
                $mejor = [$id, $puntos, false];
            } elseif ($puntos === 2 && $mejor[1] === 2 && self::TEMAS[$rol][$mejor[0]][1] !== $apartado) {
                $mejor[2] = true;
            }
        }

        return $mejor;
    }

    private function enlaces(string $rol, string $id): array
    {
        $apartado = self::TEMAS[$rol][$id][1];

        return $apartado === null ? [] : [['etiqueta' => $this->etiqueta($apartado), 'ruta' => self::BASES[$rol].'/'.$apartado]];
    }

    private function etiqueta(string $apartado): string
    {
        return self::ETIQUETAS[$apartado] ?? ucfirst($apartado);
    }
}
