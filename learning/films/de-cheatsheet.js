LabFilm.kit("de-cheatsheet", `
# de-cheatsheet | 🧂 | The second salt / in the same soup
@title 🧂 🧂 🍲
- One cook puts salt in the soup. Then the next cook does it again. {hop 1 2}
@stall
r: One night, a job broke in the middle. So somebody started it again. {sign 🌙 Start it again}
j: That's right! What else can you do?
r: In the morning, the sales of Sunday were doubled. {sign 📈 Sunday, two times}
p: Salt again, in the same soup? Nobody can take it out! {table 🧂🍲}
@map a 🌙 Job > b 📊 Sales table
- The first run put in all rows of Sunday. Then it broke. {a>b Sunday}
- The second run put them in again. The table just took them. {a>b Sunday again} {no b}
@decide The job broke in the middle | 🌙
- Now you. Some rows are in, some are not. What should the second run do?
A Add all rows again = Then Sunday counts two times. B is better: replace that one day.
B* Replace that one day = Good choice! The old Sunday goes out, the new one comes in.
C Empty the whole table = Then all the other days are gone too. B is better: replace that one day.
@place 1 | 📅 Replace a day | +🔑 Use a key | +📋 Keep a list
- The cheat sheet has more safe ways. Replacing one day is the first.
- You can use a key, like the order number. A known order is updated, not added. {show 2} {hot 2}
- Or you keep a list of finished runs. Is it on the list? Skip it. {show 3} {hot 3}
@compare 🔁 It helps | 🧾 It costs
- Jobs will break at night. Now you can start them again without fear. {left Start again safely} {left Right numbers}
- But you need good keys, and a bit more work before the first run. {right Good keys} {right More work before}
- The word for this is idempotent. {rule Run it once, or run it twice: | the result is the same.}
@lesson 🍲 | Every job runs twice one day. | Make that safe. | One soup, one salt
r: One day, every job runs twice.
j: So make it safe before the first night.
p: In my kitchen, only one person has the salt. And she isn't me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
