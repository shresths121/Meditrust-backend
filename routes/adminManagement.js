// routes/adminManagement.js - Admin management routes for all healthcare entities
import express from "express";
import { authenticateAdmin, requirePermission, restrictToHospital, logActivity } from "../middleware/adminAuth.js";

// Import your existing models
import Patient from "../models/Patient.js";
import Doctor from "../models/Doctor.js";
import Appointment from "../models/Appointment.js";
import Hospital from "../models/Hospital.js";
import Emergency from "../models/Emergency.js";
import Report from "../models/Report.js";
import User from "../models/User.js";

const router = express.Router();

// 👥 PATIENT MANAGEMENT ROUTES

// Get all patients with filtering and pagination
router.get("/patients",
    authenticateAdmin,
    requirePermission('patients', 'read'),
    restrictToHospital,
    async (req, res) => {
        try {
            const {
                page = 1,
                limit = 10,
                search,
                hospitalId,
                ageMin,
                ageMax,
                gender,
                status
            } = req.query;
            
            const skip = (parseInt(page) - 1) * parseInt(limit);
            let filter = req.hospitalFilter || {};
            
            // Apply additional filters
            if (search) {
                filter.$or = [
                    { name: { $regex: search, $options: 'i' } },
                    { email: { $regex: search, $options: 'i' } },
                    { phone: { $regex: search, $options: 'i' } }
                ];
            }
            
            if (req.admin.role === 'superadmin' && hospitalId) {
                filter.hospitalId = hospitalId;
            }
            
            if (ageMin || ageMax) {
                filter.age = {};
                if (ageMin) filter.age.$gte = parseInt(ageMin);
                if (ageMax) filter.age.$lte = parseInt(ageMax);
            }
            
            if (gender) filter.gender = gender;
            if (status) filter.status = status;
            
            const [patients, totalCount] = await Promise.all([
                Patient.find(filter)
                    .populate('hospitalId', 'name address')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(parseInt(limit)),
                Patient.countDocuments(filter)
            ]);
            
            res.status(200).json({
                success: true,
                patients,
                pagination: {
                    current: parseInt(page),
                    pages: Math.ceil(totalCount / parseInt(limit)),
                    total: totalCount,
                    hasNext: skip + patients.length < totalCount,
                    hasPrev: parseInt(page) > 1
                }
            });
            
        } catch (error) {
            console.error("Get patients error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch patients"
            });
        }
    }
);

// Get single patient with appointment history
router.get("/patients/:id",
    authenticateAdmin,
    requirePermission('patients', 'read'),
    async (req, res) => {
        try {
            const { id } = req.params;
            
            const [patient, appointments, reports] = await Promise.all([
                Patient.findById(id).populate('hospitalId', 'name address'),
                Appointment.find({ patientId: id })
                    .populate('doctorId', 'name specialization')
                    .populate('hospitalId', 'name')
                    .sort({ createdAt: -1 })
                    .limit(10),
                Report.find({ patientId: id })
                    .sort({ createdAt: -1 })
                    .limit(5)
            ]);
            
            if (!patient) {
                return res.status(404).json({
                    success: false,
                    message: "Patient not found"
                });
            }
            
            // Hospital admin access check
            if (req.admin.role === 'hospital_admin' && 
                patient.hospitalId?.toString() !== req.admin.hospitalId?.toString()) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied to this patient's data"
                });
            }
            
            res.status(200).json({
                success: true,
                patient: {
                    ...patient.toObject(),
                    appointmentHistory: appointments,
                    reports
                }
            });
            
        } catch (error) {
            console.error("Get patient details error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch patient details"
            });
        }
    }
);

// Update patient information
router.patch("/patients/:id",
    authenticateAdmin,
    requirePermission('patients', 'update'),
    logActivity('update', 'patient'),
    async (req, res) => {
        try {
            const { id } = req.params;
            const updateData = req.body;
            
            // Remove sensitive fields that shouldn't be updated via admin
            delete updateData.password;
            delete updateData._id;
            delete updateData.createdAt;
            
            const patient = await Patient.findById(id);
            if (!patient) {
                return res.status(404).json({
                    success: false,
                    message: "Patient not found"
                });
            }
            
            // Hospital admin access check
            if (req.admin.role === 'hospital_admin' && 
                patient.hospitalId?.toString() !== req.admin.hospitalId?.toString()) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied to update this patient"
                });
            }
            
            const updatedPatient = await Patient.findByIdAndUpdate(
                id,
                updateData,
                { new: true, runValidators: true }
            ).populate('hospitalId', 'name address');
            
            res.status(200).json({
                success: true,
                message: "Patient updated successfully",
                patient: updatedPatient
            });
            
            // Emit socket event for real-time updates
            const io = req.app.get('io');
            if (io) {
                io.emit('patient_updated', {
                    patientId: id,
                    updatedBy: req.admin.name,
                    timestamp: new Date()
                });
            }
            
        } catch (error) {
            console.error("Update patient error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to update patient"
            });
        }
    }
);

// 👨‍⚕️ DOCTOR MANAGEMENT ROUTES

// Get all doctors
router.get("/doctors",
    authenticateAdmin,
    requirePermission('doctors', 'read'),
    restrictToHospital,
    async (req, res) => {
        try {
            const {
                page = 1,
                limit = 10,
                search,
                specialization,
                hospitalId,
                status
            } = req.query;
            
            const skip = (parseInt(page) - 1) * parseInt(limit);
            let filter = req.hospitalFilter || {};
            
            if (search) {
                filter.$or = [
                    { name: { $regex: search, $options: 'i' } },
                    { email: { $regex: search, $options: 'i' } },
                    { specialization: { $regex: search, $options: 'i' } }
                ];
            }
            
            if (specialization) filter.specialization = specialization;
            if (req.admin.role === 'superadmin' && hospitalId) filter.hospitalId = hospitalId;
            if (status) filter.status = status;
            
            const [doctors, totalCount] = await Promise.all([
                Doctor.find(filter)
                    .populate('hospitalId', 'name address')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(parseInt(limit)),
                Doctor.countDocuments(filter)
            ]);
            
            res.status(200).json({
                success: true,
                doctors,
                pagination: {
                    current: parseInt(page),
                    pages: Math.ceil(totalCount / parseInt(limit)),
                    total: totalCount,
                    hasNext: skip + doctors.length < totalCount,
                    hasPrev: parseInt(page) > 1
                }
            });
            
        } catch (error) {
            console.error("Get doctors error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch doctors"
            });
        }
    }
);

// Create new doctor (admin only)
router.post("/doctors",
    authenticateAdmin,
    requirePermission('doctors', 'create'),
    logActivity('create', 'doctor'),
    async (req, res) => {
        try {
            const doctorData = req.body;
            
            // Hospital admin can only create doctors for their hospital
            if (req.admin.role === 'hospital_admin') {
                doctorData.hospitalId = req.admin.hospitalId;
            }
            
            const newDoctor = new Doctor(doctorData);
            await newDoctor.save();
            await newDoctor.populate('hospitalId', 'name address');
            
            res.status(201).json({
                success: true,
                message: "Doctor created successfully",
                doctor: newDoctor
            });
            
            // Emit socket event
            const io = req.app.get('io');
            if (io) {
                io.emit('doctor_created', {
                    doctorId: newDoctor._id,
                    createdBy: req.admin.name,
                    timestamp: new Date()
                });
            }
            
        } catch (error) {
            console.error("Create doctor error:", error);
            
            if (error.code === 11000) {
                return res.status(409).json({
                    success: false,
                    message: "Doctor with this email already exists"
                });
            }
            
            res.status(500).json({
                success: false,
                message: "Failed to create doctor"
            });
        }
    }
);

// 📅 APPOINTMENT MANAGEMENT ROUTES

// Get all appointments with filtering
router.get("/appointments",
    authenticateAdmin,
    requirePermission('appointments', 'read'),
    restrictToHospital,
    async (req, res) => {
        try {
            const {
                page = 1,
                limit = 10,
                status,
                doctorId,
                patientId,
                hospitalId,
                startDate,
                endDate
            } = req.query;
            
            const skip = (parseInt(page) - 1) * parseInt(limit);
            let filter = req.hospitalFilter || {};
            
            if (status) filter.status = status;
            if (doctorId) filter.doctorId = doctorId;
            if (patientId) filter.patientId = patientId;
            if (req.admin.role === 'superadmin' && hospitalId) filter.hospitalId = hospitalId;
            
            if (startDate || endDate) {
                filter.appointmentDate = {};
                if (startDate) filter.appointmentDate.$gte = new Date(startDate);
                if (endDate) filter.appointmentDate.$lte = new Date(endDate);
            }
            
            const [appointments, totalCount] = await Promise.all([
                Appointment.find(filter)
                    .populate('patientId', 'name email phone')
                    .populate('doctorId', 'name specialization')
                    .populate('hospitalId', 'name')
                    .sort({ appointmentDate: -1 })
                    .skip(skip)
                    .limit(parseInt(limit)),
                Appointment.countDocuments(filter)
            ]);
            
            res.status(200).json({
                success: true,
                appointments,
                pagination: {
                    current: parseInt(page),
                    pages: Math.ceil(totalCount / parseInt(limit)),
                    total: totalCount,
                    hasNext: skip + appointments.length < totalCount,
                    hasPrev: parseInt(page) > 1
                }
            });
            
        } catch (error) {
            console.error("Get appointments error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch appointments"
            });
        }
    }
);

// Update appointment status
router.patch("/appointments/:id/status",
    authenticateAdmin,
    requirePermission('appointments', 'update'),
    logActivity('update', 'appointment_status'),
    async (req, res) => {
        try {
            const { id } = req.params;
            const { status, adminNotes } = req.body;
            
            const validStatuses = ['pending', 'confirmed', 'completed', 'cancelled', 'rescheduled'];
            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid appointment status"
                });
            }
            
            const appointment = await Appointment.findById(id);
            if (!appointment) {
                return res.status(404).json({
                    success: false,
                    message: "Appointment not found"
                });
            }
            
            // Hospital admin access check
            if (req.admin.role === 'hospital_admin' && 
                appointment.hospitalId?.toString() !== req.admin.hospitalId?.toString()) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied to modify this appointment"
                });
            }
            
            appointment.status = status;
            if (adminNotes) appointment.adminNotes = adminNotes;
            appointment.lastModifiedBy = req.admin._id;
            appointment.lastModifiedAt = new Date();
            
            await appointment.save();
            await appointment.populate(['patientId', 'doctorId', 'hospitalId']);
            
            res.status(200).json({
                success: true,
                message: "Appointment status updated successfully",
                appointment
            });
            
            // Emit socket event for real-time updates
            const io = req.app.get('io');
            if (io) {
                io.to(`user_${appointment.patientId._id}`).emit('appointment_status_changed', {
                    appointmentId: id,
                    newStatus: status,
                    updatedBy: req.admin.name,
                    timestamp: new Date()
                });
                
                io.to(`user_${appointment.doctorId._id}`).emit('appointment_status_changed', {
                    appointmentId: id,
                    newStatus: status,
                    updatedBy: req.admin.name,
                    timestamp: new Date()
                });
            }
            
        } catch (error) {
            console.error("Update appointment status error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to update appointment status"
            });
        }
    }
);

// 🚨 EMERGENCY MANAGEMENT ROUTES

// Get all emergencies
router.get("/emergencies",
    authenticateAdmin,
    requirePermission('emergencies', 'read'),
    restrictToHospital,
    async (req, res) => {
        try {
            const {
                page = 1,
                limit = 10,
                status,
                priority,
                hospitalId
            } = req.query;
            
            const skip = (parseInt(page) - 1) * parseInt(limit);
            let filter = req.hospitalFilter || {};
            
            if (status) filter.status = status;
            if (priority) filter.priority = priority;
            if (req.admin.role === 'superadmin' && hospitalId) filter.hospitalId = hospitalId;
            
            const [emergencies, totalCount] = await Promise.all([
                Emergency.find(filter)
                    .populate('patientId', 'name phone')
                    .populate('hospitalId', 'name address')
                    .sort({ priority: -1, createdAt: -1 })
                    .skip(skip)
                    .limit(parseInt(limit)),
                Emergency.countDocuments(filter)
            ]);
            
            res.status(200).json({
                success: true,
                emergencies,
                pagination: {
                    current: parseInt(page),
                    pages: Math.ceil(totalCount / parseInt(limit)),
                    total: totalCount
                }
            });
            
        } catch (error) {
            console.error("Get emergencies error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch emergencies"
            });
        }
    }
);

// Update emergency status
router.patch("/emergencies/:id/status",
    authenticateAdmin,
    requirePermission('emergencies', 'update'),
    logActivity('update', 'emergency_status'),
    async (req, res) => {
        try {
            const { id } = req.params;
            const { status, adminResponse } = req.body;
            
            const emergency = await Emergency.findById(id);
            if (!emergency) {
                return res.status(404).json({
                    success: false,
                    message: "Emergency not found"
                });
            }
            
            // Hospital admin access check
            if (req.admin.role === 'hospital_admin' && 
                emergency.hospitalId?.toString() !== req.admin.hospitalId?.toString()) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied to modify this emergency"
                });
            }
            
            emergency.status = status;
            emergency.adminResponse = adminResponse;
            emergency.respondedBy = req.admin._id;
            emergency.respondedAt = new Date();
            
            await emergency.save();
            await emergency.populate(['patientId', 'hospitalId']);
            
            res.status(200).json({
                success: true,
                message: "Emergency status updated successfully",
                emergency
            });
            
            // Emit socket event for real-time updates
            const io = req.app.get('io');
            if (io) {
                io.to(`user_${emergency.patientId._id}`).emit('emergency_status_changed', {
                    emergencyId: id,
                    newStatus: status,
                    adminResponse,
                    respondedBy: req.admin.name,
                    timestamp: new Date()
                });
            }
            
        } catch (error) {
            console.error("Update emergency status error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to update emergency status"
            });
        }
    }
);

// 📊 REPORTS MANAGEMENT

// Get all reports
router.get("/reports",
    authenticateAdmin,
    requirePermission('reports', 'read'),
    restrictToHospital,
    async (req, res) => {
        try {
            const {
                page = 1,
                limit = 10,
                patientId,
                hospitalId,
                reportType
            } = req.query;
            
            const skip = (parseInt(page) - 1) * parseInt(limit);
            let filter = req.hospitalFilter || {};
            
            if (patientId) filter.patientId = patientId;
            if (reportType) filter.reportType = reportType;
            if (req.admin.role === 'superadmin' && hospitalId) filter.hospitalId = hospitalId;
            
            const [reports, totalCount] = await Promise.all([
                Report.find(filter)
                    .populate('patientId', 'name email')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(parseInt(limit)),
                Report.countDocuments(filter)
            ]);
            
            res.status(200).json({
                success: true,
                reports,
                pagination: {
                    current: parseInt(page),
                    pages: Math.ceil(totalCount / parseInt(limit)),
                    total: totalCount
                }
            });
            
        } catch (error) {
            console.error("Get reports error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch reports"
            });
        }
    }
);

export default router;