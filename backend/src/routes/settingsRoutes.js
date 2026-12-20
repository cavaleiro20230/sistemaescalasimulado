const express = require('express');
const { 
    getSettings, 
    saveSettings, 
    syncLdap, 
    testLdapConnection, 
    testSmtpConnection, 
    getPublicSettings, 
    sendReportPdfToHr,
    getManagerRemindersSummary,
    sendManagerRemindersNow,
    getSystemRecoveryStatus,
    sendSystemRecoveryTestNotification,
    testNetworkConnectivity,
    getEmailQueueStatus,
    checkSmtpHealth,
    processEmailQueue,
    deleteEmailQueueItem,
    clearCompletedEmailQueue,
    getHrIncompleteAlertStatus,
    runHrIncompleteAlertNow
} = require('../controllers/settingsController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();

const checkSettingsAccess = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Não autorizado.' });
    if (
        req.user.is_super_admin ||
        req.user.permissions.includes('settings:read') ||
        req.user.permissions.includes('settings:manage:smtp') ||
        req.user.permissions.includes('totvs:sync') ||
        req.user.permissions.includes('totvs:manage') ||
        req.user.permissions.includes('users:manage')
    ) {
        return next();
    }
    return res.status(403).json({ message: 'Acesso negado: Você não possui permissão para acessar as configurações.' });
};

const checkSuperAdmin = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Não autorizado.' });
    if (req.user.is_super_admin || req.user.isSuperAdmin || req.user.username === 'super.admin') {
        return next();
    }
    return res.status(403).json({
        message: 'Acesso negado: Apenas o SUPER_ADMIN pode visualizar, testar ou alterar as notificações de energia e rede.'
    });
};

router.get('/public', getPublicSettings);
router.get('/', protect, checkSettingsAccess, getSettings);
router.post('/save', protect, checkSettingsAccess, saveSettings); // More granular checks are inside the controller
router.post('/sync-ldap', protect, checkPermission('settings:sync:ldap'), syncLdap);
router.post('/test-ldap', protect, checkPermission('settings:manage:ldap'), testLdapConnection);
router.post('/test-smtp', protect, checkPermission('settings:manage:smtp'), testSmtpConnection);
router.post('/send-report-to-hr', protect, sendReportPdfToHr);

// Manager schedule deadlines & reminders
router.get('/manager-reminders/summary', protect, checkSettingsAccess, getManagerRemindersSummary);
router.post('/manager-reminders/send-now', protect, checkSettingsAccess, sendManagerRemindersNow);

// Automated post-shift HR incomplete schedule alerts
router.get('/hr-incomplete-alert/status', protect, getHrIncompleteAlertStatus);
router.post('/hr-incomplete-alert/run-now', protect, checkSettingsAccess, runHrIncompleteAlertNow);

// System recovery & outage alerts (restricted exclusively to SUPER_ADMIN)
router.get('/system-recovery/status', protect, checkSuperAdmin, getSystemRecoveryStatus);
router.post('/system-recovery/test-notification', protect, checkSuperAdmin, sendSystemRecoveryTestNotification);
router.get('/system-recovery/network-test', protect, checkSuperAdmin, testNetworkConnectivity);

// Email contingency queue (SMTP instability / Outlook 365 auto-retry)
router.get('/email-queue', protect, checkSettingsAccess, getEmailQueueStatus);
router.post('/email-queue/check-smtp', protect, checkSettingsAccess, checkSmtpHealth);
router.post('/email-queue/process', protect, checkSettingsAccess, processEmailQueue);
router.post('/email-queue/:id/retry', protect, checkSettingsAccess, processEmailQueue);
router.delete('/email-queue/:id', protect, checkSettingsAccess, deleteEmailQueueItem);
router.post('/email-queue/clear-completed', protect, checkSettingsAccess, clearCompletedEmailQueue);

module.exports = router;