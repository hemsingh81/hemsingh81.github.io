LabFilm.kit("why-half", `
# why-half | 🥤 | The same again! / But again what?
@title 🥤 🤷
- "The same again, please!" says a man. He has never been here before. {hop 2}
@stall
p: Every day, somebody says that to me. {table 🥤❓}
j: And how do you know what they had?
p: I look at the empty glass in front of them. {table 👀🥤}
@scene office | Kavita, staff engineer ; Rohan, junior
- On the board are eight boxes. Rohan is proud of them. {sign 📦📦📦📦 Eight boxes}
Kavita: Why this design? {look kavita}
Rohan: This is the shop, this is the queue, and this is... {hop rohan}
- Four minutes later, he's at box eight. {sign 🕐 Four minutes}
Kavita: You told me what. I asked why. {look kavita}
- It's very quiet in the room. {dark}
@map s 📍 Situation > +c 👉 Choice > +r 💡 Reason > +l 🚧 Limit
- A short question is only half. The other half is the situation. {hot s}
- So say that first. Orders must not get lost. {sign 📦 No order gets lost}
- Then the choice, and one reason. {show c r}
- And where it stops being good. {show l} {hot l}
@decide "What about files?" That's all they say | 📄
- Now you. You've planned three servers that keep nothing in memory. What do they want?
A A list of file types = Nobody asked for that. B is better: they've found a hole in your plan.
B* A place that all servers share = Good choice! A file on server one isn't on server three. So it goes to a shared storage.
C A bigger disk = Then the bigger disk still belongs to one server. B is better: all of them must see the file.
@scene office | Kavita, staff engineer ; Rohan, junior
Kavita: Once more. Why this design? {look kavita}
Rohan: Do you mean the queue, or the whole drawing? {hop rohan}
Kavita: The queue. {sign 📨 The queue}
Rohan: Orders must not get lost when payment is down. {sign 💡 Nothing gets lost}
- One sentence, and she nods. {rule First the situation, | then the answer.}
@lesson 🥤 | Say the situation first. | Not sure? Ask with two choices | Look at the glass on the table
r: Say the situation first, in one sentence.
j: And if two things can be meant, ask which one.
p: Look at the glass! It tells you the other half. {hop thing}
- On the page, each short question gets its missing half.
`);
