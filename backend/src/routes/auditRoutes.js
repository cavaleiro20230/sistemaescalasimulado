const express = require('express');
const { getAuditLogs, summarizeLogs } = require('../controllers/auditController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();

// Only users with 'audit:read:system' permission can access the audit logs
router.get('/', protect, checkPermission('audit:read:system'), getAuditLogs);

// Route for summarizing logs with AI
router.post('/summarize', protect, checkPermission('audit:read:system'), summarizeLogs);


module.exports = router;