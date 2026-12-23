LabFilm.kit("messaging-delivery", `
# messaging-delivery | 🐕 | The dog says: / nobody gave me dinner!
@title 🐕 🥣 🥣
- The dog looks hungry. He always looks hungry. Did he already get his dinner? {hop 1}
@stall
r: A customer bought one laptop. But the bank took the money twice. {sign 💻 One laptop, paid twice}
j: Then somebody pressed the button twice!
r: No. The worker took the money and said: done. But that word got lost on the way. {sign "Done!" ... never arrived}
r: So the message came again, to another worker. {sign ✉️ The same message again}
p: My dog knows this trick. My son feeds him, then I feed him. Now he's round like a pot! {table 🐕🥣}
@place 1 | ✅ First done | 🔨 First work
- Can't we say done before the work? Then a crash loses the message. {hot 1} {no 1}
- So first the work, then done. Nothing gets lost, but some messages come twice. {hot 2} {ok 2}
@map a ✉️ Message > b 👷 Worker > c 📒 List ; b > d 💳 Payment
- So each message gets a fixed number. The worker looks at his list. {a>b number 7} {b>c 7?}
- Not there? He does the work, and writes the number down. {b>d pay} {b>c 7 is done}
- Already there? Then he does nothing. {a>b number 7} {ok c} {rule It may come twice. | It must work only once.}
@decide The same message comes again | ✉️
- Now you. It's an order. Your worker gets it a second time. What does he do?
A* Look for its number in the list = Good choice! It's there, so he does nothing, and says done.
B Do the work again = Then the customer pays twice. A is better: look for the number first.
C Stop, and report an error = But a second message is normal. A is better: look for the number, and go on.
@compare ✅ You get | 🧾 It costs
- No order is lost, and nobody pays twice. {left No order is lost} {left Nobody pays twice}
- But you keep a list. And the work and the number must be saved together. {right A list of numbers} {right Save both together}
@lesson 🐕 | First the work, then "done". | Write the number down. | One dog, one dinner
r: First do the work, then say done.
j: And write the number down, because messages come twice.
p: Now we have a list on the kitchen door. The dog ate it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
