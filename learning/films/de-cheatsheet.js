LabFilm.kit("de-cheatsheet", `
# de-cheatsheet | 🧂 | The second salt / in the same soup
@title 🧂 🧂 🍲
- One cook puts salt in the soup. Then the next cook does it again. {hop 1 2}
@compare 🧂 Add salt | 💡 Light off
- Salt it once, and it's good. Salt it twice, and nobody eats. {left Once: good} {left Twice: terrible}
- Switch the light off once, and it's dark. Do it again: still dark. {right Once: dark} {right Twice: still dark}
@scene home night | Rahul, data engineer
Rahul: Oh no. Sunday's load broke in the middle. {sign 🔔 The load broke}
- The soup on the table is getting cold. {table 🍲}
Rahul: Some rows are in, some aren't. Can I just run it again? {look rahul}
- That's the right question. Is this job salt, or a light? {sign 🧂 Salt, or a light?}
@map a 🌙 Job > b 📊 Sales table
- The first run put in half of Sunday. {a>b half of Sunday}
- A second run that adds everything counts that half twice. {a>b all of Sunday} {no b}
@decide Half of Sunday is in | 🌙
- Now you. What should the second run do?
A Add all rows again = Then half of Sunday counts twice. C is better: replace only Sunday.
B Empty the whole table = Then all the other days are gone too. C is better: replace only Sunday.
C* Replace only Sunday = Good choice! The half Sunday goes out, the whole one comes in.
@stall
p: But how does the next cook know? I hang a red spoon on the pot! {table 🍲🥄}
r: The job does the same. It keeps a list of finished days. {sign 📋 Sunday: done}
@scene home night | Rahul, data engineer
Rahul: I ran it twice, on purpose. Same numbers! {sign ✅ Same numbers}
- It was more work before the first night. Now the job starts again by itself. {table 📱💤}
- And Rahul sleeps. {dark}
- {rule Run it once, or run it twice: | the result is the same.}
@lesson 🍲 | Every job runs twice one day. | Make that safe first. | One soup, one salt
r: One day, every job runs twice.
j: So make it safe before the first night.
p: In my kitchen, only my wife has the salt. She's right! {hop thing}
- The page has 8 safe ways to load. Keep it open, and eat your soup.
`);
