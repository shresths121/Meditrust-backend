// models/Admin.js - Admin model extending existing User functionality
import mongoose from "mongoose";
import bcryptjs from "bcryptjs";

const adminSchema = new mongoose.Schema({
    // Personal Information
    name: {
        type: String,
        required: [true, "Admin name is required"],
        trim: true,
        maxlength: [100, "Name cannot exceed 100 characters"]
    },
    email: {
        type: String,
        required: [true, "Email is required"],
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email"]
    },
    password: {
        type: String,
        required: [true, "Password is required"],
        minlength: [6, "Password must be at least 6 characters long"]
    },
    phone: {
        type: String,
        trim: true,
        match: [/^[0-9]{10}$/, "Please provide a valid 10-digit phone number"]
    },
    
    // Admin Specific Fields
    role: {
        type: String,
        enum: ['superadmin', 'hospital_admin', 'admin'],
        default: 'admin',
        required: true
    },
    permissions: [{
        module: {
            type: String,
            enum: [
                'patients', 'doctors', 'hospitals', 'appointments', 
                'emergencies', 'reports', 'analytics', 'users', 'settings'
            ]
        },
        actions: [{
            type: String,
            enum: ['create', 'read', 'update', 'delete', 'export']
        }]
    }],
    
    // Hospital Association (for hospital admins)
    hospitalId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hospital',
        required: function() {
            return this.role === 'hospital_admin';
        }
    },
    
    // Profile Information
    profile: {
        avatar: String,
        department: String,
        designation: String,
        joiningDate: {
            type: Date,
            default: Date.now
        }
    },
    
    // Security & Access Control
    isActive: {
        type: Boolean,
        default: true
    },
    lastLogin: Date,
    loginAttempts: {
        type: Number,
        default: 0,
        max: 5
    },
    lockUntil: Date,
    
    // Activity Tracking
    lastActivity: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Indexes
adminSchema.index({ email: 1 }, { unique: true });
adminSchema.index({ role: 1 });
adminSchema.index({ hospitalId: 1 });

// Virtual for checking if account is locked
adminSchema.virtual('isLocked').get(function() {
    return !!(this.lockUntil && this.lockUntil > Date.now());
});

// Pre-save middleware for password hashing
adminSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return next();
    
    try {
        const salt = await bcryptjs.genSalt(12);
        this.password = await bcryptjs.hash(this.password, salt);
        next();
    } catch (error) {
        next(error);
    }
});

// Instance method to compare password
adminSchema.methods.comparePassword = async function(candidatePassword) {
    if (!candidatePassword) return false;
    return await bcryptjs.compare(candidatePassword, this.password);
};

// Instance method to check permissions
adminSchema.methods.hasPermission = function(module, action) {
    if (this.role === 'superadmin') return true;
    
    const modulePermission = this.permissions.find(p => p.module === module);
    return modulePermission && modulePermission.actions.includes(action);
};

// Static method for authentication
adminSchema.statics.authenticate = async function(email, password) {
    const admin = await this.findOne({ 
        email: email.toLowerCase(), 
        isActive: true 
    }).populate('hospitalId', 'name address');
    
    if (!admin || admin.isLocked) {
        throw new Error('Invalid credentials or account locked');
    }
    
    const isMatch = await admin.comparePassword(password);
    
    if (isMatch) {
        await admin.updateOne({
            $unset: { loginAttempts: 1, lockUntil: 1 },
            $set: { lastLogin: new Date(), lastActivity: new Date() }
        });
        return admin;
    } else {
        const updates = { $inc: { loginAttempts: 1 } };
        if (admin.loginAttempts + 1 >= 5) {
            updates.$set = { lockUntil: Date.now() + 2 * 60 * 60 * 1000 };
        }
        await admin.updateOne(updates);
        throw new Error('Invalid credentials');
    }
};

export default mongoose.model('Admin', adminSchema);