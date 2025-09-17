// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract AppointmentSystem {
    struct Appointment {
        address patient;
        address doctor;
        uint256 date; 
        string notes;
        bool confirmed;
    }

    Appointment[] public appointments;

    event AppointmentCreated(uint id, address patient, address doctor, uint date, string notes);
    event AppointmentConfirmed(uint id, address doctor);

    function createAppointment(address doctor, uint256 date, string memory notes) public {
        require(date > block.timestamp, "Date must be in the future");
        appointments.push(Appointment(msg.sender, doctor, date, notes, false));
        emit AppointmentCreated(appointments.length - 1, msg.sender, doctor, date, notes);
    }

    function confirmAppointment(uint id) public {
        require(id < appointments.length, "Invalid ID");
        Appointment storage appt = appointments[id];
        require(msg.sender == appt.doctor, "Only doctor can confirm");
        appt.confirmed = true;
        emit AppointmentConfirmed(id, msg.sender);
    }
}
