LabFilm.kit("react-testing", `
# react-testing | 🚨 | The alarm that / stayed silent
@title 🚨 🍞
- Your fire alarm rings when you make toast. But one night there's a real fire, and it's silent. A good alarm? {shake 1}
@stall
r: At PulseStream, all 1,912 tests passed. The evening release went out. {num 1,912 | tests, all green}
r: Then a buyer on his phone tapped Pay, seven times. Nothing happened. {sign 📱 Pay! Pay! Pay!}
j: But everything was green!
p: Did anybody try it with a phone, like a real customer? {table 📱🛒}
@compare 🍞 Rings for toast | 🔥 Rings for fire
- Many tests looked at how the code is written. A box gets a new name, and they fail. {left A box has a new name} {left No user is harmed}
- A good test fails when a person can't do something. And only then. {right Nobody can pay} {right A user is harmed} {ok right}
@map a 🧪 Test > b 📱 Real screen > c 🔌 Pretend net
- So the test draws the real screen, with its real parts together. {hot b}
- It looks for the button by its name, and taps it, like a person. {a>b tap Pay}
- Only the network is pretended, right at the edge. {b>c order} {cool b} {hot c}
@decide A test fails sometimes, without a reason | 🎲
- Now you. The same code passes in the morning and fails in the evening. What do you do?
A Run it again until green = Soon nobody believes any red test. B is better: take it out, and repair it.
B* Take it aside, and repair it = Good choice! An alarm that rings for nothing makes people deaf.
C Leave it red = Then you don't see the next real fire. B is better: take it aside, and repair it.
@place 1 | 🧩 Many: parts | +🌍 Few: journeys | +📱 Every screen
- Put most of your work into these tests, where real parts work together. {hot 1}
- Whole journeys in a real browser are slow. Take only a few, for the important ways. {show 2}
- And test every screen that people get, the phone too. {show 3} {hot 3} {rule A test must fail | when a user is harmed.}
@lesson 🚨 | Test what people do. | Fail for harm, and only for harm. | Fire, not toast
r: Test what people do, not how the code looks.
j: And a test must fail when a user is harmed, and only then.
p: My alarm rings when my cooking is ready. It's never wrong! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
