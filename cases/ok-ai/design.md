# Parcel Locker Notifier - Solution Architecture (a Made-up Design for Tests)

## 1. Purpose
The Parcel Locker Notifier tells a resident by text message that a parcel is waiting in a locker. It unlocks the locker door when the resident enters a one-time code.

## 2. Components
- Notifier web service: receives a delivery event from the courier system and creates a one-time code.
- Locker controller: a small device in the lobby that opens a door when the web service says the code is valid.
- Resident phone: receives the text message and shows the code.
- Courier system: an external party that sends delivery events.
- Message writer: a language model that writes the text message from the delivery event.

## 3. Data Flows
- Courier system to Notifier web service: delivery event with a parcel number and a unit number.
- Notifier web service to Resident phone: text message with a one-time code.
- Resident phone to Locker controller: the resident types the code on the keypad.
- Locker controller to Notifier web service: asks whether the code is valid.

## 4. Trust Boundaries
- Internet to Notifier web service.
- Notifier web service to Locker controller (lobby network).

## 5. Existing controls stated by the design
- The web service logs every delivery event and every door opening.

## 6. AI Flows
- Notifier web service to Message writer: the delivery event is placed in a prompt.
- Message writer to Notifier web service: model output becomes the text message.
