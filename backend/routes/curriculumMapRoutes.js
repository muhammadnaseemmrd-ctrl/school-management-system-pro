// Standards frameworks, outcomes and the maps between them (M03). Reading is open to staff;
// authoring a framework is an administrator's job, because it decides what everyone else tags to.
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/curriculumMapController');

router.use(authenticate);
const staff = authorize('admin', 'teacher');
const admin = authorize('admin');

router.get('/meta', staff, c.meta);
router.get('/frameworks', staff, c.frameworks);
router.post('/frameworks', admin, c.createFramework);
router.get('/frameworks/:id', staff, c.framework);
router.patch('/frameworks/:id', admin, c.updateFramework);
router.post('/frameworks/:id/publish', admin, c.publishFramework);
router.post('/frameworks/:id/revise', admin, c.reviseFramework);

router.get('/frameworks/:id/outcomes', staff, c.outcomes);
router.post('/frameworks/:id/outcomes', admin, c.createOutcome);
router.patch('/outcomes/:outcomeId', admin, c.updateOutcome);

router.get('/links', staff, c.links);
router.post('/links', staff, c.createLink);
router.delete('/links/:linkId', staff, c.removeLink);

router.get('/frameworks/:id/coverage', staff, c.coverage);
router.get('/frameworks/:id/prerequisites', staff, c.prerequisites);
router.get('/frameworks/:id/crosswalk', staff, c.crosswalk);
router.get('/frameworks/:id/audit', staff, c.audit);
router.get('/pacing', staff, c.pacing);

module.exports = router;
