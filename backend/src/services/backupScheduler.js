const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const { performScheduledBackup, sendScheduledReportEmail, sendHRMonthlyReportEmail } = require('../controllers/backupController');

const BACKUP_DIR = path.join(__dirname, '..', '..', 'backups');

const init = () => {
    console.log('[Backup] Agendador de backup iniciado.');

    cron.schedule('* * * * *', async () => {
        try {
            // Check if DB is connected before proceeding
            try {
                await db.query('SELECT 1');
            } catch (connError) {
                // Only log once every hour if DB is offline to avoid spamming
                const now = new Date();
                if (now.getMinutes() === 0) {
                    console.warn('[Backup] Agendador em espera: Banco de dados não acessível (ECONNREFUSED). Verifique as variáveis de ambiente DB_HOST, DB_USER, etc.');
                }
                return;
            }

            const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
            if (settingsRows.length === 0) return;
            
            const settings = settingsRows[0];
            const timezone = settings.timezone || 'America/Sao_Paulo';
            
            // Get current time in the configured timezone
            const now = new Date();
            const formatter = new Intl.DateTimeFormat('en-US', {
                timeZone: timezone,
                year: 'numeric', month: 'numeric', day: 'numeric',
                hour: 'numeric', minute: 'numeric', second: 'numeric',
                hour12: false,
                hourCycle: 'h23'
            });
            
            const parts = formatter.formatToParts(now);
            const dp = {};
            parts.forEach(p => dp[p.type] = p.value);
            
            const tzYear = parseInt(dp.year);
            const tzMonth = parseInt(dp.month); // 1-12
            const tzDay = parseInt(dp.day);
            const tzHour = parseInt(dp.hour) % 24;
            const tzMinute = parseInt(dp.minute);
            
            const todayStr = `${tzYear}-${String(tzMonth).padStart(2, '0')}-${String(tzDay).padStart(2, '0')}`;
            
            // Debug log every minute for HR report day
            if (settings.hr_monthly_report_enabled && tzDay === Number(settings.hr_monthly_report_day)) {
                console.log(`[Scheduler Debug] Time: ${tzHour}:${tzMinute}, Target: ${settings.hr_monthly_report_time}, TZ: ${timezone}`);
            }
            
            // 1. Handle Automatic Database Backup
            if (settings.backup_mode === 'automatic' && settings.backup_time) {
                const [scheduledHour, scheduledMinute] = settings.backup_time.split(':').map(Number);
                
                if (tzHour === scheduledHour && tzMinute === scheduledMinute) {
                    let shouldRunBackup = false;
                    if (settings.backup_frequency === 'daily') {
                        shouldRunBackup = true;
                    } else if (settings.backup_frequency === 'weekly') {
                        // now.getDay() returns 0-6 (Sun-Sat) in server time. 
                        // We need the day of week in the target timezone.
                        const tzDate = new Date(tzYear, tzMonth - 1, tzDay);
                        if (tzDate.getDay() === settings.backup_day_of_week) {
                            shouldRunBackup = true;
                        }
                    }

                    if (shouldRunBackup) {
                        const files = fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR) : [];
                        const alreadyDone = files.some(f => f.includes(todayStr) && f.startsWith('backup-auto'));

                        if (!alreadyDone) {
                            console.log(`[Backup] Iniciando execução agendada para ${todayStr} (TZ: ${timezone})...`);
                            await performScheduledBackup(settings);
                        }
                    }
                }
            }

            // 2. Handle Scheduled Email Report
            if (settings.email_report_enabled && settings.email_report_time) {
                const [reportScheduledHour, reportScheduledMinute] = settings.email_report_time.split(':').map(Number);
                if (tzHour === reportScheduledHour && tzMinute === reportScheduledMinute) {
                    const [alreadySent] = await db.query('SELECT id FROM audit_logs WHERE action_type = "SYSTEM_BACKUP_EMAIL_SENT" AND DATE(timestamp) = ?', [todayStr]);
                    
                    if (alreadySent.length === 0) {
                        console.log(`[Scheduled Report] Iniciando envio de relatório agendado para ${todayStr} (TZ: ${timezone})...`);
                        await sendScheduledReportEmail();
                    }
                }
            }

            // 3. Handle HR Monthly Report
            if (settings.hr_monthly_report_enabled && settings.hr_monthly_report_time && settings.hr_monthly_report_day) {
                const [hrHour, hrMinute] = settings.hr_monthly_report_time.split(':').map(Number);
                const hrDay = Number(settings.hr_monthly_report_day);

                if (tzDay === hrDay && tzHour === hrHour && tzMinute === hrMinute) {
                    const [alreadySent] = await db.query('SELECT id FROM audit_logs WHERE action_type = "HR_MONTHLY_REPORT_SENT" AND DATE(timestamp) = ?', [todayStr]);

                    if (alreadySent.length === 0) {
                        console.log(`[HR Report] Iniciando envio de relatório mensal para o RH para ${todayStr} (TZ: ${timezone})...`);
                        await sendHRMonthlyReportEmail();
                    }
                }
            }
        } catch (error) {
            console.error('[Backup] Erro no agendador:', error);
        }
    });
};

module.exports = { init };