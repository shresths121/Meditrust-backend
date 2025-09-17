import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import rateLimit from "express-rate-limit";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { createServer } from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";

// ✅ Load environment variables
dotenv.config();

// Debugging: confirm if MONGO_URI is found
console.log("👉 MONGO_URI loaded:", process.env.MONGO_URI ? "✅ Found" : "❌ Missing");

// ✅ Import your existing routes
import authRoutes from "./routes/authRoutes.js";
import patientRoutes from "./routes/patientRoutes.js";
import doctorRoutes from "./routes/doctorRoutes.js";
import appointmentRoutes from "./routes/appointmentRoutes.js";
import issueRoutes from "./routes/issueRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import hospitalRoutes from "./routes/hospitalRoutes.js";
import hospitalDoctorRoutes from "./routes/hospitalDoctorRoutes.js";
import hospitalAppointmentRoutes from "./routes/hospitalAppointmentRoutes.js";
import emergencyRoutes from "./routes/emergencyRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";

// 🆕 Import NEW admin routes
import adminRoutes from "./routes/adminRoutes.js";
import adminDashboard from "./routes/adminDashboard.js";
import adminManagement from "./routes/adminManagement.js";

// ✅ Import error handlers
import { globalErrorHandler, notFoundHandler } from "./middleware/errorHandler.js";

// ✅ Path setup for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// 🆕 Create HTTP server and Socket.IO
const server = createServer(app);
const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL || "*",
        methods: ["GET", "POST"],
        credentials: true
    },
    transports: ['websocket', 'polling']
});

// 🆕 Make io available to routes
app.set('io', io);

// ✅ Rate limiting middleware
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests
});
app.use(limiter);

// ✅ General middleware
app.use(cors({
    origin: process.env.FRONTEND_URL || "*",
    credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ✅ Serve uploads folder
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// 🆕 Enhanced Socket.IO authentication middleware (supports both users and admins)
io.use((socket, next) => {
    try {
        const token = socket.handshake.auth.token;
        if (!token) {
            return next(new Error('Authentication token required'));
        }
        
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded.userId || decoded.id;
        socket.userRole = decoded.role;
        socket.userName = decoded.name;
        socket.isAdmin = decoded.isAdmin || false; // Flag for admin connections
        
        console.log(`🔐 ${socket.isAdmin ? 'Admin' : 'User'} authenticated: ${decoded.name} (${decoded.role}) - Socket ID: ${socket.id}`);
        next();
    } catch (error) {
        console.error('❌ Socket authentication error:', error.message);
        next(new Error('Invalid authentication token'));
    }
});

// 🆕 Enhanced Socket.IO connection handling
io.on('connection', (socket) => {
    const userType = socket.isAdmin ? 'Admin' : 'User';
    console.log(`🔌 ${userType} connected: ${socket.userName} (ID: ${socket.userId}) - Socket: ${socket.id}`);
    
    // Join user to their personal room for targeted notifications
    socket.join(`user_${socket.userId}`);
    
    // Admins join admin-specific rooms
    if (socket.isAdmin) {
        socket.join('admin_room');
        if (socket.userRole === 'hospital_admin') {
            socket.join(`hospital_admin_${socket.hospitalId}`);
        }
        console.log(`👨‍💼 Admin joined admin rooms`);
    }
    
    // Handle joining custom rooms (e.g., doctor-patient rooms, hospital rooms)
    socket.on('join_room', (roomId) => {
        socket.join(roomId);
        console.log(`👥 ${userType} ${socket.userName} joined room: ${roomId}`);
        
        // Notify others in the room
        socket.to(roomId).emit('user_joined', {
            userId: socket.userId,
            userName: socket.userName,
            userRole: socket.userRole,
            isAdmin: socket.isAdmin
        });
    });
    
    // Handle leaving rooms
    socket.on('leave_room', (roomId) => {
        socket.leave(roomId);
        console.log(`👋 ${userType} ${socket.userName} left room: ${roomId}`);
        
        // Notify others in the room
        socket.to(roomId).emit('user_left', {
            userId: socket.userId,
            userName: socket.userName
        });
    });
    
    // 🆕 Admin-specific events
    if (socket.isAdmin) {
        // Handle admin broadcast messages
        socket.on('admin_broadcast', (data) => {
            console.log(`📢 Admin broadcast from ${socket.userName}: ${data.message}`);
            
            // Broadcast to all users or specific groups
            if (data.target === 'all') {
                io.emit('admin_announcement', {
                    message: data.message,
                    from: socket.userName,
                    timestamp: new Date(),
                    priority: data.priority || 'normal'
                });
            } else if (data.target === 'hospital' && data.hospitalId) {
                io.to(`hospital_${data.hospitalId}`).emit('admin_announcement', {
                    message: data.message,
                    from: socket.userName,
                    timestamp: new Date(),
                    priority: data.priority || 'normal'
                });
            }
        });
        
        // Handle emergency alerts from admin
        socket.on('emergency_alert', (data) => {
            console.log(`🚨 Emergency alert from admin ${socket.userName}`);
            
            // Send to all hospital staff or specific users
            if (data.hospitalId) {
                io.to(`hospital_${data.hospitalId}`).emit('emergency_alert', {
                    type: 'emergency',
                    message: data.message,
                    details: data.details,
                    from: socket.userName,
                    timestamp: new Date(),
                    priority: 'high'
                });
            }
        });
    }
    
    // Handle report notification acknowledgment
    socket.on('report_notification_read', (data) => {
        console.log(`✅ ${userType} ${socket.userName} acknowledged notification for report: ${data.reportId}`);
    });
    
    // Handle typing indicators for real-time chat
    socket.on('typing_start', (data) => {
        socket.to(data.roomId).emit('user_typing', {
            userId: socket.userId,
            userName: socket.userName,
            isAdmin: socket.isAdmin
        });
    });
    
    socket.on('typing_stop', (data) => {
        socket.to(data.roomId).emit('user_stopped_typing', {
            userId: socket.userId
        });
    });
    
    // Handle user status updates
    socket.on('user_status', (status) => {
        socket.broadcast.emit('user_status_update', {
            userId: socket.userId,
            userName: socket.userName,
            userRole: socket.userRole,
            isAdmin: socket.isAdmin,
            status: status
        });
    });
    
    // Handle disconnection
    socket.on('disconnect', (reason) => {
        console.log(`🔌 ${userType} disconnected: ${socket.userName} - Reason: ${reason}`);
        
        // Notify others about disconnection
        socket.broadcast.emit('user_disconnected', {
            userId: socket.userId,
            userName: socket.userName,
            isAdmin: socket.isAdmin,
            disconnectedAt: new Date()
        });
    });
    
    // Handle connection errors
    socket.on('connect_error', (error) => {
        console.error(`❌ Connection error for ${userType} ${socket.userName}:`, error.message);
    });
});

// ✅ Your existing API Routes
app.use("/api/auth", authRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/issues", issueRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/hospital-doctors", hospitalDoctorRoutes);
app.use("/api/hospital-appointments", hospitalAppointmentRoutes);
app.use("/api/emergency", emergencyRoutes);
app.use("/api/reports", reportRoutes);

// 🆕 NEW Admin API Routes
app.use("/api/admin/auth", adminRoutes);              // Admin authentication
app.use("/api/admin/dashboard", adminDashboard);      // Admin dashboard & analytics
app.use("/api/admin/manage", adminManagement);        // Admin CRUD operations

// 🆕 Enhanced health check endpoint
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "MediTrust Backend is running!",
        timestamp: new Date().toISOString(),
        socketConnections: io.engine.clientsCount,
        features: {
            adminPanel: "✅ Active",
            realTimeUpdates: "✅ Active",
            emergencyAlerts: "✅ Active",
            analytics: "✅ Active"
        }
    });
});

// 🆕 Admin-specific health check
app.get("/api/admin/health", (req, res) => {
    res.json({
        success: true,
        message: "MediTrust Admin System is running!",
        timestamp: new Date().toISOString(),
        adminFeatures: {
            authentication: "✅ Active",
            dashboard: "✅ Active",
            realTimeManagement: "✅ Active",
            analytics: "✅ Active",
            emergencyManagement: "✅ Active"
        }
    });
});

// ✅ Serve frontend (hackathon folder)
app.use(express.static(path.join(__dirname, "hackathon")));
app.get("*", (req, res) => {
    // Skip API routes
    if (req.url.startsWith('/api/')) {
        return res.status(404).json({
            success: false,
            message: "API endpoint not found"
        });
    }
    res.sendFile(path.join(__dirname, "hackathon", "index.html"));
});

// ✅ Error handling
app.use(notFoundHandler);
app.use(globalErrorHandler);

// ✅ MongoDB connection
mongoose
    .connect(process.env.MONGO_URI, {
        dbName: "meditrust",
        useNewUrlParser: true,
        useUnifiedTopology: true,
    })
    .then(() => {
        console.log("✅ Connected to MongoDB (meditrust database)");
        
        // Start server only after successful DB connection
        const PORT = process.env.PORT || 5000;
        server.listen(PORT, () => {
            console.log(`🚀 MediTrust Server running on port ${PORT}`);
            console.log(`🔗 Socket.IO server ready for real-time features`);
            console.log(`📁 Uploads served from: ${path.join(__dirname, "uploads")}`);
            console.log(`👨‍💼 Admin Panel: /api/admin/*`);
            console.log(`📊 Admin Dashboard: /api/admin/dashboard/*`);
            console.log(`⚡ Real-time Admin Features: Active`);
        });
    })
    .catch((err) => {
        console.error("❌ MongoDB connection error:", err.message);
        process.exit(1);
    });

// 🆕 Graceful shutdown
process.on('SIGTERM', () => {
    console.log('👋 SIGTERM received');
    
    server.close(() => {
        console.log('🔌 HTTP server closed');
        
        mongoose.connection.close(false, () => {
            console.log('🗄️ MongoDB connection closed');
            process.exit(0);
        });
    });
});

process.on('SIGINT', () => {
    console.log('👋 SIGINT received');
    
    server.close(() => {
        console.log('🔌 HTTP server closed');
        
        mongoose.connection.close(false, () => {
            console.log('🗄️ MongoDB connection closed');
            process.exit(0);
        });
    });
});

export default app;