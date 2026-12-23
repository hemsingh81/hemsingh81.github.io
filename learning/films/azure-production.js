LabFilm.kit("azure-production", `
# azure-production | 📝 | Free for everyone, / says the note
@title 📝 🎁
- A guest shows a note: everything is free today. Do you believe the paper? {shake 1}
@stall
r: The AI helper worked well in every demo. Then somebody put a strange line into a ticket. {sign 🎫 A strange line in a ticket}
r: Soon there was a friendly draft letter, with a refund that nobody had approved. {sign 💌 A refund! Who said yes?}
j: Then we tell the model: please don't obey such lines.
p: A boy gave me a note: free for all, signed Phoolchand. But I'm Phoolchand! {table 📝🤨}
@map a 🎫 Ticket > b 🛡️ Guard > c 🤖 Model > d ✅ Check
- A polite request to the model isn't enough. It may forget it. {no c}
- So your code runs a fixed chain of steps. {cool c} {a>b text} {hot b}
- A guard looks at the text first. Is it trying to give orders? {ok b}
- After the model, your code checks every answer. {b>c clean text} {c>d answer} {ok d}
@place | 🔎 Show the words | +📋 Compare | +✋ In doubt: stop
- For each field, the model must show the words from the ticket. {hot 1}
- Then your code compares it with your own data. Is there such an order? {cool 1} {show 2}
- And when something isn't safe, it stops, and a person looks. {show 3}
- The checks live in the code. {rule Text can ask. | Only your code decides.}
@decide Is this answer safe to send? | 🤔
- Now you. The helper wrote an answer about a refund. How do you know that it's right?
A* Check it in code = Good choice! Your code looks for the approval in your own data, every single time.
B Ask the model: how sure? = It can sound sure and still be wrong. A is better: check it in code.
C Write a longer prompt = It helps a little, but nobody can prove it. A is better: check it in code.
@compare 👍 You get | 🧾 You pay
- Now one strange line can't change your rules. {left Rules that stay}
- But each check is more code, and a little waiting. {right More code} {right A little waiting}
@lesson 📝 | The model is one step in a chain. | Check before it and after it. | A note is not the owner
r: Your code owns the chain. The model is one step.
j: And we check before it and after it.
p: Free tea? Only when the real Phoolchand says so! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
