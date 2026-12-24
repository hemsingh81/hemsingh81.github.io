LabFilm.kit("azure-capstone", `
# azure-capstone | 🏊 | The deep water / on day one
@title 🏊 🌊
- Today, somebody wants to swim. All of it, on the first day. {hop 1}
@place | 📚 Ten books | +🌊 The water | +🦶 Dry feet
- You've read ten books about swimming. {hot 1}
- And now, here is the water. It's big, and it moves. {cool 1} {show 2}
- Your feet are still dry. {show 3} {shake 3}
@scene desk night | Arjun, builds the copilot
- Arjun knows all the chapters. So he builds everything in one night. {table 📚💻}
Arjun: Photos, voices, tools. All together! {sign 📷🎤🔧 All at once}
- Then the first ticket comes out with a wrong order number. {sign ❌ A wrong number}
Arjun: Is it the photo? The search? The form? {look arjun}
- It could be anything. {dark}
@stall
p: My son began where he could stand. The deep part came later. {table 🏊🛟}
@map a 🎫 Ticket > b 🤖 Model > c 📝 Form ; b > +d 🔎 Quote
- So, level one. The model only fills in a form. {b>c A-55821}
- For each field, it shows the words from the ticket. {show d}
- And code looks: are these words really there? {ok d} {ok c}
@decide Monday 93, Tuesday 88. The goal is 90. | 📝
- Now you. The form is good on Monday, and too weak on Tuesday. What do you do next?
A Start with the photos = More fun, but they go into the same weak form. B is better: finish level one.
B* Finish level one first = Good choice! All the other levels stand on this form.
C Keep Monday's number = It looks nice, but Tuesday comes again. B is better: finish level one.
@time Week 1 📝 Form | +Week 2 📚 Answers | +Week 3 🔧 Tools | +Week 4 🏰 Safe
- One week for the form. {hot 1}
- Then answers from documents, then tools and photos. {show 2} {show 3}
- And in week four, it gets strong walls. {show 4} {hot 4}
@scene desk | Pankaj, support agent ; Arjun, builds the copilot
Pankaj: The form, the warranty, the order. All here. And now it waits? {table 💻📝}
Arjun: For you. It always waits for you. {look arjun}
- It took 30 days, not one night. {rule Finish one level, | then start the next.}
@lesson 🏊 | Build in five levels. | Each one works on its own. | First stand, then swim
r: Build in levels, and finish each one.
p: First where you can stand. The deep water waits for you! {hop thing}
- On the page, you give your own work points. With 80 of 100, you beat the boss.
`);
