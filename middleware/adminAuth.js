// middleware/adminAuth.js - Admin authentication middleware for MediTrust
import jwt from "jsonwebtoken";
import Admin from "../models/Admin.js";

// Admin authentication middleware that works with your existing JWT system
export const authenticateAdmin = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: "Access denied. No token provided."
            });
        }
        
        const token = authHeader.substring(7); // Remove 'Bearer ' prefix
        
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Access denied. Invalid token format."
            });
        }
        
        // Verify token using your existing JWT_SECRET
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Find admin and populate hospital info if needed
        const admin = await Admin.findById(decoded.userId || decoded.id)
            .populate('hospitalId', 'name address phone email')
            .select('-password');
            
        if (!admin || !admin.isActive) {
            return res.status(401).json({
                success: false,
                message: "Access denied. Admin account not found or inactive."
            });
        }
        
        // Check if account is locked
        if (admin.isLocked) {
            return res.status(423).json({
                success: false,
                message: "Account temporarily locked due to failed login attempts."
            });
        }
        
        // Update last activity
        admin.lastActivity = new Date();
        await admin.save();
        
        // Add admin info to request object
        req.admin = admin;
        req.user = admin; // For compatibility with your existing system
        
        next();
    } catch (error) {
        console.error('Admin authentication error:', error);
        
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                success: false,
                message: "Access denied. Invalid token."
            });
        }
        
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                message: "Access denied. Token expired."
            });
        }
        
        res.status(500).json({
            success: false,
            message: "Internal server error during authentication."
        });
    }
};

// Role-based authorization middleware
export const requireRole = (allowedRoles) => {
    return (req, res, next) => {
        if (!req.admin) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }
        
        // Convert single role to array
        const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
        
        if (!roles.includes(req.admin.role)) {
            return res.status(403).json({
                success: false,
                message: `Access denied. Required role: ${roles.join(' or ')}`
            });
        }
        
        next();
    };
};

// Permission-based authorization middleware
export const requirePermission = (module, action) => {
    return (req, res, next) => {
        if (!req.admin) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }
        
        if (!req.admin.hasPermission(module, action)) {
            return res.status(403).json({
                success: false,
                message: `Access denied. Required permission: ${action} on ${module}`
            });
        }
        
        next();
    };
};

// Hospital admin restriction middleware
export const restrictToHospital = (req, res, next) => {
    if (!req.admin) {
        return res.status(401).json({
            success: false,
            message: "Authentication required."
        });
    }
    
    // Super admin can access all hospitals
    if (req.admin.role === 'superadmin') {
        return next();
    }
    
    // Hospital admin can only access their hospital
    if (req.admin.role === 'hospital_admin') {
        const hospitalId = req.params.hospitalId || req.body.hospitalId || req.query.hospitalId;
        
        if (hospitalId && hospitalId !== req.admin.hospitalId?.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only manage your assigned hospital."
            });
        }
        
        // Add hospital filter to request for queries
        req.hospitalFilter = { hospitalId: req.admin.hospitalId };
    }
    
    next();
};

// Activity logging middleware
export const logActivity = (action, module) => {
    return async (req, res, next) => {
        if (req.admin) {
            try {
                // Log the activity (you can extend this to save to database)
                console.log(`🔍 Admin Activity: ${req.admin.name} performed ${action} on ${module} at ${new Date().toISOString()}`);
                
                // You can save this to admin activity log or separate audit log
                // await AdminActivity.create({
                //     adminId: req.admin._id,
                //     action,
                //     module,
                //     details: {
                //         method: req.method,
                //         url: req.originalUrl,
                //         ip: req.ip,
                //         userAgent: req.headers['user-agent']
                //     }
                // });
            } catch (error) {
                console.error('Activity logging error:', error);
                // Don't block the request if logging fails
            }
        }
        next();
    };
};

// Middleware to validate hospital admin access to specific resources
export const validateHospitalAccess = (resourceModel) => {
    return async (req, res, next) => {
        if (!req.admin) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }
        
        // Super admin has access to everything
        if (req.admin.role === 'superadmin') {
            return next();
        }
        
        // Hospital admin access validation
        if (req.admin.role === 'hospital_admin') {
            const resourceId = req.params.id;
            
            if (resourceId) {
                try {
                    // Dynamically import the model to avoid circular dependencies
                    const Model = (await import(`../models/${resourceModel}.js`)).default;
                    const resource = await Model.findById(resourceId);
                    
                    if (!resource) {
                        return res.status(404).json({
                            success: false,
                            message: `${resourceModel} not found.`
                        });
                    }
                    
                    // Check if resource belongs to admin's hospital
                    if (resource.hospitalId?.toString() !== req.admin.hospitalId?.toString()) {
                        return res.status(403).json({
                            success: false,
                            message: "Access denied. Resource does not belong to your hospital."
                        });
                    }
                } catch (error) {
                    console.error('Hospital access validation error:', error);
                    return res.status(500).json({
                        success: false,
                        message: "Error validating hospital access."
                    });
                }
            }
        }
        
        next();
    };
};