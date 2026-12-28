<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// La auditoría registra también los cambios en aranceles, cobros, pagos y descuentos. `operacion` dice qué se hizo
// (por ejemplo «Desactivó un arancel») y `referencia`, sobre quién o qué: se guarda como texto para que siga
// siendo legible aunque el registro se elimine. Los ajustes que hace el propio sistema al vencer una cuenta o al
// recalcular un saldo (app.automatico) no se registran: no los hizo una persona.
return new class extends Migration
{
    private const TABLAS = ['aranceles_base', 'cuentas_por_cobrar', 'pagos', 'descuentos_alumnos'];

    public function up(): void
    {
        DB::statement('ALTER TABLE auditoria ADD COLUMN operacion varchar(100) NULL, ADD COLUMN referencia varchar(400) NULL');
        DB::unprepared(<<<'SQL'
            CREATE OR REPLACE FUNCTION registrar_auditoria_finanzas() RETURNS trigger LANGUAGE plpgsql AS $$
            DECLARE
                actor bigint := NULLIF(current_setting('app.usuario_id', true), '')::bigint;
                fuente text := COALESCE(NULLIF(current_setting('app.origen', true), ''), 'sql');
                anterior jsonb;
                nuevo jsonb;
                fila jsonb;
                sobre text;
            BEGIN
                IF current_setting('app.automatico', true) = '1' THEN RETURN NULL; END IF;
                IF TG_OP <> 'INSERT' THEN anterior := to_jsonb(OLD); END IF;
                IF TG_OP <> 'DELETE' THEN nuevo := to_jsonb(NEW); END IF;
                IF TG_OP = 'UPDATE' AND (anterior - 'updated_at') = (nuevo - 'updated_at') THEN RETURN NULL; END IF;
                fila := COALESCE(nuevo, anterior);

                IF TG_TABLE_NAME = 'aranceles_base' THEN
                    sobre := trim(fila->>'nombre_concepto');
                ELSIF TG_TABLE_NAME = 'cuentas_por_cobrar' THEN
                    SELECT concat_ws(' ', trim(e.nombres), trim(e.apellidos)) || ' · ' || (fila->>'concepto') INTO sobre
                    FROM public.estudiantes e WHERE e.id = (fila->>'id_estudiante')::bigint;
                ELSIF TG_TABLE_NAME = 'pagos' THEN
                    SELECT concat_ws(' ', trim(e.nombres), trim(e.apellidos)) || ' · ' || c.concepto || ' · ' || (fila->>'numero_comprobante') INTO sobre
                    FROM public.cuentas_por_cobrar c JOIN public.estudiantes e ON e.id = c.id_estudiante
                    WHERE c.id = (fila->>'id_cuenta_cobrar')::bigint;
                ELSE
                    SELECT concat_ws(' ', trim(e.nombres), trim(e.apellidos)) || ' · ' || trim(a.nombre_concepto) INTO sobre
                    FROM public.estudiantes e, public.aranceles_base a
                    WHERE e.id = (fila->>'id_estudiante')::bigint AND a.id = (fila->>'id_arancel')::bigint;
                END IF;

                INSERT INTO public.auditoria
                    (id_usuario, id_registro, accion, nombre_tabla, valor_anterior, valor_nuevo, fecha_creacion, origen, usuario_bd, operacion, referencia)
                VALUES
                    (actor, (fila->>'id')::bigint, CASE TG_OP WHEN 'INSERT' THEN 'Crear' WHEN 'UPDATE' THEN 'Actualizar' ELSE 'Eliminar' END,
                     TG_TABLE_NAME, anterior, nuevo, clock_timestamp(), fuente, session_user,
                     left(NULLIF(current_setting('app.operacion', true), ''), 100), left(sobre, 400));

                RETURN NULL;
            END;
            $$;
            SQL);
        foreach (self::TABLAS as $tabla) {
            DB::unprepared("CREATE TRIGGER {$tabla}_registrar_auditoria AFTER INSERT OR UPDATE OR DELETE ON {$tabla}
                FOR EACH ROW EXECUTE FUNCTION registrar_auditoria_finanzas()");
        }
    }

    public function down(): void
    {
        foreach (self::TABLAS as $tabla) {
            DB::unprepared("DROP TRIGGER IF EXISTS {$tabla}_registrar_auditoria ON {$tabla}");
        }
        DB::unprepared('DROP FUNCTION IF EXISTS registrar_auditoria_finanzas()');
        DB::statement('ALTER TABLE auditoria DROP COLUMN operacion, DROP COLUMN referencia');
    }
};
