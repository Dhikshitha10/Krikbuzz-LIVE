const mongoose = require('mongoose');

const DELIVERY_TYPES = [
  'dot',
  'single',
  'double',
  'triple',
  'four',
  'six',
  'wide',
  'noball',
  'wicket',
  'bye',
  'legbye',
];

const EXTRA_TYPES = ['none', 'wide', 'noball', 'bye', 'legbye'];
const WICKET_KINDS = ['none', 'bowled', 'caught', 'lbw', 'run_out', 'stumped'];

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
    },
    innings: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    overNumber: {
      type: Number,
      required: true,
      min: 0,
    },
    ballNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    runsScored: {
      type: Number,
      default: 0,
      min: 0,
      max: 6,
    },
    extras: {
      type: {
        type: String,
        enum: EXTRA_TYPES,
        default: 'none',
      },
      runs: {
        type: Number,
        default: 0,
        min: 0,
        max: 6,
      },
    },
    totalRuns: {
      type: Number,
      required: true,
      min: 0,
    },
    isLegalDelivery: {
      type: Boolean,
      required: true,
    },
    deliveryType: {
      type: String,
      enum: DELIVERY_TYPES,
      required: true,
    },
    wicket: {
      isWicket: {
        type: Boolean,
        default: false,
      },
      kind: {
        type: String,
        enum: WICKET_KINDS,
        default: 'none',
      },
      playerOut: {
        type: String,
        default: null,
      },
    },
    batter: {
      type: String,
      required: true,
      trim: true,
    },
    nonStriker: {
      type: String,
      required: true,
      trim: true,
    },
    bowler: {
      type: String,
      required: true,
      trim: true,
    },
    commentaryStatus: {
      type: String,
      enum: ['none', 'pending', 'ready', 'failed'],
      default: 'none',
    },
    commentaryText: {
      type: String,
      default: '',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.matchId = ret.matchId.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.matchId = ret.matchId.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate sequence numbers per match and optimize replay queries
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, seq: 1 });
ballSchema.index({ matchId: 1, timestamp: -1 });

const Ball = mongoose.model('Ball', ballSchema);

module.exports = {
  Ball,
  DELIVERY_TYPES,
  EXTRA_TYPES,
  WICKET_KINDS,
};
