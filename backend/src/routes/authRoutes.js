const express = require('express');
const { loginUser, changeCurrentUserPassword, forgotPassword } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/login', loginUser);
router.post('/forgot-password', forgotPassword);
router.post('/change-password', protect, changeCurrentUserPassword);

module.exports = router;