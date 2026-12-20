const express = require('express');
const multer = require('multer');
const { 
    getInitialData,
    getPublicData,
    saveSchedule,
    addCollaborator,
    deleteCollaborator,
    publishSchedule,
    getScheduleHistory,
    getScheduleVersionData,
    generateScheduleWithAI,
    importScheduleFromPdf,
    requestScheduleApproval,
    processApprovalDecision,
    getLatestPublishedSchedule,
    saveComment, // Nova função
    getPeriodData,
    getPhase1AnalyticsData,
    getPhase2GovernanceData,
    getIncompleteSchedulesAudit,
    generateIncompleteScheduleNotification,
    sendIncompleteScheduleAlert
} = require('../controllers/scheduleController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Rota Pública (Acesso sem Token)
router.get('/schedule/public', getPublicData);

router.get('/data/initial', protect, getInitialData);
router.get('/data/period', protect, getPeriodData);
router.get('/reports/phase1-analytics', protect, getPhase1AnalyticsData);
router.get('/reports/phase2-governance', protect, getPhase2GovernanceData);
router.get('/reports/incomplete-schedules-audit', protect, getIncompleteSchedulesAudit);
router.post('/reports/incomplete-schedules/generate-notification', protect, generateIncompleteScheduleNotification);
router.post('/reports/incomplete-schedules/send-alert', protect, sendIncompleteScheduleAlert);
router.post('/schedule/save', protect, saveSchedule);
router.post('/schedule/comment', protect, saveComment); // Nova rota para persistência imediata
router.post('/collaborators', protect, addCollaborator);
router.delete('/collaborators/:id', protect, deleteCollaborator);
router.post('/schedule/publish', protect, checkPermission('schedule:publish'), publishSchedule);
router.get('/schedule/history', protect, getScheduleHistory);
router.get('/schedule/history/:id', protect, getScheduleVersionData);
router.post('/schedule/generate-with-ai', protect, checkPermission('schedule:generate:ai'), generateScheduleWithAI);
router.post('/schedule/import-pdf', protect, checkPermission('schedule:edit:own'), upload.single('pdfFile'), importScheduleFromPdf);
router.post('/schedule/request-approval', protect, checkPermission('schedule:request-approval'), requestScheduleApproval);
router.get('/schedule/approve/:token', processApprovalDecision); // Rota pública para o link mágico
router.get('/schedule/latest-published', protect, checkPermission('schedule:edit:own'), getLatestPublishedSchedule);


module.exports = router;