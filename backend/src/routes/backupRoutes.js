const express = require('express');
const multer = require('multer');
const { 
    createBackup, 
    restoreBackup,
    listServerBackups,
    downloadServerBackup,
    deleteServerBackup,
    runManualServerBackup,
    restoreFromServerFile,
    sendBackup,
    sendHRReportOnDemand,
    sendHRMonthlyReportEmail
} = require('../controllers/backupController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Backup para download imediato no navegador
router.post('/create', protect, checkPermission('system:backup'), createBackup);

// Execução de backup que salva o arquivo no disco do servidor
router.post('/run-server-side', protect, checkPermission('system:backup'), runManualServerBackup);

// Restauração a partir de upload
router.post('/restore', protect, checkPermission('system:restore'), upload.single('backupFile'), restoreBackup);

// Restauração a partir de arquivo no servidor
router.post('/restore-server-file', protect, checkPermission('system:restore'), restoreFromServerFile);

// Gerenciamento de arquivos existentes no servidor
router.get('/list-server-backups', protect, checkPermission('system:backup'), listServerBackups);
router.get('/download-server-backup/:filename', protect, checkPermission('system:backup'), downloadServerBackup);
router.delete('/delete-server-backup/:filename', protect, checkPermission('system:backup'), deleteServerBackup);

router.post('/email', protect, checkPermission('system_backup_email'), sendBackup);

router.post('/email-hr-report', protect, checkPermission('system:backup'), async (req, res) => {
    try {
        const { startDate, endDate } = req.body;
        if (!startDate || !endDate) {
            return res.status(400).json({ success: false, message: 'Datas de início e fim são obrigatórias.' });
        }
        await sendHRReportOnDemand(startDate, endDate, req.user.id);
        res.status(200).json({ success: true, message: 'Relatório do RH enviado com sucesso!' });
    } catch (error) {
        console.error('Error sending HR report on demand:', error);
        res.status(500).json({ success: false, message: 'Erro ao enviar relatório do RH.', error: error.message });
    }
});

router.post('/run-hr-monthly', protect, checkPermission('system:backup'), async (req, res) => {
    try {
        const result = await sendHRMonthlyReportEmail();
        if (result.success) {
            res.status(200).json({ success: true, message: 'Relatório mensal enviado com sucesso!' });
        } else {
            res.status(500).json({ success: false, message: result.message || 'Erro ao enviar relatório mensal.' });
        }
    } catch (error) {
        console.error('Error running HR monthly report manually:', error);
        res.status(500).json({ success: false, message: 'Erro ao processar relatório mensal.', error: error.message });
    }
});

const db = require('../config/db');

router.get('/debug-scheduler', protect, checkPermission('system:backup'), async (req, res) => {
    try {
        const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
        const [auditRows] = await db.query('SELECT * FROM audit_logs WHERE action_type = "HR_MONTHLY_REPORT_SENT" ORDER BY timestamp DESC LIMIT 5');
        
        const settings = settingsRows[0];
        const timezone = settings.timezone || 'America/Sao_Paulo';
        const now = new Date();
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            year: 'numeric', month: 'numeric', day: 'numeric',
            hour: 'numeric', minute: 'numeric', second: 'numeric',
            hour12: false
        });
        
        const parts = formatter.formatToParts(now);
        const dp = {};
        parts.forEach(p => dp[p.type] = p.value);
        
        res.json({
            settings,
            auditLogs: auditRows,
            serverTime: now.toISOString(),
            timezoneTime: dp,
            timezone
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
