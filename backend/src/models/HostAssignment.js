import mongoose from 'mongoose';
const { Schema } = mongoose;

const ASSIGNMENT_STATUS = ['ASSIGNED', 'JOINED', 'COMPLETED', 'CANCELLED'];

const hostAssignmentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ASSIGNMENT_STATUS, default: 'ASSIGNED' },
    joinedAt: { type: Date },
    leftAt: { type: Date },
    notes: { type: String, default: '', maxlength: 2000 },
  },
  { timestamps: true },
);

hostAssignmentSchema.index({ bookingId: 1, hostId: 1 }, { unique: true });
hostAssignmentSchema.index({ hostId: 1, status: 1 });

export const HostAssignment = mongoose.model('HostAssignment', hostAssignmentSchema);
