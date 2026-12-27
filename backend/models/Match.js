const mongoose = require('mongoose');

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true, uppercase: true },
    squad: [{ type: String, trim: true }],
  },
  { _id: false }
);

const inningsStateSchema = new mongoose.Schema(
  {
    inningsNumber: { type: Number, enum: [1, 2], required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    battingOrder: [{ type: String }],
    bowlingOrder: [{ type: String }],
    striker: { type: String, default: '' },
    nonStriker: { type: String, default: '' },
    nextBatterIndex: { type: Number, default: 2 },
    currentBowler: { type: String, default: '' },
    nextBowlerIndex: { type: Number, default: 1 },
    legalBallsInOver: { type: Number, default: 0, min: 0, max: 5 },
    overNumber: { type: Number, default: 0, min: 0 },
    target: { type: Number, default: null },
    isCompleted: { type: Boolean, default: false },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Match title is required'],
      trim: true,
    },
    venue: {
      type: String,
      default: 'KRIKBUZZ National Stadium',
      trim: true,
    },
    format: {
      type: String,
      enum: ['T20', 'ODI'],
      default: 'T20',
    },
    maxOvers: {
      type: Number,
      default: 20,
      min: 1,
      max: 50,
    },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'innings_break', 'completed'],
      default: 'scheduled',
    },
    resultSummary: {
      type: String,
      default: '',
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
    simulatorRunning: {
      type: Boolean,
      default: false,
    },
    currentInnings: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    lastSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    teams: {
      teamA: { type: teamSchema, required: true },
      teamB: { type: teamSchema, required: true },
    },
    inningsState: [inningsStateSchema],
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

matchSchema.index({ status: 1, createdAt: -1 });
matchSchema.index({ isDemo: 1 });

const Match = mongoose.model('Match', matchSchema);

module.exports = Match;
