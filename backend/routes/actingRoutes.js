const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const C = require('../controllers/actingController');

router.use(authenticate);

// The tray belongs to the person whose account was used. Everything here is theirs to decide.
router.get('/changes', authorize('admin', 'teacher'), C.myTray);
router.post('/changes/decide-all', authorize('admin', 'teacher'), C.decideAll);
router.post('/changes/:id/approve', authorize('admin', 'teacher'), C.approve);
router.post('/changes/:id/reject', authorize('admin', 'teacher'), C.reject);

// Either side can end the session: the group office when they are finished, the account's owner whenever they like.
router.post('/stop', authorize('admin', 'teacher', 'director'), C.stop);
router.post('/stop/:id', authorize('admin', 'teacher', 'director'), C.stop);

module.exports = router;
