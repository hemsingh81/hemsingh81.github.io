LabFilm.kit("ng-testing", `
# ng-testing | 🪂 | The parachute / tested on the table
@title 🪂 ✅
- The cloth is strong. Every string is strong. But did anybody jump? {hop 1}
@stall
p: This parachute is perfect. My table has tested it! {table 🪂✅}
j: Your table?
p: Every day, and it never fell down! {sign ✅ Never fell down}
r: I've heard of a shop with a table like that.
@scene office | Pooja, developer ; Rohan, developer
- A grey Tuesday. One small change: a new box for coupons. {table 💻🎟️}
Rohan: It's reviewed, and it's approved. And look at the tests!
Pooja: 2,400 tests say yes. {num 2,400 | tests say yes}
@scene home | Geeta, customer
- An hour later, Geeta types her coupon. It's a good one. {table 📱🎟️}
Geeta: Not valid? Did I make a mistake? {sign ❌ Not valid}
- She types it again, letter by letter. And a third time. {shake geeta}
- Then she pays the full price. By evening, 1,900 people have read the same words. {dark}
@map a 🎟️ Coupon box > b 🎭 Fake server ; a > +c 🗄️ Real server
- The tests had asked a fake server. We wrote it ourselves, so it always said yes. {a>b coupon} {ok b}
- The real one calls the coupon by another name. Nobody had asked it. {show c} {a>c coupon} {no c}
@decide One new test for the coupon box | 🎟️
- Now you. What must this test look at?
A Was our code called? = It was! And it sent the wrong word. B is better: look at what Geeta sees.
B* What Geeta reads = Good choice! Type a coupon, press the button, and read the answer, like she does.
C Did every line run? = Every line ran, and nobody looked. B is better: look at what Geeta sees.
@scene home | Geeta, customer
- On Wednesday, Geeta gets the difference back, for order QC-20417. {sign 🧾 QC-20417}
Geeta: Thank you. But please, try your coupons before I do! {look geeta}
- {rule Would this test turn red | when a customer has trouble?}
@lesson 🪂 | Test what people see. | Fake only the far edge. | Somebody must jump
r: Test what people see, not how the code does it.
j: And fake only the far edge, the part that isn't yours.
p: Somebody must jump. Please, not me. I'll hold the table! {hop thing}
- On the page, 900 little waits make the tests slower, and not one bit safer.
`);
