const express = require('express');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { getAdminOverview } = require('../controllers/adminController');

const router = express.Router();

router.use(authenticate);
router.use(authorizeRoles('admin'));

router.get('/overview', getAdminOverview);

module.exports = router;
