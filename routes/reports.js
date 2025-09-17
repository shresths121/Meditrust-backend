const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Report = require('../models/Report');
const jwt = require('jsonwebtoken'); // Your existing JWT middleware

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = 'uploads/reports';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Generate unique filename
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'report-' + uniqueSuffix + path.extname(file.originalname));
    }
});

// File filter for security
const fileFilter = (req, file, cb) => {
    // Allow only specific file types for medical reports
    const allowedTypes = /pdf|jpg|jpeg|png|doc|docx/;
    const extName = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimeType = allowedTypes.test(file.mimetype);
    
    if (extName && mimeType) {
        cb(null, true);
    } else {
        cb(new Error('Only PDF, JPG, JPEG, PNG, DOC, DOCX files are allowed'), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    }
});

// Authentication middleware (use your existing one)
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }
    
    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
};

// Upload report
router.post('/upload', authenticateToken, upload.single('report'), async (req, res) => {
    try {
        const { title, description, sharedWith, sharedWithModel } = req.body;
        const file = req.file;
        
        if (!file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        
        if (!title || !sharedWith || !sharedWithModel) {
            return res.status(400).json({ 
                error: 'Title, sharedWith, and sharedWithModel are required' 
            });
        }
        
        // Determine uploader model (Doctor or Patient)
        const uploaderModel = req.user.role === 'doctor' ? 'Doctor' : 'Patient';
        
        // Create new report
        const newReport = new Report({
            title,
            filename: file.filename,
            originalName: file.originalname,
            filepath: file.path,
            fileSize: file.size,
            fileType: file.mimetype,
            uploadedBy: req.user.id,
            uploaderModel: uploaderModel,
            sharedWith: sharedWith,
            sharedWithModel: sharedWithModel,
            description: description || ''
        });
        
        const savedReport = await newReport.save();
        
        // Emit real-time notification to the shared user
        const io = req.app.get('io');
        io.to(`user_${sharedWith}`).emit('new_report', {
            reportId: savedReport._id,
            title: savedReport.title,
            uploadedBy: req.user.name,
            uploaderRole: uploaderModel,
            uploadDate: savedReport.uploadDate,
            message: `New report "${title}" has been shared with you`
        });
        
        res.status(201).json({
            success: true,
            message: 'Report uploaded successfully',
            report: savedReport
        });
        
    } catch (error) {
        console.error('Upload error:', error);
        if (error.message.includes('files are allowed')) {
            return res.status(400).json({ error: error.message });
        }
        res.status(500).json({ error: 'Server error during upload' });
    }
});

// Get reports for current user
router.get('/my-reports', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role === 'doctor' ? 'Doctor' : 'Patient';
        
        // Get reports uploaded by user or shared with user
        const reports = await Report.find({
            $or: [
                { uploadedBy: userId, uploaderModel: userRole },
                { sharedWith: userId, sharedWithModel: userRole }
            ]
        })
        .populate('uploadedBy', 'name')
        .populate('sharedWith', 'name')
        .sort({ uploadDate: -1 });
        
        res.json({
            success: true,
            reports: reports
        });
        
    } catch (error) {
        console.error('Get reports error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Download report
router.get('/download/:reportId', authenticateToken, async (req, res) => {
    try {
        const { reportId } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role === 'doctor' ? 'Doctor' : 'Patient';
        
        // Check if user has permission to download
        const report = await Report.findOne({
            _id: reportId,
            $or: [
                { uploadedBy: userId, uploaderModel: userRole },
                { sharedWith: userId, sharedWithModel: userRole }
            ]
        });
        
        if (!report) {
            return res.status(404).json({ error: 'Report not found or access denied' });
        }
        
        // Check if file exists
        if (!fs.existsSync(report.filepath)) {
            return res.status(404).json({ error: 'File not found on server' });
        }
        
        // Mark as read if user is the recipient
        if (report.sharedWith.toString() === userId && !report.isRead) {
            report.isRead = true;
            await report.save();
            
            // Emit read notification
            const io = req.app.get('io');
            io.to(`user_${report.uploadedBy}`).emit('report_read', {
                reportId: report._id,
                title: report.title,
                readBy: req.user.name,
                readAt: new Date()
            });
        }
        
        // Set proper headers for download
        res.setHeader('Content-Disposition', `attachment; filename="${report.originalName}"`);
        res.setHeader('Content-Type', report.fileType);
        
        // Stream the file
        const fileStream = fs.createReadStream(report.filepath);
        fileStream.pipe(res);
        
    } catch (error) {
        console.error('Download error:', error);
        res.status(500).json({ error: 'Server error during download' });
    }
});

// Delete report (only by uploader)
router.delete('/:reportId', authenticateToken, async (req, res) => {
    try {
        const { reportId } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role === 'doctor' ? 'Doctor' : 'Patient';
        
        const report = await Report.findOne({
            _id: reportId,
            uploadedBy: userId,
            uploaderModel: userRole
        });
        
        if (!report) {
            return res.status(404).json({ error: 'Report not found or access denied' });
        }
        
        // Delete file from filesystem
        if (fs.existsSync(report.filepath)) {
            fs.unlinkSync(report.filepath);
        }
        
        // Delete from database
        await Report.findByIdAndDelete(reportId);
        
        // Emit deletion notification
        const io = req.app.get('io');
        io.to(`user_${report.sharedWith}`).emit('report_deleted', {
            reportId: report._id,
            title: report.title,
            deletedBy: req.user.name
        });
        
        res.json({
            success: true,
            message: 'Report deleted successfully'
        });
        
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;
