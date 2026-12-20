const db = require('../config/db');

async function runMigration() {
    try {
        // Check if the column already exists
        const [columns] = await db.query("SHOW COLUMNS FROM schedule_statuses LIKE 'abbreviation'");
        if (columns.length === 0) {
            await db.query("ALTER TABLE schedule_statuses ADD COLUMN abbreviation VARCHAR(10) DEFAULT NULL");
            console.log("[Migration] Added 'abbreviation' column to 'schedule_statuses' table.");
            
            // Set some default abbreviations for existing common statuses
            const defaultAbbreviations = {
                'PLANTÃO': 'P',
                'PLANTÃO REALIZADO': 'P',
                'FOLGA': 'F',
                'FALTA': 'FA',
                'FERIADO': 'FE',
                'FOLGA FERIADO': 'FF',
                'ATESTADO': 'AT'
            };

            for (const [name, abbr] of Object.entries(defaultAbbreviations)) {
                await db.query("UPDATE schedule_statuses SET abbreviation = ? WHERE name = ? AND abbreviation IS NULL", [abbr, name]);
            }
            console.log("[Migration] Set default abbreviations for common statuses.");
        } else {
            console.log("[Migration] Column 'abbreviation' already exists in 'schedule_statuses' table.");
        }
    } catch (error) {
        console.error('[Migration Error] Failed to add abbreviation column:', error);
    }
}

module.exports = { runMigration };
