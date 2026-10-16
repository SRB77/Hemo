# RaktSetu V1: Core Product Foundations & Solutions

This document captures the foundational product challenges and exact practical solutions defined for **RaktSetu Version 1**.

---

## Part 1: The Four Core Challenges (Product Reality Check)

### 1. The 2 AM "Nobody is Around" Problem (Liquidity)
If a family has an emergency in the middle of the night, opens our app, and nobody is nearby or awake to respond, the app fails them. If they wait 10 or 15 minutes and get silence, they will panic and go straight back to WhatsApp. We have to make sure the app actually has active, available donors before an emergency strikes.

### 2. Notification Annoyance (Fatigue & Churn)
If a registered donor gets loud alerts three times a week while they are at work or sleeping—especially for requests 15 kilometers away—they will get annoyed and delete the app or turn notifications off. We can only alert donors when it is truly relevant and close to them, or we will lose them.

### 3. Personal Privacy and Harassment (Safety Landmine)
When people are frantic, they will call any phone number they see over and over. If we show a donor's personal phone number or exact address in the app, people—especially women—could face serious privacy issues and harassment. We must keep personal numbers hidden and handle coordination safely inside the app.

### 4. We Are Not Doctors (Medical Boundary)
Wanting to donate blood is not the same as being medically allowed to donate. If someone has low iron, took certain medications, recently got a tattoo, or gave blood last month, the hospital will turn them away. Our app only helps connect willing people to a hospital; licensed medical staff must always do the health check.

---

## Part 2: Practical Solutions for Version 1

### 1. Tackling the 2 AM Empty Screen (Backup with Blood Banks)
Never leave a desperate family staring at a loading screen. If no individual donor accepts within 5 minutes, the app should immediately switch gears:
* **Hospital & Blood Bank Directory:** Surface real-time contact cards for local hospital blood banks and 24/7 emergency helplines.
* **On-Call NGO Roster:** Connect directly with local blood donation NGOs who keep on-call rosters for rare groups.
* **Guaranteed Outcome:** Guarantees the family always gets actionable help, even if local volunteers are asleep.

### 2. Eliminating Notification Annoyance (Smart Filters & Availability)
* **Donor Status Switch:** Donors can toggle an "Available for Emergencies" switch or set "Quiet Hours" so they aren't disturbed during sleep or work.
* **Strict Matching:** Only alert donors whose blood group is genuinely compatible, who haven't donated in the last 90 days, and who are within a 3 to 5 km driving radius.
* **Batch Dispatch:** Notify in small batches rather than broadcasting to the entire city.

### 3. Absolute Privacy & Harassment Protection (Virtual Relay)
* **Zero Number Exposure:** Just like Uber or food delivery apps, the requester never sees the donor’s real phone number or exact address.
* **In-App Coordination:** All coordination happens through an in-app temporary chat or masked calling, which automatically deactivates once the donation is completed or cancelled.
* **Hospital-Direct Option:** Donors can choose to only be contacted by the hospital's verified blood bank desk rather than the patient's relatives.

### 4. Respecting the Medical Boundary (Self-Screening Checklist)
Before a donor can hit "I am coming," the app presents a 10-second checklist:
* *"Have you donated blood in the last 90 days?"*
* *"Any tattoo, piercing, or major surgery in the past 6 months?"*
* *"Any fever, cold, or antibiotics in the last 48 hours?"*

If they check any of these, the app politely explains why they cannot donate right now, saving them a wasted trip and saving the hospital valuable time.
