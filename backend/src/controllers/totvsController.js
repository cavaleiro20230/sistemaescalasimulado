const db = require('../config/db');
const totvsService = require('../services/totvsService');
const auditService = require('../services/auditService');
const emailService = require('../services/emailService');

const ensureTotvsColumns = async () => {
    try {
        const columnsToAdd = [
            { name: 'totvs_enabled', type: "TINYINT(1) DEFAULT 0" },
            { name: 'totvs_server_url', type: "VARCHAR(500) DEFAULT 'http://localhost:8051'" },
            { name: 'totvs_user', type: "VARCHAR(150) DEFAULT 'mestre'" },
            { name: 'totvs_pass', type: "VARCHAR(255) DEFAULT ''" },
            { name: 'totvs_cod_coligada', type: "INT DEFAULT 1" },
            { name: 'totvs_cod_filial', type: "INT DEFAULT 1" },
            { name: 'totvs_dataserver_func', type: "VARCHAR(100) DEFAULT 'FOPFUNCData'" },
            { name: 'totvs_dataserver_secao', type: "VARCHAR(100) DEFAULT 'PSECAOData'" },
            { name: 'totvs_auto_sync', type: "TINYINT(1) DEFAULT 0" },
            { name: 'totvs_sync_frequency', type: "VARCHAR(20) DEFAULT 'daily'" },
            { name: 'totvs_last_sync', type: "DATETIME DEFAULT NULL" },
            { name: 'totvs_alert_emails', type: "TEXT DEFAULT NULL" },
            { name: 'totvs_send_email_on_error', type: "TINYINT(1) DEFAULT 1" },
            { name: 'totvs_permission_alerts_enabled', type: "TINYINT(1) DEFAULT 0" },
            { name: 'totvs_last_email_alert', type: "DATETIME DEFAULT NULL" },
            { name: 'totvs_sync_scope', type: "VARCHAR(50) DEFAULT 'ONLY_REGISTERED'" },
            { name: 'totvs_sync_exclude_keywords', type: "VARCHAR(500) DEFAULT 'BOLSISTA, BOLSA, ESTAGIARIO, ESTAGIO, PROJETO, CONVENIO, AUTONOMO, TERCEIRIZADO, EXTERNO'" },
            { name: 'totvs_sync_allowed_departments', type: "TEXT DEFAULT NULL" },
            { name: 'totvs_sync_auto_create_collaborators', type: "TINYINT(1) DEFAULT 0" }
        ];

        for (const col of columnsToAdd) {
            const [rows] = await db.query(`SHOW COLUMNS FROM app_settings LIKE '${col.name}'`);
            if (rows.length === 0) {
                await db.query(`ALTER TABLE app_settings ADD COLUMN ${col.name} ${col.type}`);
                console.log(`[Auto-Repair] Column ${col.name} created in app_settings.`);
            }
        }
    } catch (err) {
        console.error('[Auto-Repair Error] Failed to verify TOTVS columns in app_settings:', err.message);
    }
};

const testConnection = async (req, res) => {
    try {
        const settings = req.body.settings || req.body;
        const result = await totvsService.testConnection(settings);
        if (req.user) {
            await auditService.logAction(
                req.user.id,
                'TOTVS_TEST_CONNECTION',
                `Teste de conexão com TOTVS RM: ${result.message}`
            );
        }
        res.json(result);
    } catch (error) {
        console.error('TOTVS Connection Test Error:', error);
        if (req.user) {
            await auditService.logAction(
                req.user.id,
                'TOTVS_TEST_CONNECTION_ERROR',
                `Falha no teste de conexão com TOTVS RM: ${error.message}`
            );
        }
        res.status(400).json({ message: error.message });
    }
};

const syncCollaborators = async (req, res) => {
    try {
        await ensureTotvsColumns();
        const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Configurações do sistema não encontradas.' });
        }
        const settings = rows[0];
        
        const result = await totvsService.syncCollaborators(settings);
        await auditService.logAction(
            req.user.id,
            'TOTVS_SYNC',
            `Sincronização TOTVS RM concluída. Adicionados: ${result.addedCount}, Atualizados: ${result.updatedCount}.`
        );
        res.json(result);
    } catch (error) {
        console.error('TOTVS Sync Error:', error);
        await auditService.logAction(
            req.user.id,
            'TOTVS_SYNC_ERROR',
            `Falha na sincronização com TOTVS RM: ${error.message}`
        );
        res.status(400).json({ message: error.message });
    }
};

const exportLayout = async (req, res) => {
    try {
        const { weekStartDate, department } = req.body;
        if (!weekStartDate) {
            return res.status(400).json({ message: 'Data de início da semana é obrigatória.' });
        }

        const layoutText = await totvsService.exportScheduleLayout(weekStartDate, department);
        
        await auditService.logAction(
            req.user.id,
            'TOTVS_EXPORT',
            `Exportação da escala no formato TOTVS RM Chronus para a semana ${weekStartDate} (${department || 'TODOS'}).`
        );

        res.json({
            success: true,
            filename: `Escala_TOTVS_RM_${weekStartDate}.txt`,
            content: layoutText
        });
    } catch (error) {
        console.error('TOTVS Export Error:', error);
        res.status(500).json({ message: 'Erro ao gerar arquivo de exportação para TOTVS RM.', error: error.message });
    }
};

const getStatus = async (req, res) => {
    try {
        await ensureTotvsColumns();
        const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        if (rows.length === 0) {
            return res.json({ totvs_enabled: false, isOnline: false, statusText: 'Desativado' });
        }
        const settings = rows[0];
        const isEnabled = !!settings.totvs_enabled;

        let isOnline = false;
        let statusMessage = isEnabled ? 'Integração ativa' : 'Integração desativada';
        let alertMessage = null;

        if (isEnabled) {
            try {
                const testRes = await totvsService.testConnection(settings);
                isOnline = true;
                statusMessage = testRes.message || 'Integração TOTVS RM Online';
            } catch (err) {
                isOnline = false;
                statusMessage = 'Integração TOTVS RM Off-line';
                alertMessage = `Atenção: A integração com o ERP TOTVS RM está off-line! (${err.message}). Por favor, verifique a conexão com o servidor ou as credenciais em Configurações.`;
            }
        }

        res.json({
            totvs_enabled: isEnabled,
            isOnline,
            statusText: isEnabled ? (isOnline ? 'Online' : 'Off-line') : 'Desativado',
            statusMessage,
            alertMessage,
            totvs_server_url: settings.totvs_server_url || 'http://localhost:8051',
            totvs_user: settings.totvs_user || 'mestre',
            totvs_cod_coligada: settings.totvs_cod_coligada || 1,
            totvs_cod_filial: settings.totvs_cod_filial || 1,
            totvs_dataserver_func: settings.totvs_dataserver_func || 'FOPFUNCData',
            totvs_dataserver_secao: settings.totvs_dataserver_secao || 'PSECAOData',
            totvs_auto_sync: settings.totvs_auto_sync || false,
            totvs_sync_frequency: settings.totvs_sync_frequency || 'daily',
            totvs_last_sync: settings.totvs_last_sync || null
        });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao buscar status do TOTVS RM.', error: error.message });
    }
};

const sendTestAlertEmail = async (req, res) => {
    try {
        await ensureTotvsColumns();
        const { recipientEmails } = req.body;
        const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        const settings = rows[0] || {};
        
        const emailsToSend = recipientEmails || settings.totvs_alert_emails || process.env.ADMIN_EMAIL;
        if (!emailsToSend) {
            return res.status(400).json({ message: 'Nenhum e-mail especificado para receber o teste de alerta.' });
        }

        const emailList = emailsToSend.split(',').map(e => e.trim()).filter(Boolean);
        if (emailList.length === 0) {
            return res.status(400).json({ message: 'Por favor, informe ao menos um e-mail válido.' });
        }

        await emailService.sendTotvsErrorAlertEmail(
            emailList,
            'Este é um E-MAIL DE TESTE DE NOTIFICAÇÃO disparado manualmente pelo Administrador no Painel de Configurações para verificar a comunicação de alertas de falha no ERP TOTVS RM.',
            settings.totvs_server_url || 'http://localhost:8051'
        );

        await auditService.logAction(
            req.user.id,
            'TOTVS_TEST_ALERT_EMAIL',
            `E-mail de teste de alerta enviado com sucesso para: ${emailList.join(', ')}`
        );

        res.json({
            success: true,
            message: `E-mail de teste de alerta enviado com sucesso para ${emailList.join(', ')}!`
        });
    } catch (error) {
        console.error('TOTVS Send Test Email Error:', error);
        res.status(500).json({ message: `Falha ao enviar e-mail de teste: ${error.message}` });
    }
};

const { checkTotvsPermissionsAndNotify, getTotvsPermissionsPendingList } = require('../services/totvsPermissionScheduler');

const getPermissionsSummary = async (req, res) => {
    try {
        await ensureTotvsColumns();
        const [rows] = await db.query('SELECT totvs_enabled, totvs_permission_alerts_enabled, totvs_alert_emails, hrEmail FROM app_settings LIMIT 1');
        const settings = rows[0] || {};
        
        const pendingResult = await getTotvsPermissionsPendingList();
        
        const [lastLog] = await db.query(
            'SELECT timestamp, details FROM audit_logs WHERE action_type = "TOTVS_PERMISSIONS_ALERT_SENT" ORDER BY id DESC LIMIT 1'
        );

        res.json({
            totvs_enabled: !!settings.totvs_enabled,
            totvs_permission_alerts_enabled: !!settings.totvs_permission_alerts_enabled,
            pendingCount: (pendingResult.pendingList || []).length,
            pendingList: pendingResult.pendingList || [],
            lastAlertSent: lastLog[0] ? lastLog[0].timestamp : null,
            lastAlertDetails: lastLog[0] ? lastLog[0].details : null
        });
    } catch (error) {
        console.error('Error fetching permissions summary:', error);
        res.status(500).json({ message: 'Erro ao buscar resumo de pendências do TOTVS.', error: error.message });
    }
};

const togglePermissionAlerts = async (req, res) => {
    try {
        await ensureTotvsColumns();
        const { enabled } = req.body;
        const newState = enabled !== undefined ? (enabled ? 1 : 0) : 1;

        await db.query('UPDATE app_settings SET totvs_permission_alerts_enabled = ? WHERE id = 1', [newState]);

        await auditService.logAction(
            req.user.id,
            'SETTINGS_UPDATE',
            `${newState ? 'ATIVOU' : 'DESATIVOU'} o envio de notificações diárias de pendências de acesso/permissão ao TOTVS RM.`
        );

        const pendingResult = await getTotvsPermissionsPendingList();

        res.json({
            success: true,
            totvs_permission_alerts_enabled: !!newState,
            pendingCount: (pendingResult.pendingList || []).length,
            message: newState 
                ? 'Notificações de pendências de acesso ao TOTVS RM ATIVADAS com sucesso (verificação diária às 09:00).'
                : 'Notificações de pendências de acesso ao TOTVS RM DESATIVADAS com sucesso.'
        });
    } catch (error) {
        console.error('Error toggling TOTVS permission alerts:', error);
        res.status(500).json({ message: 'Erro ao alterar configuração de alertas de pendências.', error: error.message });
    }
};

const triggerPermissionsCheck = async (req, res) => {
    try {
        const { forceSend } = req.body || {};
        const result = await checkTotvsPermissionsAndNotify(!!forceSend);
        await auditService.logAction(
            req.user.id,
            'TOTVS_TRIGGER_PERMISSIONS_CHECK',
            `Executou checagem manual de pendências de permissões TOTVS RM${forceSend ? ' com envio forçado de e-mail' : ''}.`
        );
        res.json({
            success: true,
            message: 'Verificação de permissões do TOTVS RM executada com sucesso.',
            data: result
        });
    } catch (error) {
        console.error('TOTVS Permissions Check Error:', error);
        res.status(500).json({ message: `Falha ao verificar permissões: ${error.message}` });
    }
};

module.exports = {
    testConnection,
    syncCollaborators,
    exportLayout,
    getStatus,
    sendTestAlertEmail,
    triggerPermissionsCheck,
    getPermissionsSummary,
    togglePermissionAlerts
};
