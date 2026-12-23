LabFilm.kit("ng-testing", `
# ng-testing | 🪂 | The parachute / tested on the table
@title 🪂 ✅
- Every string is strong. The cloth is fine. But did anybody jump? {hop 1}
@stall
r: Our shop had 2,400 tests, and all were green. We released. {sign ✅ 2,400 tests are green}
r: By evening, about 1,900 shoppers heard that their good coupon was wrong. {sign 🎟️ 1,900 good coupons: no}
j: So we need more tests!
p: Who tested my parachute? The table says it's perfect. The table never jumped! {table 🪂✅}
@map a 🛍️ Coupon box > b 🎭 Fake server ; a > +c 🗄️ Real server
- The tests didn't ask the real server. They asked a fake one. {a>b coupon} {hot b}
- We wrote the fake ourselves. So it always said yes. {ok b} {sign The fake always says yes}
- The real server wanted another word for the coupon. It said no. {show c} {a>c coupon} {no c}
@place 🔩 Small parts | +🧩 Parts together | +🧑 Full journeys
- So we mixed our tests in a new way. A few for small parts, alone. {hop 1}
- Most of them test real parts together. Only the network is fake. {show 2} {hot 2}
- And a few go the full way, like a customer, in a real browser. {show 3}
@decide One test: green, red, green | 🚦
- Now you. The code is the same, but a test is sometimes red. What do you do?
A* Put it aside, repair it = Good choice! It doesn't stop others, and soon you can trust it again.
B Run it until it's green = Then nobody believes a red test any more. A is better: put it aside and repair it.
C Delete it = Perhaps it saw a real mistake. A is better: put it aside and repair it.
@compare 🪂 Real tests | 🧾 It costs
- Such tests see what a customer sees. {left Find real mistakes} {left You can trust them}
- But full journeys are slow. So keep them few, and keep them steady. {right Slow, so only a few} {right They need care}
- For every test, ask this. {rule Would it turn red | when a customer has trouble?}
@lesson 🪂 | Test what the user sees. | Fake only the outer edge. | Somebody must jump
r: Test what the user sees.
j: And I fake only the edge, and check that the fake is honest.
p: Somebody must jump. But please, not me. I'll hold the table! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
