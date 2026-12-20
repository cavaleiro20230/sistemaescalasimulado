const express = require('express');
const {
    getAllPermissions,
    getTotvsUsersPermissions,
    updateTotvsUserPermission,
    bulkUpdateTotvsPermissions
} = require('../controllers/permissionsController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();

// Get all permissions list
router.get('/', protect, checkPermission('users:manage'), getAllPermissions);

// TOTVS RM permissions management routes (SuperAdmin or users:manage)
router.get('/totvs-users', protect, getTotvsUsersPermissions);
router.put('/totvs-users/bulk', protect, checkPermission('users:manage'), bulkUpdateTotvsPermissions);
router.put('/totvs-users/:userId', protect, checkPermission('users:manage'), updateTotvsUserPermission);

module.exports = router;
