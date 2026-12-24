LabFilm.kit("react-cheatsheet", `
# react-cheatsheet | 📏 | Measure first, / then cut
@title 📏 ✂️
- A tailor holds the scissors over your best jacket. He hasn't measured anything yet. Are you relaxed? {shake 2}
@scene office | Rohan, junior developer ; Karan, React lead
- One list of comments. Rohan scrolls, and the list comes late. {table 💻}
Rohan: I know this! I'll add a speed trick to every part. {sign ✂️ Change every part?}
Karan: Maybe. Which part is slow? {look karan}
Rohan: I don't know. {look rohan}
- Nobody has changed anything yet. That's the best moment of the day.
@scene home | Geeta, viewer
- Geeta has a cheap phone and weak mobile data. {table 📱}
Geeta: I push the list up, and it follows like an old lift. {shake geeta}
- On the office laptop, it's only a little late. So they measure on a phone like hers. {sign 📱 Measure on her phone}
@place 🎬 Video | 📋 Comment list | 🔘 Buttons
- A measuring tool shows how long each part takes. The video is fine. {ok 1}
- The buttons are fine, too. {ok 3}
- It's the list. {hot 2} {num 1 | slow part, not all of them}
@decide The list draws every comment | 📋
- Now you. Hundreds of rows, and Geeta sees only a few of them. What do you do?
A* Draw only the visible rows = Good choice! You repair the one slow place. Then you measure again.
B Speed tricks in every part = The other parts were never slow. A is better: draw only the visible rows.
C Buy a faster server = The time is lost on the phone, not there. A is better: draw only the visible rows.
@stall
j: So we measure everything, all the time?
p: No! I don't measure a shirt that fits. {table 👕📏}
r: Only when somebody feels it. And then with the version that people really use. {sign 📏 Measure the real version}
@scene office | Rohan, junior developer ; Karan, React lead
Rohan: The list is quick now! Shall I make the rest faster, too? {hop rohan} {table 💻}
Karan: Is anybody waiting for the rest? {look karan}
- Rohan closes the laptop. {rule Measure first. Change one thing. | Then measure again.}
@lesson 📏 | Measure where people feel it. | Change one thing, measure again. | Put the scissors down first
r: Measure on the phone of the person who waits.
j: Then change one thing, and measure again.
p: My tailor cut first. My nephew looks great in my jacket! {hop thing}
- On the page, 32 short rules wait for your next review.
`);
