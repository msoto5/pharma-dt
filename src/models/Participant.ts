import mongoose, { Schema, Document } from 'mongoose';
import { Role, ParticipantStatus } from '../types';

export interface IParticipant extends Document {
  email: string;
  passwordHash: string;
  role: Role;
  organizationName: string;
  licenseNumber: string;
  status: ParticipantStatus; // C4 — registration approval
}

const participantSchema = new Schema<IParticipant>(
  {
    email: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true, select: false }, // H4 — never return by default
    role: { type: String, enum: Object.values(Role), required: true },
    organizationName: { type: String, required: true },
    licenseNumber: { type: String, required: true },
    status: {
      type: String,
      enum: Object.values(ParticipantStatus),
      required: true,
      default: ParticipantStatus.PENDING,
    },
  },
  { timestamps: true }
);

// M5 — strip __v and passwordHash from JSON
participantSchema.set('toJSON', {
  transform(_doc: any, ret: any) {
    delete ret.__v;
    delete ret.passwordHash;
    return ret;
  },
});

export const Participant = mongoose.model<IParticipant>('Participant', participantSchema);
