const express = require('express');
const { 
    testConnection, 
    syncCollaborators, 
    exportLayout, 
    getStatus, 
    sendTestAlertEmail, 
    triggerPermissionsCheck,
    getPermissionsSummary,
    togglePermissionAlerts
} = require('../controllers/totvsController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

const checkTotvsManage = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Não autorizado.' });
    if (
        req.user.is_super_admin || 
        (req.user.permissions && (
            req.user.permissions.includes('totvs:manage') || 
            req.user.permissions.includes('settings:manage:smtp') || 
            req.user.permissions.includes('users:manage')
        ))
    ) {
        return next();
    }
    return res.status(403).json({ message: 'Acesso negado: Apenas administradores e gestores TOTVS podem alterar as configurações de integração e alertas.' });
};

const checkTotvsSync = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Não autorizado.' });
    if (
        req.user.is_super_admin || 
        (req.user.permissions && (
            req.user.permissions.includes('totvs:sync') ||
            req.user.permissions.includes('totvs:manage') || 
            req.user.permissions.includes('settings:manage:smtp') ||
            req.user.permissions.includes('users:manage')
        ))
    ) {
        return next();
    }
    return res.status(403).json({ message: 'Acesso negado: Você não possui permissão para executar sincronizações do TOTVS RM.' });
};

router.get('/status', protect, checkTotvsSync, getStatus);
router.get('/permissions-summary', protect, checkTotvsSync, getPermissionsSummary);
router.post('/toggle-permission-alerts', protect, checkTotvsManage, togglePermissionAlerts);
router.post('/test-connection', protect, checkTotvsManage, testConnection);
router.post('/sync', protect, checkTotvsSync, syncCollaborators);
router.post('/export-layout', protect, checkTotvsSync, exportLayout);
router.post('/test-alert-email', protect, checkTotvsManage, sendTestAlertEmail);
router.post('/check-permissions', protect, checkTotvsManage, triggerPermissionsCheck);

module.exports = router;
