import mongoose, { Schema, Document } from 'mongoose';
import {
  State,
  Action,
  ViolationType,
  CustodyRecord,
  EnvironmentConstraints,
  TelemetryViolation,
  DigitalPassport,
} from '../types';

// ── Sub-schemas ──

export interface GeoLocation {
  lat: number;
  lng: number;
  label?: string;
}

const geoLocationSchema = new Schema<GeoLocation>(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    label: { type: String },
  },
  { _id: false }
);

const custodyRecordSchema = new Schema<CustodyRecord>(
  {
    ownerOrg: { type: String, required: true },
    timestamp: { type: Date, required: true, default: Date.now },
    action: { type: String, enum: Object.values(Action), required: true },
  },
  { _id: false }
);

const environmentConstraintsSchema = new Schema<EnvironmentConstraints>(
  {
    minTemp: { type: Number, required: true },
    maxTemp: { type: Number, required: true },
    minHumidity: { type: Number, required: true },
    maxHumidity: { type: Number, required: true },
  },
  { _id: false }
);

const telemetryViolationSchema = new Schema<TelemetryViolation>(
  {
    timestamp: { type: Date, required: true, default: Date.now },
    type: { type: String, enum: Object.values(ViolationType), required: true },
    value: { type: Number, required: true },
    recordedByDevice: { type: String, required: true },
  },
  { _id: false }
);

const digitalPassportSchema = new Schema<DigitalPassport>(
  {
    imageHash: { type: String },
    qualityCertHash: { type: String },
    rawTelemetryHash: { type: String },
    gmpCertificateHash: { type: String },
  },
  { _id: false }
);

// ── Main Document Interface ──

export interface IMedicinePack extends Document {
  productID: string;
  batchID: string;
  name: string;
  currentOwnerOrg: string;
  custodyChain: CustodyRecord[];
  location: GeoLocation | null;
  currentState: State;
  creationTimestamp: Date;
  expiryDate: Date;
  attachedDeviceIDs: string[];
  constraints: EnvironmentConstraints;
  violations: TelemetryViolation[];
  passport: DigitalPassport;
  destinationOrg?: string | null; // H10 — intended recipient org
}

// ── Schema ──

const medicinePackSchema = new Schema<IMedicinePack>(
  {
    productID: { type: String, required: true, unique: true, index: true },
    batchID: { type: String, required: true, index: true },
    name: { type: String, required: true },
    currentOwnerOrg: { type: String, required: true },
    custodyChain: { type: [custodyRecordSchema], default: [] },
    location: { type: geoLocationSchema, default: null },
    currentState: {
      type: String,
      enum: Object.values(State),
      required: true,
      default: State.MANUFACTURED,
    },
    creationTimestamp: { type: Date, required: true, default: Date.now },
    expiryDate: { type: Date, required: true },
    attachedDeviceIDs: { type: [String], default: [] },
    constraints: { type: environmentConstraintsSchema, required: true },
    violations: { type: [telemetryViolationSchema], default: [] },
    passport: { type: digitalPassportSchema, default: {} },
    destinationOrg: { type: String, default: null }, // H10 — intended recipient
  },
  { timestamps: true }
);

// M5 — strip __v from JSON
medicinePackSchema.set('toJSON', {
  transform(_doc: any, ret: any) {
    delete ret.__v;
    return ret;
  },
});

export const MedicinePack = mongoose.model<IMedicinePack>('MedicinePack', medicinePackSchema);
