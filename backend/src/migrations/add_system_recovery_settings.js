const db = require('../config/db');

async function runMigration() {
    try {
        console.log('Verificando colunas e tabelas para Notificação de Restabelecimento de Sistema (Pós-queda)...');

        // 1. Criar tabela de heartbeat se não existir
        await db.query(`
            CREATE TABLE IF NOT EXISTS system_heartbeat (
                id INT NOT NULL AUTO_INCREMENT,
                last_heartbeat DATETIME NOT NULL,
                server_status VARCHAR(50) NOT NULL DEFAULT 'ONLINE',
                boot_timestamp DATETIME NOT NULL,
                shutdown_timestamp DATETIME DEFAULT NULL,
                shutdown_reason VARCHAR(255) DEFAULT NULL,
                last_notification_sent_at DATETIME DEFAULT NULL,
                PRIMARY KEY (id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // Garantir que a linha id=1 exista
        const [hbRows] = await db.query('SELECT id FROM system_heartbeat WHERE id = 1');
        if (hbRows.length === 0) {
            await db.query(`
                INSERT INTO system_heartbeat (id, last_heartbeat, server_status, boot_timestamp)
                VALUES (1, NOW(), 'ONLINE', NOW())
            `);
            console.log('[Migration] Registro inicial de system_heartbeat inserido.');
        }

        // 2. Colunas a serem adicionadas na tabela app_settings
        const columnsToAdd = [
            { name: 'system_recovery_email_enabled', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_min_downtime_minutes', def: 'INT DEFAULT 2' },
            { name: 'system_recovery_notify_admins', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_notify_managers', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_notify_hr', def: 'TINYINT(1) NOT NULL DEFAULT 0' },
            { name: 'system_recovery_additional_emails', def: 'TEXT DEFAULT NULL' },
            { name: 'system_recovery_email_subject', def: 'VARCHAR(255) DEFAULT NULL' },
            { name: 'system_recovery_custom_message', def: 'TEXT DEFAULT NULL' },
            { name: 'system_recovery_last_notified_at', def: 'DATETIME DEFAULT NULL' },
            { name: 'system_recovery_last_downtime_minutes', def: 'INT DEFAULT 0' }
        ];

        for (const col of columnsToAdd) {
            const [existing] = await db.query(
                `SHOW COLUMNS FROM app_settings LIKE ?`,
                [col.name]
            );

            if (existing.length === 0) {
                console.log(`Adicionando coluna '${col.name}' na tabela app_settings...`);
                await db.query(`ALTER TABLE app_settings ADD COLUMN ${col.name} ${col.def}`);
            }
        }

        console.log('Migração de Notificação de Restabelecimento (Pós-queda) concluída com sucesso.');
    } catch (error) {
        console.error('Erro na migração add_system_recovery_settings:', error.message);
    }
}

module.exports = { runMigration };
