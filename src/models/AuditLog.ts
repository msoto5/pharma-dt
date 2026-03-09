import mongoose, { Schema, Document } from 'mongoose';

export interface IAuditLog extends Document {
  productID: string;
  action: string;
  performedBy: string;
  organizationName: string;
  previousState: string;
  newState: string;
  payload: Record<string, unknown>;
  timestamp: Date;
  previousHash: string;
  currentHash: string;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    productID: { type: String, required: true, index: true },
    action: { type: String, required: true },
    performedBy: { type: String, required: true },
    organizationName: { type: String, required: true },
    previousState: { type: String, required: true },
    newState: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, required: true, default: Date.now },
    previousHash: { type: String, required: true },
    currentHash: { type: String, required: true, unique: true },
  },
  { timestamps: false }
);

// Compound index for provenance queries
auditLogSchema.index({ productID: 1, timestamp: 1 });

// M11 — Prevent race condition: only one entry per (productID, previousHash)
auditLogSchema.index({ productID: 1, previousHash: 1 }, { unique: true });

// M5 — strip __v from JSON
auditLogSchema.set('toJSON', {
  transform(_doc: any, ret: any) {
    delete ret.__v;
    return ret;
  },
});

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
