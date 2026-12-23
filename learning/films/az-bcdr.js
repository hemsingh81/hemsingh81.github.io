LabFilm.kit("az-bcdr", `
# az-bcdr | 📞 | Two shops, / one wrong recipe
@title 🏪 📞 🏪
- Two shops, the same recipes. If one burns down, the other one cooks. So what can go wrong? {hop 3}
@stall
r: A customer's contract says: our system is almost never down. {sign Almost never down}
j: Easy! We build everything twice, in two cities.
p: My sister has a shop in the next town. I phone her every new recipe. {table 📞📖}
p: One day I said salt, not sugar. Then both shops were salty! {table 🧂🧂}
@place 1 | 🔧 A part breaks | +🔥 A city is down | +🙈 Our own slip
- There are three different troubles. First, one small part breaks. {hot 1} {sign Help: a second copy nearby}
- Second, a whole region is gone. That's all the data centres of one area. {show 2} {sign Help: a second region}
- Third, somebody makes a mistake. And here two regions don't help. {show 3} {sign Help: ?}
@map a 🧑‍💻 Person > b 🗄️ Region 1 > c 🗄️ Region 2
- Somebody deletes the wrong table. {a>b delete} {no b}
- Within seconds, the second region copies it. Deleted there too. {b>c delete} {no c}
- The copy did its work perfectly. It copied the mistake. {shake c}
@decide The table is gone in both regions | 🗑️
- Now you. What would save you here?
A A third region = It would copy the mistake as well. C is better: a locked backup from yesterday.
B A faster copy = Then the mistake arrives even sooner. C is better: a locked backup from yesterday.
C* A locked backup from yesterday = Good choice! It's an older copy that nobody can change. From there, you bring the table back.
@compare 🌍 Second region | 🔒 Backup
- The second region is for the fire. You're open again soon. {left When a region is lost} {left Copies mistakes too}
- The backup is for the mistake. It's slower, but it remembers. {right When data is wrong} {right Nobody can change it}
- Both cost money, and both need practice. {rule A second region is no backup, | and a backup is no second region.}
@lesson 📞 | A second region for the fire. | A locked backup for the mistake. | And practise both
r: A second region for the fire.
j: A locked backup for our own mistakes. And practise both.
p: My old recipe book is now locked in the cupboard. No salt! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
