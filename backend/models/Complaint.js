const mongoose = require('../lib/pgdoc');

const complaintSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: true,
    },
    raisedBy: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'raisedByModel',
      required: true,
    },
    raisedByModel: {
      // A parent can raise a grievance, so 'Parent' has to be one of these. Without it a parent's
      // grievance was stored as a Student with the parent's own id, which meant the notice telling
      // them it had been resolved was written for a student who does not exist, and nobody ever
      // read it.
      type: String,
      required: true,
      enum: ['User', 'Teacher', 'Student', 'Parent'],
      default: 'Student',
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      enum: ['Academic', 'Behavioral', 'Facilities', 'Other'],
      required: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Resolved'],
      default: 'Pending',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'assignedToModel',
    },
    assignedToModel: {
      type: String,
      enum: ['User', 'Teacher'],
      default: 'User',
    },
    resolution: String,
    resolvedDate: Date,
    attachments: [String],
    comments: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          refPath: 'comments.userModel',
        },
        userModel: {
          type: String,
          enum: ['User', 'Teacher', 'Student', 'Parent'],
          default: 'Student',
        },
        comment: String,
        createdAt: Date,
      },
    ],
  },
  { timestamps: true }
);

// Query paths (indexing is part of the schema, so every environment gets it)
complaintSchema.index({ schoolId: 1, status: 1, createdAt: -1 });
complaintSchema.index({ schoolId: 1, raisedBy: 1 });
complaintSchema.index({ schoolId: 1, assignedTo: 1 });

module.exports = mongoose.model('Complaint', complaintSchema);
