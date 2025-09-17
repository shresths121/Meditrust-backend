async function main() {
  const AppointmentSystem = await ethers.getContractFactory("AppointmentSystem");
  const contract = await AppointmentSystem.deploy();
  await contract.deployed();
  console.log("✅ AppointmentSystem deployed to:", contract.address);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
