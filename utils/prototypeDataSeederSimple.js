// utils/prototypeDataSeederSimple.js - Simple and Reliable Database Seeder
import mongoose from "mongoose";
import dotenv from "dotenv";
import Hospital from "../models/Hospital.js";
import Doctor from "../models/Doctor.js";
import Patient from "../models/Patient.js";
import Admin from "../models/Admin.js";
import User from "../models/User.js";

dotenv.config();

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI, {
            dbName: "meditrust",
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        console.log('✅ Connected to MediTrust MongoDB for prototype data seeding');
    } catch (error) {
        console.error('❌ MongoDB connection error:', error);
        process.exit(1);
    }
};

const specialties = [
    "Cardiologist", 
    "General Physician", 
    "Dermatologist", 
    "Dentist", 
    "Ophthalmologist", 
    "Orthopedic", 
    "Psychiatrist"
];

const seedPrototypeData = async () => {
    try {
        console.log('🌱 Starting MediTrust Simple Prototype Data Seeding...');
        
        // Clear existing data
        console.log('🗑️  Clearing existing data...');
        await User.deleteMany({});
        await Hospital.deleteMany({});
        await Doctor.deleteMany({});
        await Patient.deleteMany({});
        await Admin.deleteMany({});
        
        // Step 1: Create Users
        console.log('👤 Creating users...');
        const users = [];
        
        // Create doctor users
        for (let i = 0; i < 50; i++) {
            users.push({
                name: `Dr. User ${i + 1}`,
                email: `doctor${i + 1}@meditrust.com`,
                password: "doctor123",
                role: "doctor"
            });
        }
        
        // Create patient users
        for (let i = 0; i < 15; i++) {
            users.push({
                name: `Patient ${i + 1}`,
                email: `patient${i + 1}@meditrust.com`,
                password: "patient123",
                role: "patient"
            });
        }
        
        const createdUsers = await User.insertMany(users);
        const doctorUsers = createdUsers.slice(0, 50);
        const patientUsers = createdUsers.slice(50);
        console.log(`✅ Created ${createdUsers.length} users`);
        
        // Step 2: Create Hospitals
        console.log('🏥 Creating hospitals...');
        const hospitalData = [
            // Raipur Hospitals
            {
                name: "AIIMS Raipur",
                address: "Great Eastern Road, Tatibandh, Raipur",
                city: "Raipur",
                state: "Chhattisgarh",
                phone: "0771-2577777",
                email: "info@aiims-raipur.edu.in",
                password: "aiims123",
                type: "Government",
                specialties: ["Cardiologist", "General Physician", "Ophthalmologist"],
                coordinates: [81.6296, 21.2514],
                isActive: true
            },
            {
                name: "Apollo BSR Hospitals Raipur",
                address: "Sector 1, Devendra Nagar, Raipur",
                city: "Raipur",
                state: "Chhattisgarh",
                phone: "0771-4077777",
                email: "raipur@apollohospitals.com",
                password: "apollo123",
                type: "Private",
                specialties: ["Cardiologist", "General Physician", "Orthopedic"],
                coordinates: [81.6185, 21.2379],
                isActive: true
            },
            {
                name: "Ramkrishna Care Hospital",
                address: "Pachpedi Naka, Raipur",
                city: "Raipur",
                state: "Chhattisgarh",
                phone: "0771-4015555",
                email: "info@ramkrishnacare.com",
                password: "care123",
                type: "Private",
                specialties: ["Dermatologist", "Dentist", "General Physician"],
                coordinates: [81.6337, 21.2514],
                isActive: true
            },
            {
                name: "MMI Narayana Hospital",
                address: "Energy Education Park, Raipur",
                city: "Raipur",
                state: "Chhattisgarh",
                phone: "0771-4082222",
                email: "info@narayanahealth.org",
                password: "narayana123",
                type: "Private",
                specialties: ["Ophthalmologist", "Psychiatrist", "General Physician"],
                coordinates: [81.6582, 21.2459],
                isActive: true
            },
            {
                name: "Sanjeevani Hospital Raipur",
                address: "Pandri, Raipur",
                city: "Raipur",
                state: "Chhattisgarh",
                phone: "0771-2281111",
                email: "info@sanjeevani.com",
                password: "sanjeevani123",
                type: "Private",
                specialties: ["General Physician", "Orthopedic", "Dermatologist"],
                coordinates: [81.6185, 21.2264],
                isActive: true
            },
            
            // Durg Hospitals
            {
                name: "Shree Krishna Hospital Durg",
                address: "Power House Road, Durg",
                city: "Durg",
                state: "Chhattisgarh",
                phone: "0788-2333444",
                email: "info@shreekrishnadurg.com",
                password: "krishna123",
                type: "Private",
                specialties: ["Cardiologist", "General Physician"],
                coordinates: [81.2833, 21.1900],
                isActive: true
            },
            {
                name: "Government Hospital Durg",
                address: "Hospital Road, Durg",
                city: "Durg",
                state: "Chhattisgarh",
                phone: "0788-2344555",
                email: "info@govthospitaldurg.in",
                password: "govt123",
                type: "Government",
                specialties: ["General Physician", "Orthopedic", "Dentist"],
                coordinates: [81.2789, 21.1842],
                isActive: true
            },
            {
                name: "Bhilai Steel Plant Hospital",
                address: "Sector 1, Bhilai",
                city: "Durg",
                state: "Chhattisgarh",
                phone: "0788-2366777",
                email: "info@bsphospital.com",
                password: "bsp123",
                type: "Corporate",
                specialties: ["General Physician", "Orthopedic", "Dermatologist"],
                coordinates: [81.3785, 21.2170],
                isActive: true
            },
            {
                name: "Apollo Clinic Bhilai",
                address: "Sector 10, Bhilai",
                city: "Durg",
                state: "Chhattisgarh",
                phone: "0788-2400111",
                email: "info@apolloclinic.com",
                password: "apollo123",
                type: "Private",
                specialties: ["General Physician", "Cardiologist", "Ophthalmologist"],
                coordinates: [81.3785, 21.2053],
                isActive: true
            },
            {
                name: "New Life Hospital Bhilai",
                address: "Supela, Bhilai",
                city: "Durg",
                state: "Chhattisgarh",
                phone: "0788-2388999",
                email: "info@newlife.com",
                password: "newlife123",
                type: "Private",
                specialties: ["General Physician", "Dermatologist", "Psychiatrist"],
                coordinates: [81.4276, 21.2170],
                isActive: true
            },
            
            // Baloda Bazar Hospitals
            {
                name: "District Hospital Baloda Bazar",
                address: "Hospital Road, Baloda Bazar",
                city: "Baloda Bazar",
                state: "Chhattisgarh",
                phone: "07752-222333",
                email: "info@dhbalodabazar.gov.in",
                password: "district123",
                type: "Government",
                specialties: ["General Physician", "Orthopedic"],
                coordinates: [82.1547, 21.6567],
                isActive: true
            },
            {
                name: "Shree Ram Hospital Baloda",
                address: "Main Road, Baloda Bazar",
                city: "Baloda Bazar",
                state: "Chhattisgarh",
                phone: "07752-233444",
                email: "info@shreeram.com",
                password: "ram123",
                type: "Private",
                specialties: ["Orthopedic", "General Physician", "Dentist"],
                coordinates: [82.1591, 21.6625],
                isActive: true
            },
            {
                name: "Baloda Medical Centre",
                address: "Station Road, Baloda Bazar",
                city: "Baloda Bazar",
                state: "Chhattisgarh",
                phone: "07752-244555",
                email: "info@balodamc.com",
                password: "baloda123",
                type: "Private",
                specialties: ["General Physician", "Cardiologist"],
                coordinates: [82.1503, 21.6509],
                isActive: true
            },
            {
                name: "Baloda Eye Hospital",
                address: "School Road, Baloda Bazar",
                city: "Baloda Bazar",
                state: "Chhattisgarh",
                phone: "07752-299000",
                email: "info@balodaeye.com",
                password: "eye123",
                type: "Private",
                specialties: ["Ophthalmologist", "General Physician"],
                coordinates: [82.1635, 21.6683],
                isActive: true
            },
            {
                name: "Unity Medical Centre",
                address: "Collectorate Road, Baloda Bazar",
                city: "Baloda Bazar",
                state: "Chhattisgarh",
                phone: "07752-311222",
                email: "info@unitymc.com",
                password: "unity123",
                type: "Private",
                specialties: ["General Physician", "Psychiatrist"],
                coordinates: [82.1591, 21.6625],
                isActive: true
            }
        ];
        
        const hospitals = await Hospital.insertMany(hospitalData);
        console.log(`✅ Created ${hospitals.length} hospitals`);
        
        // Step 3: Create Doctors (ensuring hospital assignment)
        console.log('👨‍⚕️ Creating doctors...');
        const doctorsData = [];
        
        // Create 3-4 doctors per hospital
        hospitals.forEach((hospital, hospitalIndex) => {
            const numDoctors = 3; // Fixed 3 doctors per hospital
            
            for (let i = 0; i < numDoctors; i++) {
                const doctorIndex = hospitalIndex * numDoctors + i;
                if (doctorIndex < doctorUsers.length) {
                    const user = doctorUsers[doctorIndex];
                    const specialty = specialties[Math.floor(Math.random() * specialties.length)];
                    
                    doctorsData.push({
                        name: `Dr. ${hospitalIndex}-${i} ${specialty}`,
                        email: user.email,
                        phone: `98765${String(doctorIndex).padStart(5, '0')}`,
                        specialty: specialty,
                        qualification: "MBBS, MD",
                        experience: Math.floor(Math.random() * 15) + 5, // 5-19 years
                        consultationFee: Math.floor(Math.random() * 600) + 300, // 300-900 Rs
                        city: hospital.city,
                        state: hospital.state,
                        user: user._id,
                        hospital: hospital._id, // Explicitly set hospital ID
                        patients: [],
                        isActive: true
                    });
                }
            }
        });
        
        const doctors = await Doctor.insertMany(doctorsData);
        console.log(`✅ Created ${doctors.length} doctors`);
        
        // Step 4: Create Patients
        console.log('🧑‍🤝‍🧑 Creating patients...');
        const patientsData = [
            {
                name: "Ramesh Kumar Sahu",
                email: "patient1@meditrust.com",
                phone: "9876543210",
                age: 45,
                gender: "Male",
                address: "Shankar Nagar, Raipur",
                city: "Raipur",
                state: "Chhattisgarh",
                bloodGroup: "O+",
                emergencyContact: {
                    name: "Sunita Sahu",
                    phone: "9876543211",
                    relation: "Wife"
                },
                medicalHistory: ["Diabetes", "Hypertension"],
                allergies: ["Penicillin"],
                user: patientUsers[0]._id
            },
            {
                name: "Priya Sharma",
                email: "patient2@meditrust.com",
                phone: "9876543212",
                age: 28,
                gender: "Female",
                address: "Civil Lines, Raipur",
                city: "Raipur",
                state: "Chhattisgarh",
                bloodGroup: "A+",
                emergencyContact: {
                    name: "Raj Sharma",
                    phone: "9876543213",
                    relation: "Husband"
                },
                medicalHistory: ["Asthma"],
                allergies: [],
                user: patientUsers[1]._id
            },
            {
                name: "Kavita Singh",
                email: "patient3@meditrust.com",
                phone: "9876543216",
                age: 35,
                gender: "Female",
                address: "Sector 1, Bhilai, Durg",
                city: "Durg",
                state: "Chhattisgarh",
                bloodGroup: "AB+",
                emergencyContact: {
                    name: "Vikash Singh",
                    phone: "9876543217",
                    relation: "Husband"
                },
                medicalHistory: ["Thyroid"],
                allergies: [],
                user: patientUsers[2]._id
            },
            {
                name: "Amit Verma",
                email: "patient4@meditrust.com",
                phone: "9876543218",
                age: 31,
                gender: "Male",
                address: "Power House Road, Durg",
                city: "Durg",
                state: "Chhattisgarh",
                bloodGroup: "O-",
                emergencyContact: {
                    name: "Pooja Verma",
                    phone: "9876543219",
                    relation: "Wife"
                },
                medicalHistory: [],
                allergies: ["Shellfish"],
                user: patientUsers[3]._id
            },
            {
                name: "Neha Tiwari",
                email: "patient5@meditrust.com",
                phone: "9876543224",
                age: 26,
                gender: "Female",
                address: "Hospital Road, Baloda Bazar",
                city: "Baloda Bazar",
                state: "Chhattisgarh",
                bloodGroup: "O+",
                emergencyContact: {
                    name: "Sandeep Tiwari",
                    phone: "9876543225",
                    relation: "Husband"
                },
                medicalHistory: [],
                allergies: [],
                user: patientUsers[4]._id
            }
        ];
        
        const patients = await Patient.insertMany(patientsData);
        console.log(`✅ Created ${patients.length} patients`);
        
        // Step 5: Create Admin
        console.log('👨‍💼 Creating admin...');
        const adminData = {
            name: 'MediTrust Super Admin',
            email: 'admin@meditrust.com',
            password: 'admin123',
            phone: '9876543210',
            role: 'superadmin',
            permissions: [
                { module: 'patients', actions: ['create', 'read', 'update', 'delete', 'export'] },
                { module: 'doctors', actions: ['create', 'read', 'update', 'delete', 'export'] },
                { module: 'hospitals', actions: ['create', 'read', 'update', 'delete', 'export'] },
                { module: 'appointments', actions: ['create', 'read', 'update', 'delete', 'export'] },
                { module: 'emergencies', actions: ['create', 'read', 'update', 'delete', 'export'] },
                { module: 'reports', actions: ['create', 'read', 'update', 'delete', 'export'] },
                { module: 'analytics', actions: ['read', 'export'] },
                { module: 'users', actions: ['create', 'read', 'update', 'delete'] },
                { module: 'settings', actions: ['read', 'update'] }
            ],
            profile: {
                department: 'IT Administration',
                designation: 'System Administrator'
            }
        };
        
        const admin = await Admin.create(adminData);
        console.log(`✅ Created admin`);
        
        console.log('\n🎉 Simple Prototype Data Seeding Completed Successfully!');
        console.log('\n📊 Database Summary:');
        console.log(`   👤 Users: ${createdUsers.length}`);
        console.log(`   🏥 Hospitals: ${hospitals.length}`);
        console.log(`   👨‍⚕️ Doctors: ${doctors.length}`);
        console.log(`   🧑‍🤝‍🧑 Patients: ${patients.length}`);
        console.log(`   👨‍💼 Admin: 1`);
        
        console.log('\n🩺 Medical Specialties Available:');
        specialties.forEach(specialty => {
            console.log(`   - ${specialty}`);
        });
        
        console.log('\n📍 Cities Covered:');
        console.log('   - Raipur (5 hospitals)');
        console.log('   - Durg/Bhilai (5 hospitals)');
        console.log('   - Baloda Bazar (5 hospitals)');
        
        console.log('\n🔐 Login Credentials:');
        console.log('   Super Admin: admin@meditrust.com / admin123');
        console.log('   Sample Patient: patient1@meditrust.com / patient123');
        console.log('   Sample Doctor: doctor1@meditrust.com / doctor123');
        
        console.log('\n🚀 Your simplified prototype is ready for demo!');
        
    } catch (error) {
        console.error('❌ Error seeding prototype data:', error);
    }
};

// Run seeder
const runSeeder = async () => {
    await connectDB();
    await seedPrototypeData();
    mongoose.connection.close();
};

if (process.argv[1].includes('prototypeDataSeederSimple.js')) {
    runSeeder();
}

export { seedPrototypeData, runSeeder };