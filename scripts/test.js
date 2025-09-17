async function main() {
  const [patient, doctor] = await ethers.getSigners();
  const AppointmentSystem = await ethers.getContractFactory("AppointmentSystem");
  
const contract = await AppointmentSystem.attach("0xb10E21a9bbe5cf9a6912b0e585a9D261aCE1cD06");

  // Create appointment
  let tx = await contract.connect(patient).createAppointment(doctor.address, Math.floor(Date.now()/1000) + 3600, "Checkup");
  await tx.wait();
  console.log("✅ Appointment created!");

  // Doctor confirms appointment
  tx = await contract.connect(doctor).confirmAppointment(0);
  await tx.wait();
  console.log("✅ Appointment confirmed!");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
