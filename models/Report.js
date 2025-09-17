import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    filename: {
        type: String,
        required: true
    },
    originalName: {
        type: String,
        required: true
    },
    filepath: {
        type: String,
        required: true
    },
    fileSize: {
        type: Number,
        required: true
    },
    fileType: {
        type: String,
        required: true
    },
    uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        refPath: 'uploaderModel'
    },
    uploaderModel: {
        type: String,
        required: true,
        enum: ['Patient', 'Doctor', 'Hospital']
    },
    sharedWith: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        refPath: 'sharedWithModel'
    },
    sharedWithModel: {
        type: String,
        required: true,
        enum: ['Patient', 'Doctor', 'Hospital']
    },
    description: {
        type: String,
        default: '',
        trim: true
    },
    reportType: {
        type: String,
        enum: ['lab_report', 'prescription', 'medical_record', 'imaging', 'discharge_summary', 'other'],
        default: 'other'
    },
    uploadDate: {
        type: Date,
        default: Date.now
    },
    isRead: {
        type: Boolean,
        default: false
    },
    readAt: {
        type: Date
    },
    tags: [{
        type: String,
        trim: true
    }],
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Indexes for better performance
reportSchema.index({ uploadedBy: 1, uploaderModel: 1 });
reportSchema.index({ sharedWith: 1, sharedWithModel: 1 });
reportSchema.index({ uploadDate: -1 });
reportSchema.index({ isRead: 1 });

export default mongoose.model('Report', reportSchema);
