<?php

use App\Http\Controllers\Api\Academico\AsignacionCursoController;
use App\Http\Controllers\Api\Academico\AsistenciaRegistroController;
use App\Http\Controllers\Api\Academico\CalificacionRegistroController;
use App\Http\Controllers\Api\Academico\EncargadoGradoController;
use App\Http\Controllers\Api\Academico\EntregaPlanificacionController;
use App\Http\Controllers\Api\Academico\EvaluacionController;
use App\Http\Controllers\Api\Academico\GradoEncargadoController;
use App\Http\Controllers\Api\Academico\HorarioController;
use App\Http\Controllers\Api\Academico\LibretaController;
use App\Http\Controllers\Api\Academico\MatriculaController;
use App\Http\Controllers\Api\Academico\PeriodoGradoController;
use App\Http\Controllers\Api\Academico\PlanificacionController;
use App\Http\Controllers\Api\Academico\PortalEstudianteController;
use App\Http\Controllers\Api\Academico\RelevoDocenteController;
use App\Http\Controllers\Api\Academico\SeccionController;
use App\Http\Controllers\Api\Academico\SemanaEvaluacionesController;
use App\Http\Controllers\Api\Academico\TareaController;
use App\Http\Controllers\Api\AsistenciaController;
use App\Http\Controllers\Api\CalificacionController;
use App\Http\Controllers\Api\InscripcionController;
use Illuminate\Support\Facades\Route;

Route::apiResource('secciones', SeccionController::class)->parameters(['secciones' => 'registro'])->middleware('permiso:secciones');
Route::apiResource('matriculas', MatriculaController::class)->parameters(['matriculas' => 'registro'])->middleware('permiso:matriculas');
Route::apiResource('asignaciones-cursos', AsignacionCursoController::class)
    ->parameters(['asignaciones-cursos' => 'registro'])->middleware('permiso:asignaciones_cursos');
// Cambio de docente en clases y grados; solo el administrador (se verifica en el controlador).
Route::get('docentes/{docente}/relevo', [RelevoDocenteController::class, 'show']);
Route::post('docentes/{docente}/relevo', [RelevoDocenteController::class, 'store']);
Route::apiResource('horarios', HorarioController::class)->parameters(['horarios' => 'registro'])->middleware('permiso:horarios');
// Horario de la semana de evaluaciones: lo gestiona el administrador y el docente lo consulta (se verifica en el controlador).
Route::get('semana-evaluaciones', [SemanaEvaluacionesController::class, 'show']);
Route::put('semana-evaluaciones', [SemanaEvaluacionesController::class, 'update']);
Route::patch('semana-evaluaciones', [SemanaEvaluacionesController::class, 'visibilidad']);
Route::get('docente/semana-evaluaciones', [SemanaEvaluacionesController::class, 'docente']);
Route::apiResource('evaluaciones', EvaluacionController::class)->parameters(['evaluaciones' => 'registro'])->middleware('permiso:evaluaciones');
Route::apiResource('calificaciones', CalificacionRegistroController::class)
    ->parameters(['calificaciones' => 'registro'])->middleware('permiso:calificaciones');
Route::apiResource('asistencias', AsistenciaRegistroController::class)
    ->parameters(['asistencias' => 'registro'])->middleware('permiso:asistencias');
Route::apiResource('tareas', TareaController::class)->parameters(['tareas' => 'registro'])->middleware('permiso:tareas');

Route::get('asignaciones/{asignacion}/evaluaciones', [CalificacionController::class, 'index'])->middleware('permiso:evaluaciones');
Route::get('evaluaciones/{evaluacion}/calificaciones', [CalificacionController::class, 'show'])->middleware('permiso:calificaciones');
Route::put('evaluaciones/{evaluacion}/calificaciones', [CalificacionController::class, 'registrar'])->middleware('permiso:calificaciones');
Route::get('asignaciones/{asignacion}/asistencias', [AsistenciaController::class, 'index'])->middleware('permiso:asistencias');
Route::put('asignaciones/{asignacion}/asistencias/{fecha}', [AsistenciaController::class, 'registrar'])->middleware('permiso:asistencias');
Route::get('estudiantes/{estudiante}/asistencias', [AsistenciaController::class, 'historialEstudiante'])->middleware('permiso:asistencias');

Route::post('inscripciones', [InscripcionController::class, 'store'])->middleware('permiso:matriculas');

Route::apiResource('periodos-grado', PeriodoGradoController::class)
    ->parameters(['periodos-grado' => 'registro'])->middleware('permiso:periodos_grado');
Route::apiResource('encargados-grado', EncargadoGradoController::class)
    ->parameters(['encargados-grado' => 'registro'])->middleware('permiso:encargados_grado');
// Planificaciones con documento adjunto (multipart): la actualización usa POST porque PHP
// no interpreta archivos en PUT. Cada acción vuelve a autorizarse en el controlador.
Route::get('planificaciones', [PlanificacionController::class, 'index'])->middleware('permiso:planificaciones');
Route::post('planificaciones', [PlanificacionController::class, 'store'])->middleware('permiso:planificaciones');
Route::post('planificaciones/{registro}', [PlanificacionController::class, 'update'])->middleware('permiso:planificaciones');
Route::delete('planificaciones/{registro}', [PlanificacionController::class, 'destroy'])->middleware('permiso:planificaciones');
Route::get('planificaciones/{registro}/archivo', [PlanificacionController::class, 'descargar'])->middleware('permiso:planificaciones');

// Número y fechas de las entregas de planificaciones por ciclo y nivel (lectura para el personal; edición del administrador).
Route::get('entregas-planificacion', [EntregaPlanificacionController::class, 'index']);
Route::put('entregas-planificacion/{ciclo}', [EntregaPlanificacionController::class, 'update']);

// Portal del estudiante: solo lectura de sus propios datos; la autorización se hace dentro del controlador.
Route::get('estudiante/portal', [PortalEstudianteController::class, 'index']);
// Portal del encargado: sus hijos vinculados y el mismo portal de solo lectura para cada uno.
Route::get('encargado/hijos', [PortalEstudianteController::class, 'hijos']);
Route::get('encargado/hijos/{estudiante}/portal', [PortalEstudianteController::class, 'hijo']);

// Solo lectura para el docente encargado; la autorización se hace dentro del controlador.
Route::get('docente/grados-a-cargo', [GradoEncargadoController::class, 'index']);

// Libretas de calificaciones en Word (plantilla oficial): de un estudiante o de toda una sección.
Route::get('reportes/libreta/{estudiante}', [LibretaController::class, 'descargar']);
Route::get('reportes/libretas', [LibretaController::class, 'seccion']);
