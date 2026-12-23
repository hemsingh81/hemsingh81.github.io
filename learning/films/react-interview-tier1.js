LabFilm.kit("react-interview-tier1", `
# react-interview-tier1 | 🧥 | A name on / every coat
@title 🧥 🧥 🧥
- Three coats hang in a row. Yours is number two. Somebody takes the first one away. Which one is yours now? {hop 2}
@stall
r: Here's a first question from almost every React interview. Why does a list need keys? {sign 🔑 Why do lists need keys?}
j: Easy! Because React gives a warning without them.
r: True. Now somebody types a reply. Above it, a comment is deleted. Where is the reply? {sign ✍️ And the half-typed reply?}
p: If I say, the coat at place two, what happens when the row moves? {table 🧥🧥}
@place 💬 Place 1 | ✍️ Place 2 | 💬 Place 3
- Here the name of each comment is only its place. The reply belongs to place 2. {hot 2} {sign ✍️ Reply: place 2}
- Now the first comment goes. All the others move up. {hide 1} {shake 2 3}
- Place 2 is a different comment now. And React puts your reply there. {cool 2} {hot 3} {no 3}
@map a 🏷️ Name tag > b ⚛️ React > c ✍️ Same reply
- So give every comment a key, a name tag from your data. The number of the comment is good. {hot a}
- React reads the tag, not the place. {a>b name tag} {hot b}
- The comment moves, and the reply moves with it. {b>c still yours} {ok c}
@decide "Why do lists need keys?" | 🎤
- Now you. The interviewer asks you this. What's the best answer?
A To stop the warning = It's true, but it only shows that you saw the warning. C is better: say what it's for.
B To make lists fast = Speed isn't the main point. C is better: a key says who is who.
C* A key says who is who = Good choice! One clear sentence, then the reason, then the story of the reply.
@compare 🏷️ Name tag | 🔢 Place in the row
- A name tag needs a fixed name in your data. Then you can delete and sort. {left Needs a fixed name} {left Delete and sort safely}
- The place costs nothing. But it's only safe if the list never changes. {right Costs nothing} {right Only for fixed lists}
- So remember. {rule A key is a name, | not a place.}
@lesson 🧥 | A key says who is who. | One sentence, a reason, a case. | A name on every coat
r: A key says who is who. Take it from your data.
j: I answer in one sentence, then a reason, then a real case.
p: Last winter I went home in a wrong coat. It was much better than mine! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
