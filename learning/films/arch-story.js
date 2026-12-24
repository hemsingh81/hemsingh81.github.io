LabFilm.kit("arch-story", `
# arch-story | 👟 | Two quiet minutes, / then everybody
@title 🎟️ ⏰
- In two minutes, the tickets go on sale. In the office, nobody talks. {hop 2}
@scene office | Neha, junior developer ; Amit, lead developer
Neha: How many people are waiting? {sign 09:58}
Amit: 38,000. And one app. I built it in six weeks.
- Ten o'clock. For two minutes, it works. {sign 10:00}
- Then the app stops. Many people were just paying. {alarm}
@bars Fans in one minute | 09:59 = 9000 = 9,000 | +10:00 = 40000 = 40,000 | +10:10 = 6000 = 6,000
- One minute before the sale, 9,000 fans came. {hot 1}
- At ten, it was 40,000. {show 2} {hot 2}
- And ten minutes later, it's nearly quiet again. {show 3}
@scene office | Amit, lead developer ; Arjun, cloud architect ; Neha, junior developer
Amit: So my app was wrong. {look amit}
Arjun: No. It was right for its time. It paid every salary here. {table 💻}
Neha: Then let's build everything new. With all the big patterns! {hop neha}
@stall
p: My son is five. Shall I buy him shoes in my size today? {table 👟👞}
r: He'd fall over them. I'd wait until the old pair hurts.
@decide The next sale will be bigger | 🎟️
- Now you. The next sale is bigger. What do you do first?
A Build everything new = That takes long, and it solves problems that nobody has yet. B is better: find what hurts, and repair that.
B* Find what hurts, repair that = Good choice! One real problem, one pattern. Then you look again.
C Buy a bigger server = The same fault fills that one too, only later. B is better: find what hurts, and repair that.
@time Month 2 🏠 One app | +Month 9 🔥 It hurts | +Month 10 🧩 Services | +Year two 🚪 Waiting room
- So MelaPass grows step by step. First the trouble. {show 2}
- Then the pattern for it. {show 3}
- In year two, the crowd gets a waiting room. {show 4}
- And where nothing hurts, nothing is added. {rule Nothing hurts? | Then add nothing.}
@scene office | Neha, junior developer ; Amit, lead developer
- Year two. Two minutes before ten. {sign 09:58}
Neha: I'm still nervous. {look neha}
Amit: Me too. But look, they're standing in line. {sign Checkout stays open}
@lesson 👟 | Start small. | Add a pattern when it hurts. | Every pattern has a price
r: Start small. That's not a mistake.
j: Add a pattern when something really hurts.
p: And every new pair costs money. And his feet don't stop growing! {hop thing}
- On the page, you see which trouble came first, and which pattern it called.
`);
