// utils/adminSeeder.js - Database seeder for MediTrust admin system
import mongoose from "mongoose";
import bcryptjs from "bcryptjs";
import dotenv from "dotenv";
import Admin from "../models/Admin.js";
import Hospital from "../models/Hospital.js"; // Your existing hospital model

dotenv.config();

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI, {
            dbName: "meditrust",
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        console.log('✅ Connected to MediTrust MongoDB for seeding');
    } catch (error) {
        console.error('❌ MongoDB connection error:', error);
        process.exit(1);
    }
};

const seedAdmins = async () => {
    try {
        // Check if any admins exist
        const adminCount = await Admin.countDocuments();
        if (adminCount > 0) {
            console.log('👤 Admins already exist, skipping admin seeding');
            return;
        }

        // Get first hospital for hospital admin (if exists)
        const firstHospital = await Hospital.findOne();
        
        const adminsToCreate = [
            {
                name: 'MediTrust Super Admin',
                email: 'admin@meditrust.com',
                password: 'admin123',
                phone: '9876543210',
                role: 'superadmin',
                permissions: [
                    {
                        module: 'patients',
                        actions: ['create', 'read', 'update', 'delete', 'export']
                    },
                    {
                        module: 'doctors',
                        actions: ['create', 'read', 'update', 'delete', 'export']
                    },
                    {
                        module: 'hospitals',
                        actions: ['create', 'read', 'update', 'delete', 'export']
                    },
                    {
                        module: 'appointments',
                        actions: ['create', 'read', 'update', 'delete', 'export']
                    },
                    {
                        module: 'emergencies',
                        actions: ['create', 'read', 'update', 'delete', 'export']
                    },
                    {
                        module: 'reports',
                        actions: ['create', 'read', 'update', 'delete', 'export']
                    },
                    {
                        module: 'analytics',
                        actions: ['read', 'export']
                    },
                    {
                        module: 'users',
                        actions: ['create', 'read', 'update', 'delete']
                    },
                    {
                        module: 'settings',
                        actions: ['read', 'update']
                    }
                ],
                profile: {
                    department: 'IT Administration',
                    designation: 'System Administrator'
                }
            }
        ];

        // Add hospital admin if hospital exists
        if (firstHospital) {
            adminsToCreate.push({
                name: `${firstHospital.name} Admin`,
                email: `admin@${firstHospital.name.toLowerCase().replace(/\s+/g, '')}.com`,
                password: 'hospital123',
                phone: '9876543211',
                role: 'hospital_admin',
                hospitalId: firstHospital._id,
                permissions: [
                    {
                        module: 'patients',
                        actions: ['create', 'read', 'update', 'export']
                    },
                    {
                        module: 'doctors',
                        actions: ['create', 'read', 'update']
                    },
                    {
                        module: 'appointments',
                        actions: ['read', 'update', 'export']
                    },
                    {
                        module: 'emergencies',
                        actions: ['read', 'update']
                    },
                    {
                        module: 'reports',
                        actions: ['read', 'export']
                    },
                    {
                        module: 'analytics',
                        actions: ['read']
                    }
                ],
                profile: {
                    department: 'Hospital Administration',
                    designation: 'Hospital Administrator'
                }
            });
        }

        // Create regular admin
        adminsToCreate.push({
            name: 'MediTrust Admin',
            email: 'staff@meditrust.com',
            password: 'staff123',
            phone: '9876543212',
            role: 'admin',
            permissions: [
                {
                    module: 'patients',
                    actions: ['read', 'update']
                },
                {
                    module: 'doctors',
                    actions: ['read']
                },
                {
                    module: 'appointments',
                    actions: ['read', 'update']
                },
                {
                    module: 'emergencies',
                    actions: ['read', 'update']
                },
                {
                    module: 'reports',
                    actions: ['read']
                }
            ],
            profile: {
                department: 'Patient Care',
                designation: 'Support Staff'
            }
        });

        // Create admins
        for (const adminData of adminsToCreate) {
            const admin = new Admin(adminData);
            await admin.save();
            console.log(`✅ Created admin: ${admin.name} (${admin.email}) - Role: ${admin.role}`);
        }

        console.log(`\n🎉 Successfully created ${adminsToCreate.length} admin accounts for MediTrust!`);
        console.log('\n📧 Admin Login Credentials:');
        console.log('   Super Admin - Email: admin@meditrust.com, Password: admin123');
        if (firstHospital) {
            console.log(`   Hospital Admin - Email: admin@${firstHospital.name.toLowerCase().replace(/\s+/g, '')}.com, Password: hospital123`);
        }
        console.log('   Regular Admin - Email: staff@meditrust.com, Password: staff123');

    } catch (error) {
        console.error('❌ Error seeding admins:', error);
        if (error.code === 11000) {
            console.log('⚠️  Some admin accounts already exist with duplicate emails');
        }
    }
};

const createSampleHospitalIfNeeded = async () => {
    try {
        const hospitalCount = await Hospital.countDocuments();
        if (hospitalCount === 0) {
            console.log('🏥 No hospitals found, creating sample hospital for demo...');
            
            const sampleHospital = new Hospital({
                name: 'MediTrust General Hospital',
                address: {
                    street: '123 Healthcare Avenue',
                    city: 'Medical City',
                    state: 'Health State',
                    zipCode: '12345',
                    country: 'India'
                },
                phone: '022-12345678',
                email: 'contact@meditrusthospital.com',
                website: 'www.meditrusthospital.com',
                type: 'General Hospital',
                facilities: ['Emergency Care', 'ICU', 'Surgery', 'Cardiology', 'Neurology'],
                capacity: {
                    beds: 200,
                    icu: 20,
                    emergency: 10
                },
                status: 'active',
                operatingHours: {
                    emergency: '24/7',
                    general: '8:00 AM - 8:00 PM'
                }
            });
            
            await sampleHospital.save();
            console.log(`✅ Created sample hospital: ${sampleHospital.name}`);
            return sampleHospital;
        }
        return null;
    } catch (error) {
        console.error('❌ Error creating sample hospital:', error);
        return null;
    }
};

const seedMediTrustAdmin = async () => {
    console.log('🌱 Starting MediTrust Admin System seeding...');
    
    await connectDB();
    
    // Create sample hospital if none exist
    await createSampleHospitalIfNeeded();
    
    // Create admin accounts
    await seedAdmins();
    
    console.log('\n✅ MediTrust Admin System seeding completed!');
    console.log('\n🚀 You can now:');
    console.log('   1. Start your server: npm run dev');
    console.log('   2. Login to admin panel using the credentials above');
    console.log('   3. Access admin dashboard at: /api/admin/dashboard/stats');
    console.log('   4. Manage healthcare data through: /api/admin/manage/*');
    
    mongoose.connection.close();
};

// Run seeder if called directly
if (process.argv[1].includes('adminSeeder.js')) {
    seedMediTrustAdmin();
}

export { seedMediTrustAdmin, seedAdmins, createSampleHospitalIfNeeded };