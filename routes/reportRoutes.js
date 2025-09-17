import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import Report from '../models/Report.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get __dirname in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Multer configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, '..', 'uploads', 'reports');
        
        // Create directory if it doesn't exist
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Generate unique filename with timestamp
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const fileExtension = path.extname(file.originalname);
        const sanitizedOriginalName = file.originalname
            .replace(/[^a-zA-Z0-9.-]/g, '_')
            .substring(0, 50);
        
        cb(null, `report_${uniqueSuffix}_${sanitizedOriginalName}`);
    }
});

// File filter for security
const fileFilter = (req, file, cb) => {
    // Allow specific file types for medical reports
    const allowedMimeTypes = [
        'application/pdf',
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/gif',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain'
    ];
    
    const allowedExtensions = /\.(pdf|jpe?g|png|gif|docx?|txt)$/i;
    
    if (allowedMimeTypes.includes(file.mimetype) && 
        allowedExtensions.test(file.originalname)) {
        cb(null, true);
    } else {
        cb(new Error('Only PDF, JPG, JPEG, PNG, GIF, DOC, DOCX, and TXT files are allowed'), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 25 * 1024 * 1024 // 25MB limit
    }
});

// Error handling middleware for multer
const handleMulterError = (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                error: 'File size too large. Maximum size is 25MB'
            });
        }
    }
    
    if (err.message.includes('files are allowed')) {
        return res.status(400).json({
            success: false,
            error: err.message
        });
    }
    
    next(err);
};

// 📤 Upload report
router.post('/upload', authenticateToken, upload.single('report'), handleMulterError, async (req, res) => {
    try {
        const { title, description, sharedWith, sharedWithModel, reportType, tags } = req.body;
        const file = req.file;
        
        if (!file) {
            return res.status(400).json({
                success: false,
                error: 'No file uploaded'
            });
        }
        
        if (!title || !sharedWith || !sharedWithModel) {
            // Clean up uploaded file if validation fails
            if (fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
            }
            return res.status(400).json({
                success: false,
                error: 'Title, sharedWith, and sharedWithModel are required'
            });
        }
        
        // Determine uploader model based on user role
        let uploaderModel;
        switch (req.user.role?.toLowerCase()) {
            case 'doctor':
                uploaderModel = 'Doctor';
                break;
            case 'patient':
                uploaderModel = 'Patient';
                break;
            case 'hospital':
                uploaderModel = 'Hospital';
                break;
            default:
                uploaderModel = 'Patient'; // Default fallback
        }
        
        // Parse tags if provided
        let parsedTags = [];
        if (tags) {
            try {
                parsedTags = typeof tags === 'string' ? JSON.parse(tags) : tags;
            } catch (e) {
                parsedTags = typeof tags === 'string' ? tags.split(',').map(tag => tag.trim()) : [];
            }
        }
        
        // Create new report
        const newReport = new Report({
            title: title.trim(),
            filename: file.filename,
            originalName: file.originalname,
            filepath: file.path,
            fileSize: file.size,
            fileType: file.mimetype,
            uploadedBy: req.user.userId || req.user.id,
            uploaderModel: uploaderModel,
            sharedWith: sharedWith,
            sharedWithModel: sharedWithModel,
            description: description?.trim() || '',
            reportType: reportType || 'other',
            tags: parsedTags
        });
        
        const savedReport = await newReport.save();
        
        // Populate the saved report for response
        await savedReport.populate('uploadedBy', 'name email');
        await savedReport.populate('sharedWith', 'name email');
        
        // Emit real-time notification
        const io = req.app.get('io');
        if (io) {
            const notificationData = {
                type: 'new_report',
                reportId: savedReport._id,
                title: savedReport.title,
                uploadedBy: savedReport.uploadedBy.name,
                uploaderRole: uploaderModel,
                uploadDate: savedReport.uploadDate,
                reportType: savedReport.reportType,
                message: `New ${savedReport.reportType.replace('_', ' ')} "${savedReport.title}" has been shared with you`
            };
            
            io.to(`user_${sharedWith}`).emit('new_report', notificationData);
            console.log(`📤 Real-time notification sent to user_${sharedWith}`);
        }
        
        res.status(201).json({
            success: true,
            message: 'Report uploaded successfully',
            report: {
                _id: savedReport._id,
                title: savedReport.title,
                originalName: savedReport.originalName,
                fileSize: savedReport.fileSize,
                fileType: savedReport.fileType,
                uploadDate: savedReport.uploadDate,
                reportType: savedReport.reportType,
                uploadedBy: savedReport.uploadedBy,
                sharedWith: savedReport.sharedWith,
                description: savedReport.description,
                tags: savedReport.tags
            }
        });
        
    } catch (error) {
        console.error('❌ Upload error:', error);
        
        // Clean up uploaded file if database save failed
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        
        res.status(500).json({
            success: false,
            error: 'Server error during upload',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// 📥 Get reports for current user
router.get('/my-reports', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        const userRole = req.user.role?.toLowerCase() === 'doctor' ? 'Doctor' : 
                        req.user.role?.toLowerCase() === 'hospital' ? 'Hospital' : 'Patient';
        
        const { page = 1, limit = 10, type, search, unreadOnly } = req.query;
        
        // Build query
        const query = {
            $or: [
                { uploadedBy: userId, uploaderModel: userRole },
                { sharedWith: userId, sharedWithModel: userRole }
            ],
            isActive: true
        };
        
        // Add filters
        if (type && type !== 'all') {
            query.reportType = type;
        }
        
        if (search) {
            query.$and = query.$and || [];
            query.$and.push({
                $or: [
                    { title: { $regex: search, $options: 'i' } },
                    { description: { $regex: search, $options: 'i' } },
                    { tags: { $in: [new RegExp(search, 'i')] } }
                ]
            });
        }
        
        if (unreadOnly === 'true') {
            query.isRead = false;
            query.sharedWith = userId; // Only unread reports shared with user
        }
        
        // Execute query with pagination
        const reports = await Report.find(query)
            .populate('uploadedBy', 'name email role')
            .populate('sharedWith', 'name email role')
            .sort({ uploadDate: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit)
            .exec();
        
        // Get total count for pagination
        const total = await Report.countDocuments(query);
        
        res.json({
            success: true,
            reports: reports,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(total / limit),
                totalReports: total,
                hasNext: page * limit < total,
                hasPrev: page > 1
            }
        });
        
    } catch (error) {
        console.error('❌ Get reports error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error while fetching reports'
        });
    }
});

// 📄 Get single report details
router.get('/:reportId', authenticateToken, async (req, res) => {
    try {
        const { reportId } = req.params;
        const userId = req.user.userId || req.user.id;
        const userRole = req.user.role?.toLowerCase() === 'doctor' ? 'Doctor' : 
                        req.user.role?.toLowerCase() === 'hospital' ? 'Hospital' : 'Patient';
        
        const report = await Report.findOne({
            _id: reportId,
            $or: [
                { uploadedBy: userId, uploaderModel: userRole },
                { sharedWith: userId, sharedWithModel: userRole }
            ],
            isActive: true
        })
        .populate('uploadedBy', 'name email role')
        .populate('sharedWith', 'name email role');
        
        if (!report) {
            return res.status(404).json({
                success: false,
                error: 'Report not found or access denied'
            });
        }
        
        res.json({
            success: true,
            report: report
        });
        
    } catch (error) {
        console.error('❌ Get report error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error while fetching report'
        });
    }
});

// ⬇️ Download report
router.get('/download/:reportId', authenticateToken, async (req, res) => {
    try {
        const { reportId } = req.params;
        const userId = req.user.userId || req.user.id;
        const userRole = req.user.role?.toLowerCase() === 'doctor' ? 'Doctor' : 
                        req.user.role?.toLowerCase() === 'hospital' ? 'Hospital' : 'Patient';
        
        // Check permission
        const report = await Report.findOne({
            _id: reportId,
            $or: [
                { uploadedBy: userId, uploaderModel: userRole },
                { sharedWith: userId, sharedWithModel: userRole }
            ],
            isActive: true
        });
        
        if (!report) {
            return res.status(404).json({
                success: false,
                error: 'Report not found or access denied'
            });
        }
        
        // Check if file exists
        if (!fs.existsSync(report.filepath)) {
            return res.status(404).json({
                success: false,
                error: 'File not found on server'
            });
        }
        
        // Mark as read if user is the recipient
        if (report.sharedWith.toString() === userId.toString() && !report.isRead) {
            report.isRead = true;
            report.readAt = new Date();
            await report.save();
            
            // Emit read notification
            const io = req.app.get('io');
            if (io) {
                io.to(`user_${report.uploadedBy}`).emit('report_read', {
                    type: 'report_read',
                    reportId: report._id,
                    title: report.title,
                    readBy: req.user.name,
                    readAt: report.readAt
                });
            }
        }
        
        // Set headers for download
        res.setHeader('Content-Disposition', `attachment; filename="${report.originalName}"`);
        res.setHeader('Content-Type', report.fileType);
        res.setHeader('Content-Length', report.fileSize);
        
        // Stream the file
        const fileStream = fs.createReadStream(report.filepath);
        fileStream.pipe(res);
        
        fileStream.on('error', (streamError) => {
            console.error('❌ File stream error:', streamError);
            if (!res.headersSent) {
                res.status(500).json({
                    success: false,
                    error: 'Error reading file'
                });
            }
        });
        
    } catch (error) {
        console.error('❌ Download error:', error);
        if (!res.headersSent) {
            res.status(500).json({
                success: false,
                error: 'Server error during download'
            });
        }
    }
});

// 🗑️ Delete report
router.delete('/:reportId', authenticateToken, async (req, res) => {
    try {
        const { reportId } = req.params;
        const userId = req.user.userId || req.user.id;
        const userRole = req.user.role?.toLowerCase() === 'doctor' ? 'Doctor' : 
                        req.user.role?.toLowerCase() === 'hospital' ? 'Hospital' : 'Patient';
        
        const report = await Report.findOne({
            _id: reportId,
            uploadedBy: userId,
            uploaderModel: userRole,
            isActive: true
        });
        
        if (!report) {
            return res.status(404).json({
                success: false,
                error: 'Report not found or you do not have permission to delete it'
            });
        }
        
        // Soft delete - mark as inactive
        report.isActive = false;
        await report.save();
        
        // Optionally delete file from filesystem (uncomment if you want hard delete)
        // if (fs.existsSync(report.filepath)) {
        //     fs.unlinkSync(report.filepath);
        // }
        
        // Emit deletion notification
        const io = req.app.get('io');
        if (io) {
            io.to(`user_${report.sharedWith}`).emit('report_deleted', {
                type: 'report_deleted',
                reportId: report._id,
                title: report.title,
                deletedBy: req.user.name
            });
        }
        
        res.json({
            success: true,
            message: 'Report deleted successfully'
        });
        
    } catch (error) {
        console.error('❌ Delete error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error while deleting report'
        });
    }
});

// 📊 Get report statistics
router.get('/stats/overview', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        const userRole = req.user.role?.toLowerCase() === 'doctor' ? 'Doctor' : 
                        req.user.role?.toLowerCase() === 'hospital' ? 'Hospital' : 'Patient';
        
        const baseQuery = {
            $or: [
                { uploadedBy: userId, uploaderModel: userRole },
                { sharedWith: userId, sharedWithModel: userRole }
            ],
            isActive: true
        };
        
        // Get various statistics
        const [
            totalReports,
            unreadReports,
            uploadedByMe,
            sharedWithMe,
            reportsByType
        ] = await Promise.all([
            Report.countDocuments(baseQuery),
            Report.countDocuments({ ...baseQuery, sharedWith: userId, isRead: false }),
            Report.countDocuments({ uploadedBy: userId, uploaderModel: userRole, isActive: true }),
            Report.countDocuments({ sharedWith: userId, sharedWithModel: userRole, isActive: true }),
            Report.aggregate([
                { $match: baseQuery },
                { $group: { _id: '$reportType', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
            ])
        ]);
        
        res.json({
            success: true,
            stats: {
                totalReports,
                unreadReports,
                uploadedByMe,
                sharedWithMe,
                reportsByType
            }
        });
        
    } catch (error) {
        console.error('❌ Stats error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error while fetching statistics'
        });
    }
});

export default router;
