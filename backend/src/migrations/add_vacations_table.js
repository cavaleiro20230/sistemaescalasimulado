const db = require('../config/db');

async function runMigration() {
    console.log('[Migration] Verificando tabela collaborator_vacations e status FÉRIAS...');

    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS collaborator_vacations (
                id INT NOT NULL AUTO_INCREMENT,
                collaborator_id INT NOT NULL,
                start_date DATE NOT NULL,
                end_date DATE NOT NULL,
                status_name VARCHAR(50) NOT NULL DEFAULT 'FÉRIAS',
                notes VARCHAR(500) DEFAULT NULL,
                overwrite_existing TINYINT(1) NOT NULL DEFAULT 1,
                include_weekends TINYINT(1) NOT NULL DEFAULT 0,
                active TINYINT(1) NOT NULL DEFAULT 1,
                created_by_user_id INT DEFAULT NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                INDEX idx_vacations_collab_dates (collaborator_id, start_date, end_date),
                INDEX idx_vacations_dates (start_date, end_date),
                CONSTRAINT fk_vacations_collaborator FOREIGN KEY (collaborator_id) REFERENCES collaborators(id) ON DELETE CASCADE,
                CONSTRAINT fk_vacations_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // Ensure 'FÉRIAS' status exists in schedule_statuses
        const [existingFerias] = await db.query(
            "SELECT id FROM schedule_statuses WHERE UPPER(name) IN ('FÉRIAS', 'FERIAS')"
        );
        if (existingFerias.length === 0) {
            await db.query(
                `INSERT INTO schedule_statuses (name, abbreviation, description, backgroundColor, textColor, borderColor)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                ['FÉRIAS', 'FERI', 'Férias Programadas', 'bg-amber-200', 'text-amber-900', 'border-amber-300']
            );
            console.log("[Migration] Status 'FÉRIAS' adicionado em schedule_statuses.");
        }
    } catch (error) {
        console.error('[Migration] Erro na migration add_vacations_table:', error.message);
    }
}

module.exports = { runMigration };
