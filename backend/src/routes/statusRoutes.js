const express = require('express');
const {
    getAllStatuses,
    createStatus,
    updateStatus,
    deleteStatus
} = require('../controllers/statusController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();

// Publicly available for any authenticated user, as it's needed to render the schedule
router.get('/', protect, getAllStatuses);

// Protected routes for admins
router.post('/', protect, checkPermission('settings:manage:statuses'), createStatus);
router.put('/:id', protect, checkPermission('settings:manage:statuses'), updateStatus);
router.delete('/:id', protect, checkPermission('settings:manage:statuses'), deleteStatus);

module.exports = router;
