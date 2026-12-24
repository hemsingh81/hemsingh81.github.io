LabFilm.kit("ng-interview-tier1", `
# ng-interview-tier1 | 🐑 | Excuse me, / which sheep are you?
@title 🐑 🐑 🐑
- Three sheep, and all look the same. Which one came home late? {shake 2}
@place 💡 Lamp | 🎧 Headphones | ☕ Coffee machine
- A long list in a shop. Somebody taps "Add to cart" at the headphones. {hop 2}
- One small tap. And every row goes away, and is built again. {shake 1 2 3} {num 2,000 | rows, for one tap}
@scene home night | Sonu, customer
- On the sofa, the photos flicker. Then the list jumps. {sign 📱 Up? Down?} {shake sonu}
Sonu: Hey! Where was I?
@scene office | Neha, candidate
- "Why does a list in Angular need the word track?" asks the interviewer. {sign 🏷️ Why track?}
Neha: Because without it, there's an error.
- That's true. The interviewer writes nothing, and waits. {table 📄} {sign …}
- It's a long wait. {look neha}
@decide The interviewer is still waiting | 🎤
- Now you. You sit on Neha's chair. How do you go on?
A* Say what goes wrong = Good choice! Without a name for each row, Angular builds them all again.
B Say it again, but louder = It stays true, and it stays short. A is better: say what goes wrong.
C Tell all you know of lists = Then nobody finds the one good sentence. A is better: say what goes wrong.
@map a 🏷️ Name tag > b ⚙️ Angular > c 📱 Same row
- Every product has a number that never changes. Track makes it a name tag. {hot a}
- A new list arrives. Angular reads the tags. {a>b new list} {hot b}
- Same tag? Then the row just stays. No flicker, no jump. {b>c stay here} {ok c}
@scene office | Neha, candidate
- "And its place in the list, as a tag?" {sign 🥇🥈🥉 As a tag?}
Neha: Take one product out. Then all the others have a new place.
- No smile, no "well done". The interviewer turns the page: next question. {table 📄} {rule First the answer, | then what goes wrong.}
@lesson 🐑 | One clear sentence first. | Then say what goes wrong. | Name tags for sheep
r: One clear sentence first. Then what goes wrong without it.
j: And then I think of Sonu on his sofa.
p: My cousin's sheep wear name tags now. One of them isn't even his! {hop thing}
- On the page, 18 easy questions wait. Each one has a "why" behind it.
`);
