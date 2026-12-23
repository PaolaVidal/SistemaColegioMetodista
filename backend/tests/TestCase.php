<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication;

    protected function setUp(): void
    {
        parent::setUp();
        // Crear cuentas en las pruebas no debe enviar correos.
        config(['services.n8n.account_webhook_url' => null]);
    }
}
