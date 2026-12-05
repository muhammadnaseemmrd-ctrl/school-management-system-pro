// Tax, currency, authorisation limits and higher-education fees (M08). All of it an
// administrator's: it decides what a family is billed and who may release the school's money.
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/advFinanceController');

router.use(authenticate);
const admin = authorize('admin');

router.get('/meta', admin, c.meta);

router.get('/currencies', admin, c.currencies);
router.put('/currencies', admin, c.saveCurrency);
router.get('/rates', admin, c.rates);
router.post('/rates', admin, c.saveRate);
router.get('/convert', admin, c.convert);
router.get('/revaluation', admin, c.revaluation);
router.post('/realised', admin, c.realised);

router.get('/tax/regimes', admin, c.regimes);
router.post('/tax/regimes', admin, c.saveRegime);
router.patch('/tax/regimes/:id', admin, c.saveRegime);
router.get('/tax/exemptions', admin, c.exemptions);
router.post('/tax/exemptions', admin, c.saveExemption);
router.post('/tax/quote', admin, c.quote);
router.get('/tax/calendar', admin, c.calendar);

router.get('/withholding', admin, c.withholdings);
router.post('/withholding', admin, c.saveWithholding);
router.patch('/withholding/:id', admin, c.markWithholding);

router.get('/authorisation', admin, c.matrix);
router.post('/authorisation', admin, c.saveRule);
router.patch('/authorisation/:id', admin, c.saveRule);
router.get('/authorisation/check', admin, c.mayApprove);

router.get('/he/calendars', admin, c.calendars);
router.post('/he/calendars', admin, c.saveCalendar);
router.patch('/he/calendars/:id', admin, c.saveCalendar);
router.post('/he/calendars/:id/publish', admin, c.publishCalendar);
router.post('/he/refund-quote', admin, c.refundQuote);
router.get('/he/sponsors', admin, c.sponsors);
router.post('/he/sponsors', admin, c.saveSponsor);
router.patch('/he/sponsors/:id', admin, c.saveSponsor);
router.get('/he/awards', admin, c.awards);
router.post('/he/awards', admin, c.saveAward);
router.patch('/he/awards/:id', admin, c.saveAward);
router.post('/he/split/:studentId', admin, c.split);
router.get('/he/clearance/:studentId', admin, c.clearance);

module.exports = router;
