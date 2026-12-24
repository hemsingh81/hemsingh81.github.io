LabFilm.kit("ng-story", `
# ng-story | 👞 | Wedding shoes / on the football field
@title 👞 ⚽
- Beautiful shoes, for a wedding. Then somebody brings a ball. {hop 2}
@scene office | Amit, engineer number 1 ; Seema, CFO ; Meera, co-founder and CTO
- The new shop, on the big TV. One second. Two. Six. Still white. {sign ⏳ 6 seconds of white}
Amit: It's faster on my machine. {look amit}
Seema: There it is! But why does this one cost NaN? {sign 📺 Price: NaN}
- That means: not a number. A price that isn't a number. {dark}
Meera: Amit, you did not fail. You built this in three weeks. {dark off} {look meera}
@scene home | Geeta, loyal customer
Geeta: I only need a kettle. Show me one, quickly, or I'm gone. {table 📱}
- She stays for a few minutes, with a phone in her hand. {sign 📱 A few minutes}
@scene desk | Pankaj, operations manager
Pankaj: I open my page in the morning. Ten hours later, I close it. {sign 🗂️ 10 hours a day}
- One company. Two people who need very different things. {hop pankaj}
@decide Shoppers in a hurry, staff all day | 🤔
- Now you. Geeta and Pankaj both need a good page. What do you build?
A One app for everybody = Then Geeta's phone also loads all the tools of the staff. B is better: two apps.
B* Two apps, one toolbox = Good choice! Each app fits its people, and the team learns one tool.
C Two apps, two toolboxes = Then the team learns everything twice. B is better: one toolbox.
@map a 👩 Geeta > b 🛍️ Shop > c 🗄️ Server ; d 👨 Pankaj > e 🗂️ Staff app > f 💻 Browser
- Geeta can't wait. So the server builds the page, and sends it ready. {a>b show me} {b>c build it}
- Pankaj opens his app once. So his own browser builds the pages. {d>e all day} {e>f build it}
@stall
p: At my wedding, the boys played football. Fine shoes, two steps, and I was on the grass! {table 👞⚽}
j: So the shoes weren't bad. It was only another game!
r: Exactly. First look who's playing. {rule First ask who uses it. | Then choose the tool.}
@lesson 👞 | People first, then the tool. | Other people, other choices. | Which shoes today?
r: People first, then the tool.
j: And other people need other choices.
p: I've been married for years. The shoes still have grass on them! {hop thing}
- On the page, it's Monday morning, and you're the new one in the team.
`);
