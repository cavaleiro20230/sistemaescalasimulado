const db = require('../config/db');
const ldapService = require('../services/ldapService');
const auditService = require('../services/auditService');
const emailService = require('../services/emailService');

const getSettings = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Settings not found.' });
        }
        res.json(rows[0]);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching settings', error: error.message });
    }
};

const getPublicSettings = async (req, res) => {
    try {
        let rows;
        try {
            const [queryRows] = await db.query('SELECT system_name, institution_name, login_logo_url, login_background_url, login_logo_size, intranet_url, show_public_summary_counts FROM app_settings LIMIT 1');
            rows = queryRows;
        } catch (colError) {
            const [fallbackRows] = await db.query('SELECT system_name, institution_name, login_logo_url, login_background_url, login_logo_size, intranet_url FROM app_settings LIMIT 1');
            rows = fallbackRows;
        }
        if (!rows || rows.length === 0) {
            return res.json({});
        }
        res.json(rows[0]);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching public settings', error: error.message });
    }
};

const saveSettings = async (req, res) => {
    const receivedSettings = req.body;
    try {
        // Define a whitelist of all valid columns in the app_settings table.
        // This prevents any unknown properties (like 'id') sent from the frontend from causing an SQL error.
        const validColumns = [
            'system_name', 'institution_name',
            'hrEmail', 'smtpHost', 'smtpPort', 'smtpEncryption', 'smtpUser', 'smtpPass',
            'ldapHost', 'ldapPort', 'ldapUseSsl', 'ldapBindDn', 'ldapBindPass', 'ldapBaseDn',
            'ldapSearchFilter', 'ldapAttrUsername', 'ldapAttrFullName', 'ldapAttrEmail',
            'syncEnabled', 'syncFrequency', 'pdfExportMode', 'backup_mode', 'backup_type',
            'backup_frequency', 'backup_day_of_week', 'backup_time', 'fixedFemarDay',
            'activeWeekdays', 'warnOnMondayFridayHome', 'warnOnSingleMondayOrFridayHome',
            'show_public_summary_counts',
            'email_report_enabled', 'email_report_time',
            'hr_monthly_report_enabled', 'hr_monthly_report_time', 'hr_monthly_report_day',
            'hr_report_period_start_day', 'hr_report_period_end_day', 'timezone', 'hr_report_period_type',
            'hr_report_period_start_date', 'hr_report_period_end_date',
            'login_logo_url', 'login_background_url', 'login_logo_size',
            'intranet_url',
            'totvs_enabled', 'totvs_server_url', 'totvs_user', 'totvs_pass',
            'totvs_cod_coligada', 'totvs_cod_filial', 'totvs_dataserver_func',
            'totvs_dataserver_secao', 'totvs_auto_sync', 'totvs_sync_frequency',
            'totvs_alert_emails', 'totvs_send_email_on_error', 'totvs_permission_alerts_enabled',
            'totvs_sync_scope', 'totvs_sync_exclude_keywords', 'totvs_sync_allowed_departments',
            'totvs_sync_auto_create_collaborators',
            'smtpAuthType', 'smtpOAuthProvider', 'smtpOAuthClientId', 'smtpOAuthClientSecret',
            'smtpOAuthRefreshToken', 'smtpOAuthAccessToken', 'smtpOAuthTenantId',
            'manager_schedule_deadline_enabled', 'manager_schedule_deadline_type',
            'manager_schedule_deadline_weekday', 'manager_schedule_deadline_day',
            'manager_schedule_deadline_time', 'manager_schedule_reminder_send_time',
            'manager_schedule_reminder_days_before',
            'manager_schedule_reminder_custom_message',
            'system_recovery_email_enabled',
            'system_recovery_network_email_enabled',
            'system_recovery_min_downtime_minutes',
            'system_recovery_notify_admins',
            'system_recovery_notify_managers',
            'system_recovery_notify_hr',
            'system_recovery_additional_emails',
            'system_recovery_email_subject',
            'system_recovery_custom_message',
            'email_queue_enabled',
            'email_queue_retry_interval_minutes',
            'email_queue_max_retries',
            'holiday_default_uf',
            'holiday_default_city',
            'holiday_default_status',
            'warnOnWorkInHoliday',
            'auto_fill_holidays',
            'holiday_api_provider',
            'holiday_apibrasil_url',
            'holiday_apibrasil_token',
            'holiday_apibrasil_device_token',
            'holiday_apibrasil_include_local',
            'hr_incomplete_alert_enabled',
            'hr_incomplete_alert_mode',
            'hr_incomplete_alert_time',
            'hr_incomplete_alert_delay_minutes',
            'hr_incomplete_alert_cc_manager',
            'hr_incomplete_alert_skip_holidays'
        ];

        const isSuperAdmin = Boolean(
            req.user && (
                req.user.is_super_admin ||
                req.user.isSuperAdmin ||
                req.user.username === 'super.admin'
            )
        );

        const canManageTotvs = isSuperAdmin || Boolean(
            req.user && Array.isArray(req.user.permissions) && (
                req.user.permissions.includes('totvs:manage') ||
                req.user.permissions.includes('totvs:sync') ||
                req.user.permissions.includes('settings:manage') ||
                req.user.permissions.includes('system:backup')
            )
        );

        const [currentSettingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        const currentSettings = currentSettingsRows[0] || {};
        const recoveryBoolKeys = new Set([
            'system_recovery_email_enabled',
            'system_recovery_network_email_enabled',
            'system_recovery_notify_admins',
            'system_recovery_notify_managers',
            'system_recovery_notify_hr'
        ]);
        const toBoolBit = (val) => (val === true || val === 1 || val === '1') ? 1 : 0;

        if (!isSuperAdmin) {
            for (const key of Object.keys(receivedSettings || {})) {
                if (!key.startsWith('system_recovery_') || !validColumns.includes(key)) continue;
                if (recoveryBoolKeys.has(key)) {
                    const nextBit = toBoolBit(receivedSettings[key]);
                    const currBit = toBoolBit(currentSettings[key]);
                    if (nextBit !== currBit) {
                        return res.status(403).json({
                            message: 'Acesso negado: Apenas o SUPER_ADMIN pode habilitar ou alterar as notificações de energia e rede.'
                        });
                    }
                } else if (key === 'system_recovery_min_downtime_minutes') {
                    const nextNum = parseInt(receivedSettings[key], 10);
                    const currNum = parseInt(currentSettings[key], 10);
                    const normNext = Number.isFinite(nextNum) ? nextNum : 2;
                    const normCurr = Number.isFinite(currNum) ? currNum : 2;
                    if (normNext !== normCurr) {
                        return res.status(403).json({
                            message: 'Acesso negado: Apenas o SUPER_ADMIN pode alterar as configurações de notificação de energia e rede.'
                        });
                    }
                } else {
                    const nextStr = String(receivedSettings[key] ?? '').trim();
                    const currStr = String(currentSettings[key] ?? '').trim();
                    if (nextStr !== currStr) {
                        return res.status(403).json({
                            message: 'Acesso negado: Apenas o SUPER_ADMIN pode alterar as configurações de notificação de energia e rede.'
                        });
                    }
                }
            }
        }

        const settingsToSave = {};
        // Filter the received settings, only including keys that are in our whitelist.
        for (const key of validColumns) {
            if (Object.prototype.hasOwnProperty.call(receivedSettings, key)) {
                if (!canManageTotvs && key.startsWith('totvs_')) {
                    continue; // Skip TOTVS settings for non-admin/non-manage users
                }
                if (!isSuperAdmin && key.startsWith('system_recovery_')) {
                    continue; // Only SUPER_ADMIN can persist system recovery (energy/network) settings
                }
                settingsToSave[key] = receivedSettings[key];
            }
        }

        // Standardize boolean values to 1 / 0 for MySQL TINYINT columns
        const booleanColumns = [
            'totvs_enabled', 'totvs_auto_sync', 'totvs_send_email_on_error',
            'totvs_permission_alerts_enabled', 'totvs_sync_auto_create_collaborators',
            'manager_schedule_deadline_enabled', 'show_public_summary_counts',
            'warnOnMondayFridayHome', 'warnOnSingleMondayOrFridayHome', 'warnOnWorkInHoliday',
            'auto_fill_holidays', 'holiday_apibrasil_include_local',
            'system_recovery_email_enabled', 'system_recovery_network_email_enabled',
            'system_recovery_notify_admins', 'system_recovery_notify_managers',
            'system_recovery_notify_hr',
            'email_queue_enabled',
            'hr_incomplete_alert_enabled',
            'hr_incomplete_alert_cc_manager',
            'hr_incomplete_alert_skip_holidays'
        ];
        for (const boolCol of booleanColumns) {
            if (settingsToSave[boolCol] !== undefined) {
                settingsToSave[boolCol] = (settingsToSave[boolCol] === true || settingsToSave[boolCol] === 1 || settingsToSave[boolCol] === '1') ? 1 : 0;
            }
        }

        // Sanitize backup time: An empty string from the input should be stored as NULL
        // to prevent database errors on the TIME column type.
        if (settingsToSave.backup_time === '') {
            settingsToSave.backup_time = null;
        }

        // Sanitize email report time
        if (settingsToSave.email_report_time === '') {
            settingsToSave.email_report_time = null;
        }

        // Sanitize HR monthly report time
        if (settingsToSave.hr_monthly_report_time === '') {
            settingsToSave.hr_monthly_report_time = null;
        }

        // Sanitize HR incomplete alert time & delay
        if (settingsToSave.hr_incomplete_alert_time === '') {
            settingsToSave.hr_incomplete_alert_time = '18:05';
        }
        if (settingsToSave.hr_incomplete_alert_delay_minutes !== undefined) {
            const parsedDelay = parseInt(settingsToSave.hr_incomplete_alert_delay_minutes, 10);
            settingsToSave.hr_incomplete_alert_delay_minutes = Number.isFinite(parsedDelay) ? Math.max(0, Math.min(240, parsedDelay)) : 5;
        }

        // When mode is manual, ensure schedule-related fields are NULL to prevent inconsistent states.
        if (settingsToSave.backup_mode === 'manual') {
            settingsToSave.backup_frequency = null;
            settingsToSave.backup_day_of_week = null;
            settingsToSave.backup_time = null;
        }

        // If frequency is not weekly, the day of the week is irrelevant and should be NULL.
        if (settingsToSave.backup_frequency !== 'weekly') {
            settingsToSave.backup_day_of_week = null;
        }
        
        // Filter against actual columns present in app_settings so saving never fails if a migration is pending
        const [existingCols] = await db.query('SHOW COLUMNS FROM app_settings');
        const existingColNames = new Set((existingCols || []).map(c => c.Field));
        for (const key of Object.keys(settingsToSave)) {
            if (!existingColNames.has(key)) {
                delete settingsToSave[key];
            }
        }

        // There's only ever one row with id=1
        if (Object.keys(settingsToSave).length > 0) {
            await db.query('UPDATE app_settings SET ? WHERE id = 1', [settingsToSave]);
        }
        if (isSuperAdmin && (settingsToSave.system_recovery_email_enabled === 1 || settingsToSave.system_recovery_network_email_enabled === 1)) {
            try {
                await db.query("UPDATE system_heartbeat SET last_heartbeat = NOW(), server_status = 'ONLINE' WHERE id = 1");
            } catch (hbErr) {}
        }
        await auditService.logAction(req.user.id, 'SETTINGS_UPDATE', 'Application settings were updated.');
        res.json({ message: 'Settings saved successfully' });
    } catch (error) {
        console.error("Error saving settings:", error);
        res.status(500).json({ message: 'Error saving settings', error: error.message });
    }
};

const syncLdap = async (req, res) => {
    try {
        const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        if (settingsRows.length === 0) {
            return res.status(500).json({ message: 'LDAP settings not configured.' });
        }
        
        const result = await ldapService.syncUsers(settingsRows[0]);
        await auditService.logAction(req.user.id, 'LDAP_SYNC', `LDAP sync completed. Added: ${result.added}, Updated: ${result.updated}, Errors: ${result.errors}.`);
        
        res.json({ message: 'LDAP synchronization completed successfully!', ...result });

    } catch (error) {
        console.error('LDAP Sync Error:', error);
        await auditService.logAction(req.user.id, 'LDAP_SYNC_ERROR', `LDAP sync failed: ${error.message}`);
        // Retornando 400 para erros de configuração/conexão, que são mais prováveis.
        res.status(400).json({ message: error.message || 'LDAP synchronization failed.'});
    }
};

const testLdapConnection = async (req, res) => {
    try {
        const result = await ldapService.testConnection(req.body);
        res.json(result);
    } catch (error) {
        // Envia um status 400 (Bad Request) pois o erro é provavelmente devido a configurações incorretas enviadas pelo cliente.
        res.status(400).json({ message: error.message });
    }
};

const testSmtpConnection = async (req, res) => {
    const settings = req.body.settings;
    const recipientEmail = req.body.recipientEmail;
    const senderName = req.user.name;

    if (!settings || !recipientEmail) {
        return res.status(400).json({ message: "Configurações de SMTP e e-mail do destinatário são obrigatórios." });
    }

    try {
        await emailService.sendTestEmail({ settings, recipientEmail, senderName });
        res.json({ message: `E-mail de teste enviado com sucesso para ${recipientEmail}!` });
    } catch (error) {
        console.error("SMTP Test Error:", error);
        let errorMessage = 'Falha ao enviar e-mail de teste. Verifique as configurações e a senha.';
        if (error.code === 'EAUTH') {
            errorMessage = 'Falha na autenticação SMTP. Verifique o usuário e a senha.';
        } else if (error.code === 'ECONNREFUSED') {
            errorMessage = `A conexão foi recusada. Verifique o Host (${settings.smtpHost}) e a Porta (${settings.smtpPort}).`;
        } else if (error.responseCode === 550) {
            errorMessage = `O endereço do destinatário (${recipientEmail}) foi rejeitado. Verifique se o e-mail é válido.`;
        }
        res.status(500).json({ message: errorMessage, error: error.message });
    }
};


const sendReportPdfToHr = async (req, res) => {
    try {
        const { pdfBase64, filename, message } = req.body;
        
        if (!pdfBase64) {
            return res.status(400).json({ message: 'PDF data is required.' });
        }

        const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        if (settingsRows.length === 0) {
            return res.status(500).json({ message: 'Settings not found.' });
        }
        
        const settings = {
            ...settingsRows[0],
            smtpHost: settingsRows[0].smtpHost || process.env.EMAIL_SERVICE_HOST,
            smtpPort: settingsRows[0].smtpPort || process.env.EMAIL_SERVICE_PORT,
            smtpUser: settingsRows[0].smtpUser || process.env.EMAIL_SERVICE_USER,
            smtpPass: settingsRows[0].smtpPass || process.env.EMAIL_SERVICE_PASS,
        };
        if (!settings.hrEmail) {
            return res.status(400).json({ message: 'E-mail do RH não configurado nas configurações do sistema.' });
        }

        const emailResult = await emailService.sendReportPdf({
            settings,
            pdfBase64,
            filename: filename || 'relatorio.pdf',
            user: req.user,
            message
        });

        if (emailResult && emailResult.queued) {
            await auditService.logAction(req.user.id, 'REPORT_QUEUED_FOR_HR', `Relatório para o RH (${settings.hrEmail}) colocado na fila de reenvio automático devido a instabilidade SMTP.`);
            return res.json({
                message: `O servidor de e-mail está instável no momento. O relatório para o RH foi colocado na fila de contingência e será enviado automaticamente assim que o provedor estabilizar.`,
                queued: true
            });
        }

        await auditService.logAction(req.user.id, 'REPORT_SENT_TO_HR', `Relatório enviado para o RH (${settings.hrEmail}).`);
        
        res.json({ message: 'Relatório enviado com sucesso para o RH.' });
    } catch (error) {
        console.error("Error sending report to HR:", error);
        res.status(500).json({ message: 'Erro ao enviar relatório para o RH.', error: error.message });
    }
};

const getManagerRemindersSummaryHandler = async (req, res) => {
    try {
        const managerReminderScheduler = require('../services/managerReminderScheduler');
        const summary = await managerReminderScheduler.getManagerRemindersSummary();
        res.json(summary);
    } catch (error) {
        console.error('Error fetching manager reminders summary:', error);
        res.status(500).json({ message: 'Erro ao carregar resumo de lembretes aos gestores', error: error.message });
    }
};

const sendManagerRemindersNowHandler = async (req, res) => {
    try {
        const { targetDeadlineDate, targetDeadlineTime, referenceMonth, customMessage, recipientType, selectedEmails } = req.body;
        const managerReminderScheduler = require('../services/managerReminderScheduler');

        const result = await managerReminderScheduler.sendManagerReminders({
            targetDeadlineDate,
            targetDeadlineTime,
            referenceMonth,
            customMessage,
            recipientType: recipientType || 'PENDING_ONLY',
            selectedEmails,
            triggeredByUserId: req.user.id,
            isAutomated: false
        });

        res.json(result);
    } catch (error) {
        console.error('Error sending manager reminders:', error);
        res.status(500).json({ message: error.message || 'Erro ao enviar lembretes aos gestores', error: error.message });
    }
};

const getSystemRecoveryStatusHandler = async (req, res) => {
    try {
        const systemRecoveryService = require('../services/systemRecoveryService');
        const status = await systemRecoveryService.getRecoveryStatus();
        res.json(status);
    } catch (error) {
        console.error('Error fetching system recovery status:', error);
        res.status(500).json({ message: 'Erro ao carregar status do monitor de recuperação', error: error.message });
    }
};

const sendSystemRecoveryTestNotificationHandler = async (req, res) => {
    try {
        const { customRecipient, customMessage, isTest, outageType } = req.body;
        const systemRecoveryService = require('../services/systemRecoveryService');
        
        const result = await systemRecoveryService.sendManualRecoveryNotification({
            isTest: isTest !== undefined ? isTest : true,
            customRecipient,
            customMessage,
            triggeredByUserId: req.user.id,
            outageType: outageType || 'POWER'
        });

        res.json(result);
    } catch (error) {
        console.error('Error sending system recovery notification:', error);
        res.status(500).json({ message: error.message || 'Erro ao enviar notificação de recuperação do sistema', error: error.message });
    }
};

const testNetworkConnectivityHandler = async (req, res) => {
    try {
        const systemRecoveryService = require('../services/systemRecoveryService');
        const [settingsRows] = await db.query('SELECT smtpHost FROM app_settings LIMIT 1');
        const smtpHost = settingsRows[0]?.smtpHost;
        const result = await systemRecoveryService.probeNetworkConnectivity(smtpHost);
        res.json(result);
    } catch (error) {
        console.error('Error probing network connectivity:', error);
        res.status(500).json({ message: 'Erro ao testar conectividade de rede', error: error.message });
    }
};

const getEmailQueueStatusHandler = async (req, res) => {
    try {
        const emailQueueService = require('../services/emailQueueService');
        const data = await emailQueueService.getQueueStatusAndItems();
        res.json(data);
    } catch (error) {
        console.error('Error fetching email queue status:', error);
        res.status(500).json({ message: 'Erro ao carregar fila de contingência de e-mails', error: error.message });
    }
};

const checkSmtpHealthHandler = async (req, res) => {
    try {
        const emailQueueService = require('../services/emailQueueService');
        const result = await emailQueueService.verifySmtpHealth();
        res.json(result);
    } catch (error) {
        console.error('Error checking SMTP health:', error);
        res.status(500).json({ message: 'Erro ao verificar saúde do provedor SMTP', error: error.message });
    }
};

const processEmailQueueHandler = async (req, res) => {
    try {
        const emailQueueService = require('../services/emailQueueService');
        const specificId = req.params.id ? Number(req.params.id) : null;
        const result = await emailQueueService.processQueue({
            force: true,
            specificId,
            triggeredByUserId: req.user.id
        });
        res.json(result);
    } catch (error) {
        console.error('Error processing email queue:', error);
        res.status(500).json({ message: 'Erro ao processar fila de e-mails', error: error.message });
    }
};

const deleteEmailQueueItemHandler = async (req, res) => {
    try {
        const emailQueueService = require('../services/emailQueueService');
        await emailQueueService.deleteQueueItem(req.params.id);
        res.json({ message: 'Item removido da fila de e-mails com sucesso.' });
    } catch (error) {
        console.error('Error deleting email queue item:', error);
        res.status(500).json({ message: 'Erro ao remover item da fila', error: error.message });
    }
};

const clearCompletedEmailQueueHandler = async (req, res) => {
    try {
        const emailQueueService = require('../services/emailQueueService');
        const removed = await emailQueueService.clearCompletedItems();
        res.json({ message: `${removed} registro(s) concluído(s) removido(s) do histórico da fila.`, removed });
    } catch (error) {
        console.error('Error clearing completed email queue items:', error);
        res.status(500).json({ message: 'Erro ao limpar histórico da fila de e-mails', error: error.message });
    }
};

const getHrIncompleteAlertStatusHandler = async (req, res) => {
    try {
        const hrIncompleteAlertScheduler = require('../services/hrIncompleteAlertScheduler');
        const status = await hrIncompleteAlertScheduler.getAutoAlertStatus();
        res.json(status);
    } catch (error) {
        console.error('Error fetching HR incomplete alert status:', error);
        res.status(500).json({ message: 'Erro ao carregar status do envio automático ao RH', error: error.message });
    }
};

const runHrIncompleteAlertNowHandler = async (req, res) => {
    try {
        const hrIncompleteAlertScheduler = require('../services/hrIncompleteAlertScheduler');
        const result = await hrIncompleteAlertScheduler.checkAndSendIncompleteScheduleAlerts({
            forceNow: true,
            triggeredByUserId: req.user?.id || null
        });
        res.json(result);
    } catch (error) {
        console.error('Error running HR incomplete alert check:', error);
        res.status(500).json({ message: error.message || 'Erro ao executar verificação automática para o RH', error: error.message });
    }
};

module.exports = { 
    getSettings, 
    saveSettings, 
    syncLdap, 
    testLdapConnection, 
    testSmtpConnection, 
    getPublicSettings, 
    sendReportPdfToHr,
    getManagerRemindersSummary: getManagerRemindersSummaryHandler,
    sendManagerRemindersNow: sendManagerRemindersNowHandler,
    getSystemRecoveryStatus: getSystemRecoveryStatusHandler,
    sendSystemRecoveryTestNotification: sendSystemRecoveryTestNotificationHandler,
    testNetworkConnectivity: testNetworkConnectivityHandler,
    getEmailQueueStatus: getEmailQueueStatusHandler,
    checkSmtpHealth: checkSmtpHealthHandler,
    processEmailQueue: processEmailQueueHandler,
    deleteEmailQueueItem: deleteEmailQueueItemHandler,
    clearCompletedEmailQueue: clearCompletedEmailQueueHandler,
    getHrIncompleteAlertStatus: getHrIncompleteAlertStatusHandler,
    runHrIncompleteAlertNow: runHrIncompleteAlertNowHandler
};