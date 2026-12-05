// The content library (M03). Everyone may read it, because learners and families are shown
// material too — what each of them actually sees is decided per item by the licence and the
// audience it was published to, in utils/content/repository.
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/contentController');

router.use(authenticate);
const staff = authorize('admin', 'teacher');
const admin = authorize('admin');

router.get('/meta', c.meta);
router.get('/', c.list);
router.get('/folders', c.folders);
router.get('/accessibility-queue', staff, c.accessibilityQueue);
router.get('/licence-review', staff, c.licenceReview);
router.post('/reclaim', admin, c.reclaim);
router.post('/recount', admin, c.recount);
router.post('/', staff, c.create);
router.get('/:id', c.get);
router.patch('/:id', staff, c.update);
router.post('/:id/revise', staff, c.revise);
router.get('/:id/download', c.download);

module.exports = router;
