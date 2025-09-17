// routes/adminDashboard.js - Healthcare Admin Dashboard Routes
import express from "express";
import mongoose from "mongoose";
import { authenticateAdmin, requirePermission, restrictToHospital } from "../middleware/adminAuth.js";

// Import your existing models (they'll be available in your system)
import Patient from "../models/Patient.js";
import Doctor from "../models/Doctor.js";
import Appointment from "../models/Appointment.js";
import Hospital from "../models/Hospital.js";
import Emergency from "../models/Emergency.js";
import Report from "../models/Report.js";

const router = express.Router();

// 📊 Dashboard Overview Statistics
router.get("/stats", 
    authenticateAdmin,
    restrictToHospital,
    async (req, res) => {
        try {
            const { hospitalId } = req.query;
            let baseFilter = req.hospitalFilter || {};
            
            // Super admin can filter by specific hospital
            if (req.admin.role === 'superadmin' && hospitalId) {
                baseFilter = { hospitalId };
            }
            
            // Get current date ranges
            const now = new Date();
            const startOfDay = new Date(now.setHours(0, 0, 0, 0));
            const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            const startOfYear = new Date(now.getFullYear(), 0, 1);
            
            // Parallel queries for better performance
            const [
                // Basic counts
                totalPatients,
                totalDoctors,
                totalHospitals,
                totalAppointments,
                activeEmergencies,
                totalReports,
                
                // Today's statistics
                todayAppointments,
                todayPatients,
                todayEmergencies,
                
                // Weekly statistics  
                weeklyAppointments,
                weeklyPatients,
                
                // Monthly trends
                monthlyStats,
                
                // Recent activities
                recentAppointments,
                recentEmergencies,
                recentReports
                
            ] = await Promise.all([
                // Basic counts
                Patient.countDocuments(baseFilter),
                Doctor.countDocuments(baseFilter),
                Hospital.countDocuments(req.admin.role === 'hospital_admin' ? { _id: req.admin.hospitalId } : {}),
                Appointment.countDocuments(baseFilter),
                Emergency.countDocuments({ ...baseFilter, status: 'active' }),
                Report.countDocuments(baseFilter),
                
                // Today's statistics
                Appointment.countDocuments({
                    ...baseFilter,
                    appointmentDate: { $gte: startOfDay }
                }),
                Patient.countDocuments({
                    ...baseFilter,
                    createdAt: { $gte: startOfDay }
                }),
                Emergency.countDocuments({
                    ...baseFilter,
                    createdAt: { $gte: startOfDay }
                }),
                
                // Weekly statistics
                Appointment.countDocuments({
                    ...baseFilter,
                    appointmentDate: { $gte: startOfWeek }
                }),
                Patient.countDocuments({
                    ...baseFilter,
                    createdAt: { $gte: startOfWeek }
                }),
                
                // Monthly appointment trends
                Appointment.aggregate([
                    { $match: { ...baseFilter, createdAt: { $gte: startOfYear } } },
                    {
                        $group: {
                            _id: {
                                year: { $year: "$createdAt" },
                                month: { $month: "$createdAt" }
                            },
                            count: { $sum: 1 },
                            completed: {
                                $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] }
                            },
                            cancelled: {
                                $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] }
                            }
                        }
                    },
                    { $sort: { "_id.year": 1, "_id.month": 1 } }
                ]),
                
                // Recent activities
                Appointment.find(baseFilter)
                    .populate('patientId', 'name email')
                    .populate('doctorId', 'name specialization')
                    .sort({ createdAt: -1 })
                    .limit(5),
                Emergency.find(baseFilter)
                    .populate('patientId', 'name phone')
                    .sort({ createdAt: -1 })
                    .limit(5),
                Report.find(baseFilter)
                    .populate('patientId', 'name')
                    .sort({ createdAt: -1 })
                    .limit(5)
            ]);
            
            // Calculate growth percentages (you can enhance this with historical data)
            const growthData = {
                patients: {
                    total: totalPatients,
                    today: todayPatients,
                    thisWeek: weeklyPatients,
                    growth: weeklyPatients > 0 ? ((todayPatients / weeklyPatients) * 100).toFixed(1) : 0
                },
                appointments: {
                    total: totalAppointments,
                    today: todayAppointments,
                    thisWeek: weeklyAppointments,
                    growth: weeklyAppointments > 0 ? ((todayAppointments / weeklyAppointments) * 100).toFixed(1) : 0
                },
                emergencies: {
                    total: activeEmergencies,
                    today: todayEmergencies
                }
            };
            
            res.status(200).json({
                success: true,
                data: {
                    overview: {
                        totalPatients,
                        totalDoctors,
                        totalHospitals,
                        totalAppointments,
                        activeEmergencies,
                        totalReports
                    },
                    growth: growthData,
                    trends: {
                        monthly: monthlyStats
                    },
                    recentActivity: {
                        appointments: recentAppointments,
                        emergencies: recentEmergencies,
                        reports: recentReports
                    },
                    permissions: {
                        canManageHospitals: req.admin.role === 'superadmin',
                        canViewAllData: req.admin.role === 'superadmin',
                        hospitalId: req.admin.hospitalId
                    }
                }
            });
            
        } catch (error) {
            console.error("Dashboard stats error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch dashboard statistics"
            });
        }
    }
);

// 📈 Advanced Analytics
router.get("/analytics",
    authenticateAdmin,
    restrictToHospital,
    async (req, res) => {
        try {
            const { 
                startDate, 
                endDate, 
                hospitalId,
                granularity = 'day',
                metric = 'appointments'
            } = req.query;
            
            let baseFilter = req.hospitalFilter || {};
            
            // Date range filter
            if (startDate || endDate) {
                baseFilter.createdAt = {};
                if (startDate) baseFilter.createdAt.$gte = new Date(startDate);
                if (endDate) baseFilter.createdAt.$lte = new Date(endDate);
            }
            
            // Super admin can filter by hospital
            if (req.admin.role === 'superadmin' && hospitalId) {
                baseFilter.hospitalId = hospitalId;
            }
            
            // Time grouping based on granularity
            const timeGroup = {
                day: {
                    _id: {
                        year: { $year: "$createdAt" },
                        month: { $month: "$createdAt" },
                        day: { $dayOfMonth: "$createdAt" }
                    }
                },
                week: {
                    _id: {
                        year: { $year: "$createdAt" },
                        week: { $week: "$createdAt" }
                    }
                },
                month: {
                    _id: {
                        year: { $year: "$createdAt" },
                        month: { $month: "$createdAt" }
                    }
                }
            };
            
            let Model;
            switch (metric) {
                case 'patients':
                    Model = Patient;
                    break;
                case 'appointments':
                    Model = Appointment;
                    break;
                case 'emergencies':
                    Model = Emergency;
                    break;
                case 'reports':
                    Model = Report;
                    break;
                default:
                    Model = Appointment;
            }
            
            const analyticsData = await Model.aggregate([
                { $match: baseFilter },
                {
                    $group: {
                        ...timeGroup[granularity],
                        count: { $sum: 1 },
                        ...(metric === 'appointments' && {
                            completed: {
                                $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] }
                            },
                            cancelled: {
                                $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] }
                            },
                            pending: {
                                $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] }
                            }
                        })
                    }
                },
                { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } }
            ]);
            
            // Department/Specialization wise data for appointments
            let departmentStats = [];
            if (metric === 'appointments') {
                departmentStats = await Appointment.aggregate([
                    { $match: baseFilter },
                    {
                        $lookup: {
                            from: 'doctors',
                            localField: 'doctorId',
                            foreignField: '_id',
                            as: 'doctor'
                        }
                    },
                    { $unwind: '$doctor' },
                    {
                        $group: {
                            _id: '$doctor.specialization',
                            count: { $sum: 1 },
                            completed: {
                                $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] }
                            }
                        }
                    },
                    { $sort: { count: -1 } },
                    { $limit: 10 }
                ]);
            }
            
            res.status(200).json({
                success: true,
                data: {
                    timeline: analyticsData,
                    departmentStats,
                    filters: {
                        startDate,
                        endDate,
                        granularity,
                        metric,
                        hospitalId
                    }
                }
            });
            
        } catch (error) {
            console.error("Analytics error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch analytics data"
            });
        }
    }
);

// 🏥 Hospital-specific Dashboard (for hospital admins)
router.get("/hospital/:hospitalId",
    authenticateAdmin,
    restrictToHospital,
    async (req, res) => {
        try {
            const { hospitalId } = req.params;
            
            // Validate hospital access
            if (req.admin.role === 'hospital_admin' && 
                req.admin.hospitalId.toString() !== hospitalId) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied to this hospital's data"
                });
            }
            
            const [
                hospitalInfo,
                hospitalStats,
                hospitalDoctors,
                recentAppointments,
                emergencyAlerts
            ] = await Promise.all([
                Hospital.findById(hospitalId),
                
                // Hospital specific stats
                Promise.all([
                    Patient.countDocuments({ hospitalId }),
                    Doctor.countDocuments({ hospitalId }),
                    Appointment.countDocuments({ hospitalId }),
                    Emergency.countDocuments({ hospitalId, status: 'active' })
                ]).then(([patients, doctors, appointments, emergencies]) => ({
                    patients, doctors, appointments, emergencies
                })),
                
                // Hospital doctors with their appointment counts
                Doctor.aggregate([
                    { $match: { hospitalId: new mongoose.Types.ObjectId(hospitalId) } },
                    {
                        $lookup: {
                            from: 'appointments',
                            localField: '_id',
                            foreignField: 'doctorId',
                            as: 'appointments'
                        }
                    },
                    {
                        $project: {
                            name: 1,
                            specialization: 1,
                            phone: 1,
                            appointmentCount: { $size: '$appointments' }
                        }
                    },
                    { $sort: { appointmentCount: -1 } },
                    { $limit: 10 }
                ]),
                
                // Recent appointments for this hospital
                Appointment.find({ hospitalId })
                    .populate('patientId', 'name phone')
                    .populate('doctorId', 'name specialization')
                    .sort({ createdAt: -1 })
                    .limit(10),
                    
                // Active emergency alerts for this hospital
                Emergency.find({ hospitalId, status: 'active' })
                    .populate('patientId', 'name phone')
                    .sort({ priority: -1, createdAt: -1 })
                    .limit(5)
            ]);
            
            res.status(200).json({
                success: true,
                data: {
                    hospitalInfo,
                    stats: hospitalStats,
                    doctors: hospitalDoctors,
                    recentAppointments,
                    emergencyAlerts
                }
            });
            
        } catch (error) {
            console.error("Hospital dashboard error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to fetch hospital dashboard data"
            });
        }
    }
);

// 📊 Export Dashboard Data
router.get("/export",
    authenticateAdmin,
    requirePermission('reports', 'export'),
    async (req, res) => {
        try {
            const { 
                type = 'appointments', 
                format = 'json',
                startDate,
                endDate,
                hospitalId 
            } = req.query;
            
            let baseFilter = req.hospitalFilter || {};
            
            // Date range filter
            if (startDate || endDate) {
                baseFilter.createdAt = {};
                if (startDate) baseFilter.createdAt.$gte = new Date(startDate);
                if (endDate) baseFilter.createdAt.$lte = new Date(endDate);
            }
            
            // Super admin can export specific hospital data
            if (req.admin.role === 'superadmin' && hospitalId) {
                baseFilter.hospitalId = hospitalId;
            }
            
            let data;
            let filename;
            
            switch (type) {
                case 'appointments':
                    data = await Appointment.find(baseFilter)
                        .populate('patientId', 'name email phone')
                        .populate('doctorId', 'name specialization')
                        .populate('hospitalId', 'name')
                        .lean();
                    filename = 'appointments_export';
                    break;
                    
                case 'patients':
                    data = await Patient.find(baseFilter)
                        .populate('hospitalId', 'name')
                        .lean();
                    filename = 'patients_export';
                    break;
                    
                case 'doctors':
                    data = await Doctor.find(baseFilter)
                        .populate('hospitalId', 'name')
                        .lean();
                    filename = 'doctors_export';
                    break;
                    
                case 'emergencies':
                    data = await Emergency.find(baseFilter)
                        .populate('patientId', 'name phone')
                        .populate('hospitalId', 'name')
                        .lean();
                    filename = 'emergencies_export';
                    break;
                    
                default:
                    return res.status(400).json({
                        success: false,
                        message: "Invalid export type"
                    });
            }
            
            // Set headers for file download
            const timestamp = new Date().toISOString().split('T')[0];
            filename = `${filename}_${timestamp}`;
            
            if (format === 'csv') {
                // Convert to CSV (basic implementation - you can enhance this)
                res.setHeader('Content-Type', 'text/csv');
                res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
                
                if (data.length > 0) {
                    const headers = Object.keys(data[0]).join(',');
                    const csvData = data.map(row => 
                        Object.values(row).map(value => 
                            `"${String(value).replace(/"/g, '""')}"`
                        ).join(',')
                    ).join('\n');
                    
                    res.send(`${headers}\n${csvData}`);
                } else {
                    res.send('No data available');
                }
            } else {
                // JSON format
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Content-Disposition', `attachment; filename="${filename}.json"`);
                
                res.json({
                    exportInfo: {
                        type,
                        exportedAt: new Date().toISOString(),
                        exportedBy: req.admin.name,
                        filters: { startDate, endDate, hospitalId },
                        totalRecords: data.length
                    },
                    data
                });
            }
            
        } catch (error) {
            console.error("Export dashboard data error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to export dashboard data"
            });
        }
    }
);

export default router;