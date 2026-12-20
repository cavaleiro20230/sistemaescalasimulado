const express = require('express');
const {
    getAllUsers,
    createUser,
    updateUser,
    deleteUser,
    resetUserPassword
} = require('../controllers/userController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

const router = express.Router();

// All user management routes are protected and require the 'users:manage' permission
router.use(protect, checkPermission('users:manage'));

router.route('/')
    .get(getAllUsers)
    .post(createUser);

router.route('/:id')
    .put(updateUser)
    .delete(deleteUser);

router.post('/:id/reset-password', resetUserPassword);

module.exports = router;
