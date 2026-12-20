const db = require('../config/db');

async function runMigration() {
    try {
        console.log('Verificando colunas e tabela para Fila de Reenvio Automático de E-mails (Contingência SMTP)...');

        // 1. Criar tabela email_queue se não existir
        await db.query(`
            CREATE TABLE IF NOT EXISTS email_queue (
                id INT NOT NULL AUTO_INCREMENT,
                email_type VARCHAR(100) NOT NULL DEFAULT 'GENERAL',
                context_label VARCHAR(255) DEFAULT NULL,
                recipient_to TEXT NOT NULL,
                recipient_cc TEXT DEFAULT NULL,
                reply_to VARCHAR(255) DEFAULT NULL,
                subject VARCHAR(500) NOT NULL,
                html_body LONGTEXT NOT NULL,
                attachments_json LONGTEXT DEFAULT NULL,
                status ENUM('PENDING', 'RETRYING', 'SENT', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
                attempts INT NOT NULL DEFAULT 0,
                max_attempts INT NOT NULL DEFAULT 72,
                last_error TEXT DEFAULT NULL,
                next_retry_at DATETIME DEFAULT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                sent_at DATETIME DEFAULT NULL,
                triggered_by_user_id INT DEFAULT NULL,
                PRIMARY KEY (id),
                INDEX idx_email_queue_status_retry (status, next_retry_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // 2. Colunas na tabela app_settings
        const columnsToAdd = [
            { name: 'email_queue_enabled', def: 'TINYINT(1) NOT NULL DEFAULT 1' },
            { name: 'email_queue_retry_interval_minutes', def: 'INT NOT NULL DEFAULT 5' },
            { name: 'email_queue_max_retries', def: 'INT NOT NULL DEFAULT 72' },
            { name: 'email_queue_last_smtp_status', def: "VARCHAR(30) DEFAULT 'UNKNOWN'" },
            { name: 'email_queue_last_smtp_check', def: 'DATETIME DEFAULT NULL' },
            { name: 'email_queue_last_error', def: 'TEXT DEFAULT NULL' }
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

        console.log('Migração da Fila de Reenvio de E-mails concluída com sucesso.');
    } catch (error) {
        console.error('Erro na migração add_email_queue_settings:', error.message);
    }
}

module.exports = { runMigration };
