<?php

use App\Http\Controllers\Api\Finanzas\ArancelBaseController;
use App\Http\Controllers\Api\Finanzas\CuentaPorCobrarController;
use App\Http\Controllers\Api\Finanzas\DescuentoAlumnoController;
use App\Http\Controllers\Api\Finanzas\PagoController;
use App\Http\Controllers\Api\Finanzas\PagoEliminadoController;
use Illuminate\Support\Facades\Route;

Route::patch('aranceles-base/{registro}/estado', [ArancelBaseController::class, 'estado'])->middleware('permiso:aranceles_base');
Route::post('aranceles-base/{registro}/asignar', [ArancelBaseController::class, 'asignar'])->middleware('permiso:cuentas_por_cobrar');
Route::post('cuentas-por-cobrar/{registro}/quitar', [CuentaPorCobrarController::class, 'quitar'])
    ->middleware('permiso:cuentas_por_cobrar');
Route::post('cuentas-por-cobrar/{registro}/reagendar', [CuentaPorCobrarController::class, 'reagendar'])
    ->middleware('permiso:cuentas_por_cobrar');
Route::apiResource('aranceles-base', ArancelBaseController::class)
    ->parameters(['aranceles-base' => 'registro'])->middleware('permiso:aranceles_base');
Route::apiResource('cuentas-por-cobrar', CuentaPorCobrarController::class)
    ->parameters(['cuentas-por-cobrar' => 'registro'])->middleware('permiso:cuentas_por_cobrar');
Route::apiResource('pagos', PagoController::class)->parameters(['pagos' => 'registro'])->middleware('permiso:pagos');
Route::get('pagos-eliminados', [PagoEliminadoController::class, 'index'])->middleware('permiso:pagos_eliminados');
Route::apiResource('descuentos-alumnos', DescuentoAlumnoController::class)
    ->parameters(['descuentos-alumnos' => 'registro'])->middleware('permiso:descuentos_alumnos');
