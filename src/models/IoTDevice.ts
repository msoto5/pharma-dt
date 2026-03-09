import mongoose, { Schema, Document } from 'mongoose';
import { DeviceType, DeviceStatus, KeyAlgorithm } from '../types';

export interface IIoTDevice extends Document {
  deviceID: string;
  deviceType: DeviceType;
  ownerOrg: string;
  status: DeviceStatus;
  calibrationDate: Date;
  publicKey: string;
  keyAlgorithm: KeyAlgorithm;
  registeredBy: string;
  metadata?: {
    model?: string;
    firmware?: string;
    location?: string;
  };
  sensorManifest?: Array<{
    sensorID: string;
    type: string;
    interface: string;
  }>;
  lastSeenAt?: Date;
  lastSequenceNumber: number;
  suspendedReason?: string;
  revokedReason?: string;
}

const iotDeviceSchema = new Schema<IIoTDevice>(
  {
    deviceID: { type: String, required: true, unique: true, index: true },
    deviceType: { type: String, enum: Object.values(DeviceType), required: true },
    ownerOrg: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: Object.values(DeviceStatus),
      required: true,
      default: DeviceStatus.REGISTERED,
    },
    calibrationDate: { type: Date, required: true },
    publicKey: { type: String, required: true },
    keyAlgorithm: {
      type: String,
      enum: Object.values(KeyAlgorithm),
      required: true,
      default: KeyAlgorithm.Ed25519,
    },
    registeredBy: { type: String, required: true },
    metadata: {
      type: new Schema(
        {
          model: { type: String },
          firmware: { type: String },
          location: { type: String },
        },
        { _id: false }
      ),
      default: undefined,
    },
    sensorManifest: {
      type: [new Schema(
        {
          sensorID: { type: String, required: true },
          type: { type: String, required: true },
          interface: { type: String, required: true },
        },
        { _id: false }
      )],
      default: undefined,
    },
    lastSeenAt: { type: Date },
    lastSequenceNumber: { type: Number, default: 0 },
    suspendedReason: { type: String },
    revokedReason: { type: String },
  },
  { timestamps: true }
);

// M5 — strip __v from JSON
iotDeviceSchema.set('toJSON', {
  transform(_doc: any, ret: any) {
    delete ret.__v;
    return ret;
  },
});

export const IoTDevice = mongoose.model<IIoTDevice>('IoTDevice', iotDeviceSchema);
