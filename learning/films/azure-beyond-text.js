LabFilm.kit("azure-beyond-text", `
# azure-beyond-text | 👓 | The family doctor / and the eye test
@title 👓 🩺
- Your family doctor knows a lot. Does she also make your glasses? {hop 1}
@stall
r: One Monday, a ticket came without a single word. Only a photo. {sign 📷 Only a photo}
r: Later the customer called, and then sent a scanned invoice. {sign 📷 📞 🧾}
j: Modern models can see pictures. So one model does everything!
p: My doctor sees that my eyes are bad. But another man measures them. {table 🩺👓}
@place 1 | 📷 Photo | +📞 Call | +🧾 Invoice
- A general model looks at the photo, and says: the front is broken. {ok 1}
- A speech service turns the phone call into text. {show 2}
- And a document service reads the fields of the invoice. {show 3}
- All three end in the same form for the support team. {hot 1 2 3} {sign One form for all}
@compare 🩺 General model | 👓 Specialist
- A general model is good at judgement. What happened here? {left What happened?}
- But with a long number, it may guess one letter. {left May guess a letter}
- A specialist reads exact letters. This is called OCR, reading text from pictures. {right Exact letters}
- It's also good for many pages, day after day. {right Many pages}
- So ask what you need. {rule A judgement: general. | Exact letters: specialist.}
@decide A serial number on a photo | 🔢
- Now you. You need the serial number from a photo, and every letter counts. What do you do?
A* Use the text reader, OCR = Good choice! It reads the letters that are really there, and shows where they are.
B Ask the general model = It may write a number that only looks right. A is better: a service that reads exact letters.
C Train your own model = That's a lot of work, and a ready service exists. A is better: use OCR first.
@stall
j: And the voices, the faces, the addresses?
r: They're private. Protect them from the first day. {sign 🔒 Protect from day one}
@lesson 👓 | A general model for judgement. | A specialist for exact letters. | One sees it, one measures it
r: Take a general model when you need a judgement.
j: And a specialist when every letter must be right.
p: The doctor sends me. The other man measures! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
