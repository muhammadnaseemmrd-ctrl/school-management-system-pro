const mongoose = require('../lib/pgdoc');

const schoolSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'School name is required'],
      trim: true,
    },
    // The school's own name in Urdu. Shown wherever the name appears while the screen is in Urdu.
    nameUr: {
      type: String,
      default: '',
      trim: true,
    },
    // What kind of place this is. It decides which screens its staff see: a school has a nursery
    // and no registrar, a university the other way round.
    institutionType: {
      type: String,
      enum: ['school', 'college', 'university', 'academy', 'institute'],
      default: 'school',
    },
    code: {
      type: String,
      required: [true, 'School code is required'],
      unique: true,
      trim: true,
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    email: {
      type: String,
      required: [true, 'School email is required'],
      unique: true,
    },
    phone: {
      type: String,
      required: true,
    },
    address: {
      street: String,
      city: String,
      province: String,
      postalCode: String,
      country: String,
    },
    logo: {
      type: String,
      default: null,
    },
    website: String,
    motto: { type: String, default: '' },
    academicYear: { type: String, default: '' },
    // closed years, newest last; written by the year rollover (PRD E29)
    academicYearHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
    // Shown to parents/students on the fee screen so they know where to send money
    paymentInfo: {
      bankName: { type: String, default: '' },
      bankLogo: { type: String, default: '' },   // shown beside the bank details on a challan or invoice
      branch: { type: String, default: '' },
      accountTitle: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      iban: { type: String, default: '' },
      jazzcash: { type: String, default: '' },
      easypaisa: { type: String, default: '' },
      instructions: { type: String, default: '' },
    },
    // Bank details as they were, not as they are.
    //
    // A challan reissued in March must show the account the money was meant to go to in September,
    // or a parent pays into an account the school has closed and the receipt cannot be matched to
    // anything. So a change to paymentInfo files the old details here with the day the new ones
    // took effect, and a document resolves its bank details for its own issue date.
    paymentInfoHistory: {
      type: [new mongoose.Schema({
        effectiveFrom: { type: String, default: '' },   // YYYY-MM-DD, when THESE details started
        effectiveTo: { type: String, default: '' },     // the day the next ones took over
        bankName: { type: String, default: '' },
        bankLogo: { type: String, default: '' },
        branch: { type: String, default: '' },
        accountTitle: { type: String, default: '' },
        accountNumber: { type: String, default: '' },
        iban: { type: String, default: '' },
        changedByName: { type: String, default: '' },
        reason: { type: String, default: '' },
      }, { _id: false })],
      default: [],
    },
    // When the details now in paymentInfo took effect. Set when they are changed.
    paymentInfoFrom: { type: String, default: '' },
    // Offer the platform owner applied to this school
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', default: null },
    principalName: String,
    principalEmail: String,
    studentCount: {
      type: Number,
      default: 0,
    },
    teacherCount: {
      type: Number,
      default: 0,
    },
    classCount: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // IANA time zone used for period windows & "today" (e.g. Asia/Karachi)
    timezone: { type: String, default: () => process.env.DEFAULT_TIMEZONE || 'UTC' },
    // ── SaaS subscription fields ──
    // slug of a Plan managed by the Super Admin (see models/Plan.js)
    plan: {
      type: String,
      default: 'free',
      lowercase: true,
      trim: true,
    },
    // 0 = unlimited
    studentLimit: { type: Number, default: 100 },
    teacherLimit: { type: Number, default: 10 },
    subscriptionExpiresAt: { type: Date, default: null },
    suspendedReason: { type: String, default: '' },
    createdVia: { type: String, enum: ['self-signup', 'superadmin', 'seed', 'director'], default: 'self-signup' },
    // Partner agent who brought this school (E24). The percentage is frozen when the school is linked.
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', default: null },
    agentCommissionPercent: { type: Number, default: 0 },
    referredAt: { type: Date, default: null },
    referralSource: { type: String, enum: ['', 'link', 'code', 'superadmin'], default: '' },
    // Group of schools this one belongs to (E01). Grouping never shares data between schools.
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },
  },
  { timestamps: true }
);

// Query paths: owner list (newest, by plan / status), agent portal, expiry reminders
schoolSchema.index({ createdAt: -1 });
schoolSchema.index({ plan: 1, isActive: 1 });
schoolSchema.index({ agentId: 1, createdAt: -1 });
schoolSchema.index({ subscriptionExpiresAt: 1 });
schoolSchema.index({ organizationId: 1 });

module.exports = mongoose.model('School', schoolSchema);
