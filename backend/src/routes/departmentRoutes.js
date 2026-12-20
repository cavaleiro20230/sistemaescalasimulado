const express = require('express');
const {
    getAllDepartments,
    createDepartment,
    updateDepartment,
    deleteDepartment
} = require('../controllers/departmentController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();

// Publicly available for any authenticated user, as it's needed for dropdowns
router.get('/', protect, getAllDepartments);

// Protected routes for admins to manage departments
router.post('/', protect, checkPermission('settings:manage:departments'), createDepartment);
router.put('/:id', protect, checkPermission('settings:manage:departments'), updateDepartment);
router.delete('/:id', protect, checkPermission('settings:manage:departments'), deleteDepartment);

module.exports = router;