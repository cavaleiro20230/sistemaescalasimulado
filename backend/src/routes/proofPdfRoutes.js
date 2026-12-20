const express = require('express');
const { listPdfs, downloadPdf, deletePdf, saveManualProof } = require('../controllers/proofPdfController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, checkPermission('schedule:read:own'), listPdfs);
router.get('/:id/download', protect, checkPermission('schedule:read:own'), downloadPdf);
router.delete('/:id', protect, checkPermission('schedule:proof:delete'), deletePdf);
router.post('/manual', protect, checkPermission('schedule:edit:own'), saveManualProof);

module.exports = router;