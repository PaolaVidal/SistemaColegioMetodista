<?php

use App\Http\Controllers\Api\Comunicacion\AnuncioController;
use App\Http\Controllers\Api\Comunicacion\AnuncioEnteradoController;
use App\Http\Controllers\Api\Comunicacion\NotificacionController;
use Illuminate\Support\Facades\Route;

// "Estoy enterado" de los docentes (antes del recurso para que no se confundan con un id).
Route::get('anuncios/mis-enterados', [AnuncioEnteradoController::class, 'mios']);
Route::get('anuncios/enterados', [AnuncioEnteradoController::class, 'resumen']);
Route::post('anuncios/{registro}/enterado', [AnuncioEnteradoController::class, 'marcar'])->whereNumber('registro');
Route::get('anuncios/{registro}/enterados', [AnuncioEnteradoController::class, 'detalle'])->whereNumber('registro');
Route::apiResource('anuncios', AnuncioController::class)->parameters(['anuncios' => 'registro'])->middleware('permiso:anuncios');
Route::apiResource('notificaciones', NotificacionController::class)
    ->parameters(['notificaciones' => 'registro'])->middleware('permiso:notificaciones');
