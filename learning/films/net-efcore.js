LabFilm.kit("net-efcore", `
# net-efcore | 🥄 | Filling the bath / with a spoon
@title 🛁 🥄
- You want a warm bath. You carry the water with a spoon. When will you be ready? {hop 2}
@stall
r: One tracking page at ParcelPath was slow. But each question to the database was tiny. {sign 🐌 Slow page, tiny questions}
j: Tiny is good, no?
r: We counted. There were 120 questions, for one single page. {sign 120 questions for 1 page}
p: A spoon is light. But 120 walks to the well are not! {table 🥄💧}
@map a 📱 Page > b 📦 Service > c 🗄️ Database
- EF Core is a tool that writes the database questions for you. {hot b}
- The code reads one small thing. The tool quietly goes and asks again. {b>c a scan?} {c>b one}
- And again, for each little piece. {b>c a label?} {num 120 | trips for one page}
@compare 🥄 The spoon | 🌊 The flood
- Too many trips is one mistake. {left Many small trips} {left 120 questions}
- The other one is a flood. Five lists in one question multiply each other. {right One giant question} {right 40,000 rows}
- And only 82 of those rows were real. {right Only 82 were real}
@decide The page needs a name and 3 dates | 📋
- Now you. How do you ask the database?
A Load everything, to be safe = That's the flood. B is better: ask only for what the page shows.
B* Ask only for those fields = Good choice! One clear question, and a small answer.
C Let each piece load itself = That's the spoon again. B is better: ask only for what the page shows.
@place 1 | 🥄 120 questions | +🪣 3 questions
- ParcelPath asked for the shape of the page. {hot 1}
- From 120 questions, they came down to three. {show 2} {ok 2}
- The price: you write each question with care. And a test counts them. {sign A test counts the questions}
- Count the trips, and count the rows. {rule Count the trips, | and count the rows.}
@lesson 🥄 | Count trips and rows. | Ask only for what you show. | Take a bucket!
r: Count the trips and the rows, for every page.
j: Ask only for what the page shows.
p: Not a spoon, and not the whole river. A bucket, my friends! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
