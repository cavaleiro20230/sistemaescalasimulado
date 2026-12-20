const db = require('../config/db');

async function runMigration() {
    const migrationKey = 'disable_default_system_recovery_notifications_v1';
    console.log('[Migration] Verificando padrão desabilitado para notificações de retorno operacional...');

    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name VARCHAR(150) NOT NULL,
                applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (name)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        const [alreadyApplied] = await db.query(
            'SELECT name FROM schema_migrations WHERE name = ?',
            [migrationKey]
        );
        if (alreadyApplied.length > 0) {
            return;
        }

        const columnsToDefaultZero = [
            { name: 'system_recovery_email_enabled', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_network_email_enabled', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_notify_admins', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_notify_managers', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_notify_hr', def: 'TINYINT(1) NOT NULL DEFAULT 0' }
        ];

        const existingNames = [];
        for (const col of columnsToDefaultZero) {
            const [existing] = await db.query('SHOW COLUMNS FROM app_settings LIKE ?', [col.name]);
            if (existing.length > 0) {
                existingNames.push(col.name);
                try {
                    await db.query(`ALTER TABLE app_settings MODIFY COLUMN ${col.name} ${col.def}`);
                } catch (alterErr) {
                    console.warn(`[Migration] Aviso ao alterar default de ${col.name}:`, alterErr.message);
                }
            }
        }

        if (existingNames.length > 0) {
            const assignments = existingNames.map(name => `${name} = 0`).join(', ');
            await db.query(`UPDATE app_settings SET ${assignments}`);
            console.log('[Migration] Opções de e-mail de retorno operacional definidas como desabilitadas por padrão.');
        }

        await db.query('INSERT INTO schema_migrations (name) VALUES (?)', [migrationKey]);
    } catch (error) {
        console.error('[Migration] Erro na migration disable_default_system_recovery_notifications:', error.message);
    }
}

module.exports = { runMigration };
