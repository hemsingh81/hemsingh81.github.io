LabFilm.kit("ng-change-detection", `
# ng-change-detection | 🐓 | One man must get up, / the whole street wakes
@title 🐓 🏘️
- One baker must get up at four. So the rooster wakes the whole street. {hop 1}
@place 1 | ⏱️ One label | +🛒 The button | +🖼️ All the rest
- A sale page, and one second goes by. One small label changes. {hot 1}
- But all the others must get up, too: has anything changed for me? {show 2 3} {shake 2 3}
- No. Nothing. And then the same again. 71 times in one second. {num 71 | checks in one second}
@scene home | Radha, customer
- Radha wants the TV. She taps: Add to cart. {table 📱📺}
Radha: And... nothing. {look radha}
- She waits. The page is perfectly quiet. {dark}
Radha: Maybe it didn't hear me. Once more. {dark off} {sign 👆 Add to cart}
- Then her phone catches up. {sign 📺📺 In your cart} {shake radha}
Radha: Two TVs? I've only got one wall!
@bars From her tap to the answer | Before = 610 = 610 ms | +After = 160 = 160 ms
- Her tap was fine. It only stood in a very long queue. {hot 1}
- Now one clock wakes only the labels, and the queue is gone. {show 2}
@stall
j: So all the others may sleep? Even the cart button?
p: Until you touch it! Let the baker buy an alarm clock. {table ⏰🐓}
@decide After an update, a banner stands still | 🖼️
- Now you. The banner comes from another company. It used to wait for the rooster. What do you do?
A Bring the rooster back = Then it moves, and Radha waits again. C is better: tell Angular what changed.
B Look at it every second = That's only a smaller rooster. C is better: tell Angular what changed.
C* Tell Angular what changed = Good choice! Hand the banner a new value, and Angular knows where to look.
@scene home | Radha, customer
- Black Friday. The same sofa, the same phone. {table 📱📺}
Radha: One tap, one TV! {sign 📺 In your cart} {hop radha}
- {rule Say what changed. | Let the rest sleep.}
@lesson 🐓 | Say what changed. | Check only that part. | Let the street sleep
r: Say what changed, and only that part is drawn again.
j: And I look after the fast little things first.
p: The baker is happy with his clock. The rooster is looking for work! {hop thing}
- On the page, Rohan repairs the banner, and it doesn't move. You find out why.
`);
