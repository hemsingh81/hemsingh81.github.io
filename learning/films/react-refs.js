LabFilm.kit("react-refs", `
# react-refs | 📓 | The notebook / in the pocket
@title 📓 📺
- A shopkeeper has a big board on the wall, and a small notebook in his pocket. Who reads which one? {hop 1}
@stall
r: PulseStream wanted videos that play when you see them, and stop when you don't. {sign 🎬 Play when you see it}
r: But the video player came from another company. It only understands commands. {sign ▶️ ⏸️ play! pause!}
j: React draws everything. So let React draw the play button!
p: The price is on my board. But who owes me money, where do I write that? {table 📋📓}
@compare 📺 The board | 📓 The notebook
- The board is called state. When it changes, React draws the screen again. {left Everybody sees it} {left A change draws again}
- The notebook is called a ref. React keeps it for you, but it never looks inside. {right Nobody sees it} {right No new drawing}
@map a ⚛️ React > b 📓 Ref > c 🎬 Player
- React puts an empty box on the page. The ref remembers which box it is. {a>b the box} {hot b}
- Now your code can use it, and give commands to the player. {b>c play} {hot c}
- But wait until the box is there. While React draws, the notebook is still empty. {cool c} {sign ⏳ First the box, then play}
@decide A counter that everybody sees | 🔢
- Now you. A page shows how many people are watching. Where do you keep this number?
A In a ref, it's quicker = The number changes, but the screen still shows the old one. C is better: in state.
B In both = Then you have two numbers, and one is soon wrong. C is better: in state.
C* In state = Good choice! People see it, so the screen must draw again when it changes.
@place 1 | 🎬 Create once | +🔄 Update | +🧹 Tidy up
- The price? You must look after such a player yourself. {hot 1}
- Create it once, and tell it what's new. When the page goes, remove it. {show 2} {show 3} {hot 3}
- So which place is the right one? {rule If people see it, use state. | If only code needs it, a ref.}
@lesson 📓 | What people see goes into state. | Wait for the box, then tidy up. | Board or notebook?
r: What people see belongs in state.
j: A ref is for your code. Wait for the box, and tidy up after you.
p: And who owes me money stays in my notebook. Raghunandan sir, page one! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
