const db = require('../config/db');

async function runMigration() {
    try {
        // Check if the column already exists
        const [columns] = await db.query("SHOW COLUMNS FROM schedule_statuses LIKE 'description'");
        if (columns.length === 0) {
            await db.query("ALTER TABLE schedule_statuses ADD COLUMN description TEXT DEFAULT NULL");
            console.log("[Migration] Added 'description' column to 'schedule_statuses' table.");
            
            // Set some default descriptions for existing common statuses
            const defaultDescriptions = {
                'PLANTÃO': 'Plantão de Escala Padrão',
                'PLANTÃO REALIZADO': 'Plantão Efetivamente Realizado',
                'FOLGA': 'Folha de Descanso Semanal',
                'FALTA': 'Falta não Justificada',
                'FERIADO': 'Trabalho em Feriado Nacional',
                'FOLGA FERIADO': 'Folga em dia de Feriado',
                'ATESTADO': 'Afastamento por Atestado Médico'
            };

            for (const [name, desc] of Object.entries(defaultDescriptions)) {
                await db.query("UPDATE schedule_statuses SET description = ? WHERE name = ? AND (description IS NULL OR description = '')", [desc, name]);
            }
            console.log("[Migration] Set default descriptions for common statuses.");
        } else {
            console.log("[Migration] Column 'description' already exists in 'schedule_statuses' table.");
        }
    } catch (error) {
        console.error('[Migration Error] Failed to add description column:', error);
    }
}

module.exports = { runMigration };
