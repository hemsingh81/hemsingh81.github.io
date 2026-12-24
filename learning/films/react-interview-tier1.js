LabFilm.kit("react-interview-tier1", `
# react-interview-tier1 | 🧥 | A name on / every coat
@title 🧥 🧥 🧥
- Three coats hang in a row. Yours is the third. Now somebody takes one away. {hop 2}
@stall
p: At my cousin's wedding they told me: your coat is at place three. {table 🧥🧥🧥}
j: And when one coat goes?
p: Then there's no place three. I went home in my shirt! {sign 🧥 Place 3 is gone}
@scene home | Raju, viewer
- A live show in Pune. Raju answers a comment, letter by letter. {sign ✍️ Tomorrow, I th…}
- Somewhere above, a bad comment is deleted. {shake raju}
Raju: Where's my answer? {sign ✍️ Gone}
Raju: And who tapped this heart? I didn't! {sign ❤️ Not me}
@place 💬 Place 1 | 💬 Place 2 | ✍️ Place 3
- The app knows every comment only by its place. Raju writes at three. {hot 3}
- One comment goes. Now there are only two places. {hide 3} {shake 1 2}
- His comment moved up to two. His answer was still at three. {no 2} {sign ✍️ No place, no answer}
@decide "Why do lists need keys?" | 🎤
- Now you. An interviewer asks you this, and it sounds so easy. What do you say?
A To stop the warning = It's true, but it isn't the reason. C is better: a key says who is who.
B To make lists fast = Speed isn't the main point. C is better: a key says who is who.
C* A key says who is who = Good choice! One clear sentence. And you're ready for the next question.
@map a 🏷️ Name tag > b ⚛️ React > c ✍️ Same answer
- So every comment gets a key, a name tag that never changes. {hot a}
- React reads the name, not the place. {a>b name} {hot b}
- The comment moves, and the answer comes along. {b>c still yours} {ok c}
@scene office | Amit, interviewer ; Pooja, candidate
Amit: And if the comments come without a name? {sign 🏷️ No name?}
Pooja: Who sends them?
Amit: My team.
Pooja: Then I'd ask you for one. {hop amit}
- Amit laughs, and writes it down. {table 📝} {rule A key is a name, | not a place.}
@lesson 🧥 | A key says who is who. | One sentence, then the reason. | A name on every coat
r: A key says who is who. Take it from your data.
j: One clear sentence first, and then the reason.
p: Now my name is in my coat. And in my shirt, too! {hop thing}
- On the page, 18 short questions wait. Each one brings a second question.
`);
