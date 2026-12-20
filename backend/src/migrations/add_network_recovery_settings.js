const db = require('../config/db');

async function runMigration() {
    try {
        console.log('Verificando colunas para Notificação de Queda e Restabelecimento de Rede...');

        // 1. Colunas na tabela app_settings
        const [settingsCols] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'system_recovery_network_email_enabled'");
        if (settingsCols.length === 0) {
            await db.query(`
                ALTER TABLE app_settings 
                ADD COLUMN system_recovery_network_email_enabled TINYINT(1) NOT NULL DEFAULT 0
            `);
            console.log('[Migration] Adicionada coluna system_recovery_network_email_enabled em app_settings.');
        }

        // 2. Colunas na tabela system_heartbeat
        const heartbeatColsToAdd = [
            { name: 'network_status', def: "VARCHAR(50) NOT NULL DEFAULT 'ONLINE'" },
            { name: 'network_outage_started_at', def: 'DATETIME DEFAULT NULL' },
            { name: 'last_network_notification_sent_at', def: 'DATETIME DEFAULT NULL' }
        ];

        for (const col of heartbeatColsToAdd) {
            const [existing] = await db.query(
                `SHOW COLUMNS FROM system_heartbeat LIKE ?`,
                [col.name]
            );

            if (existing.length === 0) {
                console.log(`Adicionando coluna '${col.name}' na tabela system_heartbeat...`);
                await db.query(`ALTER TABLE system_heartbeat ADD COLUMN ${col.name} ${col.def}`);
            }
        }

        console.log('Migração de Notificação de Queda de Rede concluída com sucesso.');
    } catch (error) {
        console.error('Erro na migração add_network_recovery_settings:', error.message);
    }
}

module.exports = { runMigration };
