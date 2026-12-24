LabFilm.kit("azure-production", `
# azure-production | 📝 | Free for everyone, / says the note
@title 📝 🎁
- Somebody shows a note: everything is free today. Do you believe the paper? {shake 1}
@scene desk | Pankaj, support agent ; Kavya, support lead
- The first morning with real customers. Everything is green. {sign 🟢 Everything is green}
Pankaj: Kavya, since when do we approve refunds? {look pankaj}
Kavya: We don't. Why? {look kavya}
Pankaj: This letter promises one. In perfect English. {sign ✉️ A full refund!}
- Nobody said yes. There was only one strange line in a ticket. {dark}
@stall
p: A boy gave me a note: free for all, signed Gopal. But I'm Gopal! {table 📝🤨}
j: So we tell the model: please don't believe such notes!
r: It may listen. Or it may not.
@map a 🎫 Ticket > b 🛡️ Guard > c 🤖 Model > d ✅ Check
- So the model gets company. First, a guard reads the ticket. {a>b text} {hot b}
- Does this text try to give orders? Then it stops here. {shake b}
- But no guard sees everything. {cool b} {hot c}
- So your code also checks every answer. {b>c text} {c>d answer} {ok d}
@decide Is this letter safe to send? | ✉️
- Now you. The next letter talks about a refund, too. How do you know that it's right?
A* Look in our own data = Good choice! Your code looks for a real yes in your own data, every time.
B Ask the model: how sure? = It says "very sure", also about its mistakes. A is better: look in your own data.
C Write a longer prompt = It may help, but nobody can prove it. A is better: look in your own data.
@scene desk | Pankaj, support agent ; Arjun, builds the copilot
- The same strange ticket comes again. {table 🎫}
Pankaj: And where's the letter? {look pankaj}
Arjun: There's none. The guard stopped it, and now you read it. {sign 🛑 Stopped: a person reads}
Pankaj: Sometimes it stops a nice customer, too. That's more work for me.
Arjun: Yes. That's the price. {rule A text can ask. | Only your code decides.}
@lesson 📝 | A guard before the model, | a check after it. | A note is not the owner
r: Put a guard before the model.
j: And a check after it.
p: Free tea? Only when the real Gopal says so! {hop thing}
- On the page, two swapped digits point to a stranger's order.
`);
