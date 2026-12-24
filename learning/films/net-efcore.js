LabFilm.kit("net-efcore", `
# net-efcore | 🥄 | Filling the bath / with a spoon
@title 🛁 🥄
- You want a warm bath. You bring the water with a spoon. Good luck! {hop 2}
@stall
p: My nephew fills my big pot. One spoon, one walk to the well! {table 🥄🪣}
j: But a spoon is light, and each walk is quick.
r: That's what we said about one page, too. {sign 📱 Our page did the same}
@scene office | Kavita, staff engineer ; Neha, developer
Kavita: One shopper opens one page. Count the questions to the database. {sign 📱 1 page}
Neha: Ten? Twenty? Why do you still scroll? {look neha}
- One hundred and twenty. {num 120 | questions for one page}
Neha: But nobody wrote 120 questions!
@map a 📱 Page > b 📦 Code > c 🗄️ Database
- True. A tool called EF Core writes them. {hot b}
- The code only reads a name. The tool quietly goes and asks. {b>c depot?} {c>b one}
- The parcel has 40 scans. So it goes again, and again. {b>c next one?} {num 40 | scans, 40 more trips}
@scene control | Manoj, platform lead ; Kavita, staff engineer
- They play the traffic of December. Not even half of it. {sign 📈 40% of the peak}
Manoj: 6.8 seconds for one page. {alarm}
Kavita: Stop it, please. {alarm off} {look kavita}
@decide The page needs a few names and dates | 📋
- Now you. How do you ask the database?
A Buy a bigger database = It still gets 120 questions. C is better: ask less often.
B Load everything in one go = That's a flood. Another page got 40,000 rows like this. C is better: ask only for what you show.
C* Ask only for what the page shows = Good choice! A few clear questions, and small answers.
@bars Questions for one page | Before = 120 = 120 | +After = 3 = 3
- This was the page before. {hot 1}
- And this is the page today. Three! {show 2} {hot 2}
- The price: you write each question with care, and a test counts them. {sign 🧪 A test counts them}
- Look at both numbers. {rule Count the trips, | and count the rows.}
@lesson 🥄 | Count trips and rows. | Ask only for what you show. | Take a bucket!
r: Count the trips and the rows of every page.
j: And ask only for what the page shows.
p: My nephew has a bucket now. But he forgot the water! {hop thing}
- On the page, you find out how 82 rows became 40,000.
`);
