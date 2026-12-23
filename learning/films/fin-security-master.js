LabFilm.kit("fin-security-master", `
# fin-security-master | 👶 | They still call him Baby. / He has a beard
@title 👶 🧔
- Two pictures, one man. How do you know that it's the same person? {hop 2}
@stall
p: My neighbour is called Baby. He has a beard, and three children! {table 👶🧔}
r: We had a share like that. One day, its short code changed. {sign VINDLG is now VINDGL}
j: Only two letters. What can go wrong?
r: 3,100 customers read: you sold one share, and bought another. {sign 3,100 customers are surprised}
j: But they did nothing!
@map a 📰 New code > b 💻 System > +c 🆕 New share
- The system used the short code as the key: the one name for everything. {hot b}
- On Friday, prices came with the new code. {a>b VINDGL}
- The system didn't know it. So it made a new share, without a past. {show c} {b>c no past} {no c}
@map a 🏷️ Old code > c 🔑 Own number ; b 🏷️ New code > c ; c > d 📚 History
- Better: give each share your own number. It never changes. {hot c}
- The codes are only notes, with a date. Both lead to the same share. {a>c until Friday} {b>c from Friday}
- And the past is still there. {c>d all here} {rule Your own number is the key. | A name is only a note.}
@decide The company gets a new name | 🏷️
- Now you. Tomorrow, the company has a new name. What do you write in your list?
A* The new name, with a date = Good choice! The old name and the new name lead to the same share.
B Write over the old name = Then last year's papers make no sense. A is better: add the new name, with a date.
C Make a new share = Then the past is gone again. A is better: add the new name, with a date.
@compare ✅ You get | 🧾 It costs
- Names can change, and the past stays. {left Names can change} {left The past stays}
- But one person must look after the list, because all systems trust it. {right The list needs an owner} {right Every name needs a date}
@lesson 👶 | Give it your own number. | A name is a note with a date. | Baby stays Baby
r: Give everything your own number, for always.
j: A name is only a note, with a date.
p: And Baby stays Baby. Even when he's a grandfather! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
