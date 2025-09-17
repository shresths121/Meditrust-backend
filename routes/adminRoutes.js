// routes/adminRoutes.js - Admin authentication and management routes
import express from "express";
import jwt from "jsonwebtoken";
import Admin from "../models/Admin.js";
import { authenticateAdmin, requireRole, logActivity } from "../middleware/adminAuth.js";

const router = express.Router();

// 🔐 Admin Authentication Routes

// Admin Login - Integrates with your existing JWT system
router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;
        
        // Validate input
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }
        
        // Authenticate admin using the static method
        const admin = await Admin.authenticate(email, password);
        
        // Generate JWT token using your existing secret
        const token = jwt.sign(
            {
                userId: admin._id,
                id: admin._id, // For compatibility
                role: admin.role,
                name: admin.name,
                email: admin.email,
                isAdmin: true // Flag to identify admin tokens
            },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );
        
        // Send response (compatible with your frontend)
        res.status(200).json({
            success: true,
            message: "Admin login successful",
            token,
            admin: {
                id: admin._id,
                name: admin.name,
                email: admin.email,
                role: admin.role,
                hospitalId: admin.hospitalId,
                hospital: admin.hospitalId ? {
                    id: admin.hospitalId._id,
                    name: admin.hospitalId.name,
                    address: admin.hospitalId.address
                } : null,
                permissions: admin.permissions,
                profile: admin.profile,
                lastLogin: admin.lastLogin
            }
        });
        
        // Emit socket event if io is available (integrates with your Socket.IO)
        const io = req.app.get('io');
        if (io) {
            io.emit('admin_login', {
                adminId: admin._id,
                adminName: admin.name,
                role: admin.role,
                timestamp: new Date()
            });
        }
        
    } catch (error) {
        console.error("Admin login error:", error);
        
        res.status(401).json({
            success: false,
            message: error.message || "Login failed"
        });
    }
});

// Create Admin (Super Admin only)
router.post("/create", 
    authenticateAdmin,
    requireRole(['superadmin']),
    logActivity('create', 'admin'),
    async (req, res) => {
        try {
            const { name, email, password, phone, role, hospitalId, permissions } = req.body;
            
            // Validate required fields
            if (!name || !email || !password) {
                return res.status(400).json({
                    success: false,
                    message: "Name, email, and password are required"
                });
            }
            
            // Check if admin already exists
            const existingAdmin = await Admin.findOne({ 
                email: email.toLowerCase() 
            });
            
            if (existingAdmin) {
                return res.status(409).json({
                    success: false,
                    message: "Admin with this email already exists"
                });
            }
            
            // Create new admin
            const adminData = {
                name: name.trim(),
                email: email.toLowerCase().trim(),
                password,
                phone,
                role: role || 'admin',
                permissions: permissions || []
            };
            
            // Add hospital for hospital admin
            if (role === 'hospital_admin' && hospitalId) {
                adminData.hospitalId = hospitalId;
            }
            
            const newAdmin = new Admin(adminData);
            await newAdmin.save();
            
            // Populate hospital info for response
            await newAdmin.populate('hospitalId', 'name address');
            
            // Remove password from response
            const adminResponse = newAdmin.toObject();
            delete adminResponse.password;
            
            res.status(201).json({
                success: true,
                message: "Admin created successfully",
                admin: adminResponse
            });
            
            // Emit socket event
            const io = req.app.get('io');
            if (io) {
                io.emit('admin_created', {
                    adminId: newAdmin._id,
                    adminName: newAdmin.name,
                    createdBy: req.admin.name,
                    timestamp: new Date()
                });
            }
            
        } catch (error) {
            console.error("Create admin error:", error);
            
            if (error.name === 'ValidationError') {
                const messages = Object.values(error.errors).map(err => err.message);
                return res.status(400).json({
                    success: false,
                    message: "Validation failed",
                    errors: messages
                });
            }
            
            res.status(500).json({
                success: false,
                message: "Failed to create admin"
            });
        }
    }
);

// Get Current Admin Profile
router.get("/profile", authenticateAdmin, async (req, res) => {
    try {
        const admin = await Admin.findById(req.admin._id)
            .populate('hospitalId', 'name address phone email')
            .select('-password -loginAttempts -lockUntil');
            
        if (!admin) {
            return res.status(404).json({
                success: false,
                message: "Admin profile not found"
            });
        }
        
        res.status(200).json({
            success: true,
            admin
        });
    } catch (error) {
        console.error("Get admin profile error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch admin profile"
        });
    }
});

// Update Admin Profile
router.patch("/profile", 
    authenticateAdmin,
    logActivity('update', 'profile'),
    async (req, res) => {
        try {
            const { name, phone, profile } = req.body;
            const updateData = {};
            
            if (name) updateData.name = name.trim();
            if (phone) updateData.phone = phone.trim();
            if (profile) updateData.profile = { ...req.admin.profile, ...profile };
            
            const updatedAdmin = await Admin.findByIdAndUpdate(
                req.admin._id,
                updateData,
                { new: true, runValidators: true }
            ).populate('hospitalId', 'name address').select('-password');
            
            res.status(200).json({
                success: true,
                message: "Profile updated successfully",
                admin: updatedAdmin
            });
            
        } catch (error) {
            console.error("Update profile error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to update profile"
            });
        }
    }
);

// Get All Admins (Super Admin only)
router.get("/list",
    authenticateAdmin,
    requireRole(['superadmin']),
    async (req, res) => {
        try {
            const { 
                page = 1, 
                limit = 10, 
                role, 
                hospital, 
                search,
                active 
            } = req.query;
            
            const skip = (parseInt(page) - 1) * parseInt(limit);
            const filter = {};
            
            // Apply filters
            if (role) filter.role = role;
            if (hospital) filter.hospitalId = hospital;
            if (active !== undefined) filter.isActive = active === 'true';
            
            if (search) {
                filter.$or = [
                    { name: { $regex: search, $options: 'i' } },
                    { email: { $regex: search, $options: 'i' } }
                ];
            }
            
            const [admins, totalCount] = await Promise.all([
                Admin.find(filter)
                    .populate('hospitalId', 'name address')
                    .select('-password -loginAttempts -lockUntil')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(parseInt(limit)),
                Admin.countDocuments(filter)
            ]);
            
            res.status(200).json({
                success: true,
                admins,
                pagination: {
                    current: parseInt(page),
                    pages: Math.ceil(totalCount / parseInt(limit)),
                    total: totalCount,
                    hasNext: skip + admins.length < totalCount,
                    hasPrev: parseInt(page) > 1
                }
            });
            
        } catch (error) {
            console.error("Get admins list error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch admins list"
            });
        }
    }
);

// Toggle Admin Status
router.patch("/:id/toggle-status",
    authenticateAdmin,
    requireRole(['superadmin']),
    logActivity('update', 'admin_status'),
    async (req, res) => {
        try {
            const { id } = req.params;
            
            const admin = await Admin.findById(id);
            if (!admin) {
                return res.status(404).json({
                    success: false,
                    message: "Admin not found"
                });
            }
            
            // Prevent deactivating yourself
            if (admin._id.toString() === req.admin._id.toString()) {
                return res.status(400).json({
                    success: false,
                    message: "Cannot deactivate your own account"
                });
            }
            
            admin.isActive = !admin.isActive;
            await admin.save();
            
            res.status(200).json({
                success: true,
                message: `Admin account ${admin.isActive ? 'activated' : 'deactivated'} successfully`,
                admin: {
                    id: admin._id,
                    name: admin.name,
                    email: admin.email,
                    isActive: admin.isActive
                }
            });
            
            // Emit socket event
            const io = req.app.get('io');
            if (io) {
                io.emit('admin_status_changed', {
                    adminId: admin._id,
                    isActive: admin.isActive,
                    changedBy: req.admin.name,
                    timestamp: new Date()
                });
            }
            
        } catch (error) {
            console.error("Toggle admin status error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to update admin status"
            });
        }
    }
);

// Change Password
router.patch("/change-password",
    authenticateAdmin,
    logActivity('update', 'password'),
    async (req, res) => {
        try {
            const { currentPassword, newPassword } = req.body;
            
            if (!currentPassword || !newPassword) {
                return res.status(400).json({
                    success: false,
                    message: "Current password and new password are required"
                });
            }
            
            if (newPassword.length < 6) {
                return res.status(400).json({
                    success: false,
                    message: "New password must be at least 6 characters long"
                });
            }
            
            const admin = await Admin.findById(req.admin._id);
            
            // Verify current password
            const isCurrentPasswordValid = await admin.comparePassword(currentPassword);
            if (!isCurrentPasswordValid) {
                return res.status(400).json({
                    success: false,
                    message: "Current password is incorrect"
                });
            }
            
            // Update password
            admin.password = newPassword;
            await admin.save();
            
            res.status(200).json({
                success: true,
                message: "Password changed successfully"
            });
            
        } catch (error) {
            console.error("Change password error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to change password"
            });
        }
    }
);

// Admin Logout (for activity tracking)
router.post("/logout", 
    authenticateAdmin,
    logActivity('logout', 'auth'),
    (req, res) => {
        try {
            // In JWT, logout is mainly handled client-side by removing token
            // But we can log this activity
            
            res.status(200).json({
                success: true,
                message: "Logout successful. Please remove token from client."
            });
            
            // Emit socket event
            const io = req.app.get('io');
            if (io) {
                io.emit('admin_logout', {
                    adminId: req.admin._id,
                    adminName: req.admin.name,
                    timestamp: new Date()
                });
            }
            
        } catch (error) {
            console.error("Admin logout error:", error);
            res.status(500).json({
                success: false,
                message: "Logout failed"
            });
        }
    }
);

export default router;