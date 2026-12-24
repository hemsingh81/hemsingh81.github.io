LabFilm.kit("react-refs", `
# react-refs | 📓 | The notebook / in the pocket
@title 📓 📋
- A shopkeeper has a big board, and a small notebook in his pocket. Who reads which one? {hop 1}
@time First 🧱 Build | +Then 📏 Touch | +Last 👀 See
- A phone shows a new picture about every 16 milliseconds. First, React builds it. {hot 1}
- Now everything is there, and nobody sees it yet. That's your moment. {show 2} {hot 2}
- Too early, and you find nothing. Too late, and people see the mistake. {show 3} {no 3}
@scene office | Rajesh, CEO ; Karan, React developer
Rajesh: In this app, videos start when you scroll to them. By Friday? {table 📱}
- A day later, Karan scrolls through the first version. Ten minutes. {sign 🎵🎵🎵 Three at once}
Karan: Three songs at the same time. How many players are in there? {shake karan}
- He looks. And he looks again. {num 180 | video players}
@stall
r: At every drawing, the code made a new player, and forgot the old one.
p: I write it in my notebook. The board is for my guests! {table 📋📓}
@map a 🧱 Empty box > b 📓 Ref > c 🎬 One player
- React has such a notebook, too. It's called a ref. It remembers the box on the page. {a>b} {hot b}
- So the code makes one player, only one, and tells it: play! {b>c play} {ok c}
- And when the video leaves the page, the player must go. {cut b>c} {no c}
@decide Raju taps the heart. Three likes! | ❤️
- Now you. Where do you write the number three?
A* On the board = Good choice! React calls it state. It changes, and the screen changes.
B In the notebook = Then Raju still sees zero, because nobody looks inside. A is better: on the board.
C In both places = Soon, one of them is wrong. A is better: on the board, and only there.
@scene home | Raju, viewer in Pune
Raju: One video. One song! {sign 🎵 Only one} {hop raju}
- That's the whole trick. {rule People see it: on the board. | Only the code: in the notebook.}
@lesson 📓 | What people see is state. | A ref is only for your code. | Board or notebook?
r: What people see goes on the board.
j: What only my code needs goes in the notebook. And I tidy up.
p: Page one of mine: who still owes me for tea! {hop thing}
- On the page, a price disappears for 16 milliseconds.
`);
