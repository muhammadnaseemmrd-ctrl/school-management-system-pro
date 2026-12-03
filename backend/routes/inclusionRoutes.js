const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const C = require('../controllers/inclusionController');

router.use(authenticate);

const staff = authorize('admin', 'teacher');
const admin = authorize('admin');

router.get('/meta', staff, C.meta);
router.get('/suggest', staff, C.suggest);

// Plans. A teacher sees what to do for the children they teach; the reason stays with the plan's own people.
router.get('/plans', staff, C.list);
router.get('/plans/:id', staff, C.get);
router.put('/plans', admin, C.upsert);
router.post('/plans/:id/:action(activate|review|close|draft)', admin, C.setState);
router.post('/plans/:id/goal', staff, C.goal);
router.post('/plans/:id/to-exams', admin, C.toExams);

// What the school itself can offer. Families see it only if the school publishes it.
router.get('/facilities', staff, C.facilities);
router.put('/facilities', admin, C.setFacilities);
router.get('/facilities/families', authorize('admin', 'teacher', 'parent', 'student'), C.forFamilies);

module.exports = router;
