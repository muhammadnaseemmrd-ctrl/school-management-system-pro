const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const C = require('../controllers/libraryDriveController');

router.use(authenticate);

// The platform owner connects one Drive. Nobody else can see or change the connection.
router.get('/settings', authorize('superadmin'), C.settings);
router.post('/connect', authorize('superadmin'), C.connect);
router.post('/check', authorize('superadmin'), C.check);
router.post('/enabled', authorize('superadmin'), C.setEnabled);
router.post('/disconnect', authorize('superadmin'), C.disconnect);

// School administrators and teachers read it. The credential never reaches them.
router.get('/browse', authorize('admin', 'teacher', 'superadmin'), C.browse);
router.get('/file/:id/download', authorize('admin', 'teacher', 'superadmin'), C.download);

module.exports = router;
