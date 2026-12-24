LabFilm.kit("azure-beyond-text", `
# azure-beyond-text | 👓 | The family doctor / and the eye test
@title 👓 🩺
- Your family doctor knows a lot. But who measures your eyes? {hop 1}
@scene office | Pankaj, support agent ; Kavya, support lead
- Monday morning, 08:52. Pankaj opens a new ticket. {sign 🎫 No subject, no text}
Pankaj: There isn't one word in it. Only a photo. {table 📷}
Pankaj: What am I supposed to do with that? {look pankaj}
Kavya: Look at it. This customer is telling us everything. {hop kavya}
@place 1 | 📷 A photo | +📞 A call | +🧾 An invoice
- The photo shows a cracked front. {hot 1}
- Then the same customer calls. And then comes an invoice, with a coffee stain. {show 2} {show 3}
- Our helper reads only typed text. So it sees nothing at all. {no 1 2 3}
@scene desk | Arjun, builds the copilot ; Kavya, support lead
Arjun: This model can look at pictures. {sign 🤖 The front is cracked}
Kavya: Wonderful! Then it can read the serial number too. {hop kavya}
Arjun: It can also invent one that looks right. {dark}
@compare 🩺 General model | 👓 Specialist
- The general model is like the family doctor. It's good at judgement. {left What happened here?}
- But with a long number, it may guess a letter. {left May guess a letter}
- A text reader, called OCR, reads exact letters. {right Exact letters}
- And it can say how sure it is. {right How sure it is}
- So ask what you need. {rule A judgement: general. | Exact letters: specialist.}
@decide A serial number on a photo | 🔢
- Now you. You need the serial number from a photo, and every letter counts. What do you do?
A Ask the general model = It may write a number that only looks right. B is better: a service that reads exact letters.
B* Use the text reader, OCR = Good choice! It reads the letters that are really there. Then your code checks them.
C Train your own model = That's a lot of work, and a ready service exists. B is better: use OCR first.
@scene office | Pankaj, support agent ; Kavya, support lead
Pankaj: The photo, the call, the invoice. All in one form! {sign 📋 One form for all}
Pankaj: Only the total has a question mark. {table 🧾☕}
Kavya: The coffee stain. That one is for you. {look kavya}
@lesson 👓 | A general model for judgement. | A specialist for exact letters. | One sees it, one measures it
r: Take a general model when you need a judgement.
j: And a specialist when every letter must be right.
p: The doctor sends me. The other man measures! {hop thing}
- On the page, you decide which numbers Pankaj still has to check.
`);
