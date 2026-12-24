LabFilm.kit("services-scale", `
# services-scale | 🥤 | Forty straws, / one glass
@title 🥤 🧒 🧒
- The players take a break. And a whole city gets hungry, in the same second. {hop 2 3}
@bars Orders in one second | Busy dinner = 60 = 60 | +Match break = 900 = 900
- At a busy dinner, 60 orders come in every second. {hot 1}
- And now, the break. {show 2}
- 15 times more, in 90 seconds. {hot 2} {sign 🏏 15 times more}
@scene control night | Vivek, engineer ; Ritu, platform lead
Vivek: The system helps itself. 40 copies of the app are running! {sign 📦 6 copies, now 40}
Vivek: So now it gets faster, right?
Ritu: No. It gets slower. Nine seconds for one order. {alarm}
Ritu: What are they all waiting for? {look ritu}
@map u 👥 Fans > a 📦 40 copies > d 🗄️ Database
- For the same database. {u>a orders} {a>d orders} {hot d}
- Up to 4,000 lines go to it, and it can't serve so many. {num 4,000 | lines to 1 database} {no d}
@stall
p: 40 children with straws, and one glass. Do more straws help? {table 🥤🧒🧒}
j: No. Fewer straws, and they take turns!
r: That's it. Fewer lines, and a queue in front. {rule Find the narrow place, | before the fans do.}
@decide The rush is still too big | 🏏
- Now you. It's still too much. What do you switch off first?
A The checkout = Then nobody can buy, on your best night. B is better: switch off the extras.
B* Tips and other extras = Good choice! Nobody misses them, and people who want to pay get through.
C Nothing, and hope = Then it gets slow for everybody. B is better: switch off the extras.
@scene home night | Geeta, customer
- 21:20. Geeta follows her dinner on the phone. {table 📱🍽️}
- Then all of SwiftBite is gone. {dark}
Geeta: And where's my dinner now?
- For 47 minutes, nobody can tell her. {num 47 | minutes of silence}
@compare 🏢 One region | 🌍 Two regions
- Everything stood in one region, one area with data centres. {left Cheaper} {left 47 minutes down}
- With a second region, and practice, it's about 11 minutes. {right Costs more} {right About 11 minutes}
@lesson 🥤 | Find the narrow place first. | Extras can wait. Dinner can't. | More juice, not more straws
r: Do the sums, and find the narrow place first.
j: And the extras can wait. Dinner can't.
p: More juice, my friends, not more straws! {hop thing}
- On the page, you calculate such a night on a napkin.
`);
