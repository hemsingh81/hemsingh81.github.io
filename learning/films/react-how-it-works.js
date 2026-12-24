LabFilm.kit("react-how-it-works", `
# react-how-it-works | 🚕 | The third house / on the left
@title 🚕 🏠
- To the third house on the left, please! But since yesterday, one house is gone. {shake 2}
@scene home night | Raju, viewer in Pune
Raju: My shoe size is... {sign ✍️ My shoe size is…}
- One second later, the box is empty. {clear} {dark}
Raju: That's the third time! And I didn't touch anything. {dark off} {look raju}
@map a ⏱️ One second > b 📋 Old list > c 📋 New list
- Each second, the page throws the whole list away. {a>b away} {no b}
- Then it writes a new one. His half reply was in the old one. {b>c} {hot c}
@scene home | Raju, viewer in Pune
- A few days later, the page is made with React. Now his words stay. {sign ✍️ Mine fit true to…}
Raju: Done. Send! {hop raju}
- He doesn't notice. His advice stands under the wrong comment. {sign 😕 A reply to: first!!}
@place 🗑️ Spam | 👟 Size? | 🥇 First!!
- He was answering the question about the size. {bubble 2 Raju's reply}
- Somebody deletes the spam, and his reply slips to the next comment. {no 1} {bubble 3 Raju's reply}
@decide Every comment gets a name tag | 🏷️
- React finds each comment by its tag. What do you write on it?
A* Its own fixed name = Good choice! The list can move, and the name stays.
B Its place in the list = That happened here. One goes, and all places after it change. A is better: a fixed name.
C A new name every time = Then React thinks everything is new, and starts again. A is better: a fixed name.
@stall
r: In React, this name tag is called a key. {sign 🔑 key: a name tag}
p: So I tell the driver whose house it is. I don't count houses! {table 🚕🏠}
@scene home night | Raju, viewer in Pune
Raju: Comments come and go. My reply stays! {sign ✍️ Still here} {hop raju}
- But React can't guess the names. You must give them. {rule Say who it is, | not where it stands.}
@lesson 🚕 | The list may change. | The name tag stays the same. | Don't count the houses
r: The list may change at any moment.
j: So everything in it keeps its own name.
p: I counted once. I had dinner with the wrong family. Very good dinner! {hop thing}
- On the page, one row goes, and you see whose heart moves.
`);
