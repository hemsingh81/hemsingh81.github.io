LabFilm.kit("azure-capstone", `
# azure-capstone | 🏊 | The deep water / on day one
@title 🏊 🌊
- You've read ten books about swimming. Do you jump into the deep water? {shake 2}
@stall
r: A learner finished all chapters. Now she must build the whole helper herself. {sign 🏁 Build it all yourself}
r: It reads tickets, finds answers, and even prepares a replacement.
j: I'd build everything together. Then it's finished sooner!
p: My son began where he could stand. The deep part came later. {table 🏊🛟}
@place 1 | 📝 Fill a form | +📚 Find answers | +🔧 Use tools | +📷 See and hear
- Level one reads a ticket, and fills in a form. {hot 1}
- Level two finds answers in your documents, and shows where they come from. {cool 1} {show 2}
- Level three gets tools, but a person approves. {show 3}
- Level four understands photos and voices. {show 4}
- Level five makes it strong and safe for real users. {sign Level 5: 🏰 strong and safe}
@map a 🎫 Ticket > b 🤖 Model > c 📝 Form ; b > +d 🔎 Quote
- Look at level one. The model fills in a field. {b>c Damaged}
- And for each field, it must show the words from the ticket. {show d}
- Your code checks that these words are really there. {ok d} {sign Your code checks}
- Later levels stand on this. {rule Finish one level, | then start the next.}
@decide Level 1 is right only sometimes | 📝
- Now you. The form is often wrong, but tools look like more fun. What do you do?
A Start with the tools now = Then the tools work with wrong forms. C is better: finish level one.
B Begin again from zero = Most of it is good already. C is better: finish level one.
C* Make level 1 pass first = Good choice! When the form is right, all later levels stand on firm ground.
@compare 👍 You get | 🧾 You pay
- After each level, you have something that works. {left Something that works}
- But the exciting parts come later, and that needs patience. {right Patience}
- The page has a plan for 30 days, week by week. {left A plan for 30 days}
@lesson 🏊 | Build in five levels. | Each field shows its proof. | First stand, then swim
r: Build in levels, and finish each one.
j: And every answer must show its proof.
p: First where you can stand. The deep water waits for you! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
