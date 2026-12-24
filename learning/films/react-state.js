LabFilm.kit("react-state", `
# react-state | 📸 | You can't change / an old photo
@title 📸 🍎
- Your bowl has one apple. You take a photo, then you put in another. How many are in the photo? {hop 2}
@stall
j: One apple, and three boys bring one each. That makes four!
p: My three boys say two. All of them! {table 📸🍎}
r: Did they look into the bowl, or at the photo? {sign 🤔 Four or two?}
@scene home night | Raju, viewer in Pune
- Eight o'clock. The hoodies are on sale. One for him, three for his cousins.
Raju: Plus. Plus. Plus! {sign ➕➕➕}
- He waits, with his thumb in the air. {look raju}
Raju: Two? {num 2 | hoodies instead of 4}
@place 1 | 📸 Photo: 1 | +👆 Make it 2 | +👆 Make it 2 | +👆 Make it 2
- When React draws the screen, it takes a photo of the data. Here, the number is one. {hot 1}
- His first tap looks at the photo. One, so make it two. {show 2}
- The shop is still checking. No new photo! So the next taps see one, too. {show 3} {show 4}
@scene office | Rohan, junior developer ; Karan, React developer
Rohan: One simple line. How can it be wrong? {sign ➕ One simple line}
Karan: It isn't wrong. It answers another question. {hop karan}
@decide Three fast taps, and one old photo | 👆
- Now you. What should each tap say?
A Make it two = Then three taps say the same thing three times. B is better: take the last number, add one.
B* Last number, plus one = Good choice! Now it doesn't matter how old the photo is.
C Wait for the shop = Then a fast thumb loses again. B is better: take the last number, add one.
@map a 👆 Tap > b 👆 Tap > c 👆 Tap > d 🧥 Four
- Now each tap builds on the one before. {a>b 2} {b>c 3}
- You see the new number a moment later, in the next photo. {c>d 4} {ok d}
@scene home night | Raju, viewer in Pune
Raju: Plus, plus, plus. Four! {sign 🧥🧥🧥🧥 Four}
- The cousins cheer. One forgets his size. {hop raju} {clear}
- No thumb is too fast now. {rule Don't say the result. | Say what to do.}
@lesson 📸 | Each drawing has its own photo. | Say: one more than before. | Ask for a new photo
r: Each drawing of the screen has its own photo.
j: So I say, one more. I don't say, make it two.
p: In my wedding photo, I'm thin. I don't want a new one! {hop thing}
- On the page, an empty cart suddenly has three things in it.
`);
